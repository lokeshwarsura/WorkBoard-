const mongoose = require('mongoose');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const Project = require('../models/Project.model');
const ProjectMember = require('../models/ProjectMember.model');
const Task = require('../models/Task.model');
const ActivityLog = require('../models/ActivityLog.model');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { getCompanyWorkDate } = require('../utils/timezone');
const { computeEmployeeLeaveBalances } = require('./leave.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  EMPLOYMENT_TYPES,
  LEAVE_TYPES,
  LEAVE_STATUS,
  PROJECT_STATUS,
  PROJECT_PRIORITIES,
  TASK_STATUS,
  TASK_PRIORITIES,
  DEFAULT_WORKLOAD_LIMIT,
} = require('../config/constants');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WORK_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const parseStrictWorkDateUtc = (str, fieldName = 'date') => {
  if (typeof str !== 'string' || !WORK_DATE_REGEX.test(str.trim())) {
    throw new AppError(
      `${fieldName} must be in YYYY-MM-DD format`,
      400,
      'INVALID_DATE'
    );
  }
  const [y, m, d] = str.trim().split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  if (
    utc.getUTCFullYear() !== y ||
    utc.getUTCMonth() !== m - 1 ||
    utc.getUTCDate() !== d
  ) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'INVALID_DATE');
  }
  return utc;
};

const formatUtcAsWorkDate = (utcDate) => utcDate.toISOString().slice(0, 10);

const resolveDateWindow = ({ startDate, endDate, defaultDays = 7, now = new Date() }) => {
  const todayWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = parseStrictWorkDateUtc(todayWorkDate, 'today');

  let endUtc = endDate ? parseStrictWorkDateUtc(endDate, 'endDate') : todayUtc;
  let startUtc = startDate
    ? parseStrictWorkDateUtc(startDate, 'startDate')
    : new Date(endUtc.getTime() - (defaultDays - 1) * MS_PER_DAY);

  if (endUtc < startUtc) {
    throw new AppError(
      'startDate must be on or before endDate',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const totalDays = Math.floor((endUtc.getTime() - startUtc.getTime()) / MS_PER_DAY) + 1;
  if (totalDays > 366) {
    throw new AppError(
      'Date range cannot exceed 366 days',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const dates = [];
  for (let i = 0; i < totalDays; i += 1) {
    dates.push(formatUtcAsWorkDate(new Date(startUtc.getTime() + i * MS_PER_DAY)));
  }

  return {
    todayWorkDate,
    todayUtc,
    startWorkDate: formatUtcAsWorkDate(startUtc),
    endWorkDate: formatUtcAsWorkDate(endUtc),
    startUtc,
    endUtc,
    dates,
  };
};

const resolveActorEmployee = async (actor) => {
  if (!actor) return null;
  if (actor.employee) {
    return Employee.findById(actor.employee)
      .select('_id employeeId firstName lastName workloadLimit department employmentStatus')
      .lean();
  }
  return Employee.findOne({ user: actor.id })
    .select('_id employeeId firstName lastName workloadLimit department employmentStatus')
    .lean();
};

const resolveManagerScopeIds = async (managerEmployeeId) => {
  if (!managerEmployeeId) {
    return { directReportIds: [], projectIds: [] };
  }

  const [directReports, ownedProjects, memberRows] = await Promise.all([
    Employee.find({
      reportingManager: managerEmployeeId,
      isDeleted: { $ne: true },
    })
      .select('_id')
      .lean(),
    Project.find({ owner: managerEmployeeId }).select('_id').lean(),
    ProjectMember.find({ employee: managerEmployeeId, isActive: true })
      .select('project')
      .lean(),
  ]);

  const directReportIds = directReports.map((e) => e._id);
  const projectIdSet = new Set([
    ...ownedProjects.map((p) => p._id.toString()),
    ...memberRows.map((m) => m.project.toString()),
  ]);
  const projectIds = Array.from(projectIdSet).map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  return { directReportIds, projectIds };
};

const aggregateEmployeeMetrics = async (employeeMatch = {}) => {
  const [facet] = await Employee.aggregate([
    { $match: { isDeleted: { $ne: true }, ...employeeMatch } },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: {
                $sum: {
                  $cond: [
                    { $eq: ['$employmentStatus', EMPLOYMENT_STATUS.ACTIVE] },
                    1,
                    0,
                  ],
                },
              },
              inactive: {
                $sum: {
                  $cond: [
                    { $ne: ['$employmentStatus', EMPLOYMENT_STATUS.ACTIVE] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        byDepartment: [
          { $match: { employmentStatus: { $ne: EMPLOYMENT_STATUS.TERMINATED } } },
          {
            $group: {
              _id: '$department',
              count: { $sum: 1 },
              activeCount: {
                $sum: {
                  $cond: [
                    { $eq: ['$employmentStatus', EMPLOYMENT_STATUS.ACTIVE] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          {
            $lookup: {
              from: Department.collection.name,
              localField: '_id',
              foreignField: '_id',
              as: 'dept',
            },
          },
          { $unwind: { path: '$dept', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: 0,
              departmentId: { $toString: '$_id' },
              name: { $ifNull: ['$dept.name', 'Unassigned'] },
              code: { $ifNull: ['$dept.code', 'N/A'] },
              count: 1,
              activeCount: 1,
            },
          },
          { $sort: { count: -1, name: 1 } },
        ],
        byEmploymentType: [
          {
            $group: {
              _id: '$employmentType',
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ]);

  const totals = facet?.totals?.[0] || { total: 0, active: 0, inactive: 0 };
  const typeCountMap = new Map(
    (facet?.byEmploymentType || []).map((t) => [t._id, t.count])
  );

  return {
    total: totals.total,
    active: totals.active,
    inactive: totals.inactive,
    byDepartment: facet?.byDepartment || [],
    byEmploymentType: EMPLOYMENT_TYPES.map((type) => ({
      type,
      count: typeCountMap.get(type) || 0,
    })),
  };
};

const aggregateAttendanceMetrics = async ({
  employeeIds = null,
  activeEmployeeCount = 0,
  window,
}) => {
  if (Array.isArray(employeeIds) && employeeIds.length === 0) {
    return {
      workDate: window.todayWorkDate,
      timezone: env.COMPANY_TIMEZONE,
      lateCutoff: env.ATTENDANCE_LATE_CUTOFF,
      activeEmployees: 0,
      presentToday: 0,
      lateToday: 0,
      checkedOutToday: 0,
      notCheckedInToday: 0,
      attendancePercentage: 0,
      trends: window.dates.map((workDate) => ({
        workDate,
        present: 0,
        late: 0,
        halfDay: 0,
        total: 0,
      })),
    };
  }

  const baseMatch = {};
  if (Array.isArray(employeeIds)) {
    baseMatch.employee = { $in: employeeIds };
  }

  const [todayAgg, rangeAgg] = await Promise.all([
    Attendance.aggregate([
      { $match: { ...baseMatch, workDate: window.todayWorkDate } },
      {
        $group: {
          _id: null,
          presentCount: {
            $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] },
          },
          lateCount: {
            $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] },
          },
          checkedOutCount: {
            $sum: { $cond: [{ $ne: ['$checkOutAt', null] }, 1, 0] },
          },
          totalCheckedIn: { $sum: 1 },
        },
      },
    ]),
    Attendance.aggregate([
      {
        $match: {
          ...baseMatch,
          workDate: { $gte: window.startWorkDate, $lte: window.endWorkDate },
        },
      },
      {
        $group: {
          _id: '$workDate',
          present: {
            $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] },
          },
          late: {
            $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] },
          },
          halfDay: {
            $sum: { $cond: [{ $eq: ['$status', 'half_day'] }, 1, 0] },
          },
          total: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const today = todayAgg[0] || {
    presentCount: 0,
    lateCount: 0,
    checkedOutCount: 0,
    totalCheckedIn: 0,
  };

  const trendMap = new Map(rangeAgg.map((row) => [row._id, row]));
  const trends = window.dates.map((workDate) => {
    const row = trendMap.get(workDate);
    return {
      workDate,
      present: row?.present || 0,
      late: row?.late || 0,
      halfDay: row?.halfDay || 0,
      total: row?.total || 0,
    };
  });

  const notCheckedInToday = Math.max(
    0,
    activeEmployeeCount - today.totalCheckedIn
  );
  const attendancePercentage =
    activeEmployeeCount > 0
      ? Math.min(
          100,
          Math.round((today.totalCheckedIn / activeEmployeeCount) * 100)
        )
      : 0;

  return {
    workDate: window.todayWorkDate,
    timezone: env.COMPANY_TIMEZONE,
    lateCutoff: env.ATTENDANCE_LATE_CUTOFF,
    activeEmployees: activeEmployeeCount,
    presentToday: today.presentCount,
    lateToday: today.lateCount,
    checkedOutToday: today.checkedOutCount,
    notCheckedInToday,
    totalCheckedInToday: today.totalCheckedIn,
    attendancePercentage,
    trends,
  };
};

const aggregateLeaveMetrics = async ({ employeeIds = null, window }) => {
  if (Array.isArray(employeeIds) && employeeIds.length === 0) {
    return {
      pendingRequests: 0,
      onLeaveToday: 0,
      byStatus: { pending: 0, approved: 0, rejected: 0, cancelled: 0 },
      byType: LEAVE_TYPES.map((leaveType) => ({
        leaveType,
        count: 0,
        totalDays: 0,
      })),
    };
  }

  const baseMatch = {};
  if (Array.isArray(employeeIds)) {
    baseMatch.employee = { $in: employeeIds };
  }

  const [pendingAll, onLeaveToday, rangeFacet] = await Promise.all([
    LeaveRequest.countDocuments({ ...baseMatch, status: LEAVE_STATUS.PENDING }),
    LeaveRequest.countDocuments({
      ...baseMatch,
      status: LEAVE_STATUS.APPROVED,
      startDate: { $lte: window.todayUtc },
      endDate: { $gte: window.todayUtc },
    }),
    LeaveRequest.aggregate([
      {
        $match: {
          ...baseMatch,
          startDate: { $lte: window.endUtc },
          endDate: { $gte: window.startUtc },
        },
      },
      {
        $facet: {
          byStatus: [
            { $group: { _id: '$status', count: { $sum: 1 } } },
          ],
          byType: [
            {
              $group: {
                _id: '$leaveType',
                count: { $sum: 1 },
                totalDays: { $sum: '$totalDays' },
              },
            },
          ],
        },
      },
    ]),
  ]);

  const statusMap = new Map(
    (rangeFacet[0]?.byStatus || []).map((s) => [s._id, s.count])
  );
  const typeMap = new Map(
    (rangeFacet[0]?.byType || []).map((t) => [t._id, t])
  );

  return {
    pendingRequests: pendingAll,
    onLeaveToday,
    byStatus: {
      pending: statusMap.get(LEAVE_STATUS.PENDING) || 0,
      approved: statusMap.get(LEAVE_STATUS.APPROVED) || 0,
      rejected: statusMap.get(LEAVE_STATUS.REJECTED) || 0,
      cancelled: statusMap.get(LEAVE_STATUS.CANCELLED) || 0,
    },
    byType: LEAVE_TYPES.map((leaveType) => ({
      leaveType,
      count: typeMap.get(leaveType)?.count || 0,
      totalDays: typeMap.get(leaveType)?.totalDays || 0,
    })),
  };
};

const aggregateProjectMetrics = async ({ projectIds = null, window }) => {
  if (Array.isArray(projectIds) && projectIds.length === 0) {
    return {
      total: 0,
      active: 0,
      completed: 0,
      overdue: 0,
      averageProgress: 0,
      byStatus: Object.values(PROJECT_STATUS).map((status) => ({
        status,
        count: 0,
      })),
      byPriority: PROJECT_PRIORITIES.map((priority) => ({ priority, count: 0 })),
    };
  }

  const match = {};
  if (Array.isArray(projectIds)) {
    match._id = { $in: projectIds };
  }

  const [facet] = await Project.aggregate([
    { $match: match },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: {
                $sum: {
                  $cond: [{ $eq: ['$status', PROJECT_STATUS.ACTIVE] }, 1, 0],
                },
              },
              completed: {
                $sum: {
                  $cond: [{ $eq: ['$status', PROJECT_STATUS.COMPLETED] }, 1, 0],
                },
              },
              overdue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        {
                          $not: {
                            $in: [
                              '$status',
                              [PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CANCELLED],
                            ],
                          },
                        },
                        { $lt: ['$endDate', window.todayUtc] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              avgProgress: { $avg: '$progress' },
            },
          },
        ],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
      },
    },
  ]);

  const sum = facet?.summary?.[0] || {
    total: 0,
    active: 0,
    completed: 0,
    overdue: 0,
    avgProgress: 0,
  };
  const statusMap = new Map(
    (facet?.byStatus || []).map((s) => [s._id, s.count])
  );
  const priorityMap = new Map(
    (facet?.byPriority || []).map((p) => [p._id, p.count])
  );

  return {
    total: sum.total,
    active: sum.active,
    completed: sum.completed,
    overdue: sum.overdue,
    averageProgress: sum.total > 0 ? Math.round(sum.avgProgress || 0) : 0,
    byStatus: Object.values(PROJECT_STATUS).map((status) => ({
      status,
      count: statusMap.get(status) || 0,
    })),
    byPriority: PROJECT_PRIORITIES.map((priority) => ({
      priority,
      count: priorityMap.get(priority) || 0,
    })),
  };
};

const aggregateTaskMetrics = async ({
  projectIds = null,
  assigneeId = null,
  window,
}) => {
  if (Array.isArray(projectIds) && projectIds.length === 0) {
    return {
      total: 0,
      completed: 0,
      overdue: 0,
      byStatus: Object.values(TASK_STATUS).map((status) => ({
        status,
        count: 0,
      })),
      byPriority: TASK_PRIORITIES.map((priority) => ({ priority, count: 0 })),
    };
  }

  const match = {};
  if (Array.isArray(projectIds)) {
    match.project = { $in: projectIds };
  }
  if (assigneeId) {
    match.assignee = assigneeId;
  }

  const [facet] = await Task.aggregate([
    { $match: match },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              completed: {
                $sum: {
                  $cond: [{ $eq: ['$status', TASK_STATUS.DONE] }, 1, 0],
                },
              },
              overdue: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ['$status', TASK_STATUS.DONE] },
                        { $eq: [{ $type: '$dueDate' }, 'date'] },
                        { $lt: ['$dueDate', window.todayUtc] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byPriority: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
      },
    },
  ]);

  const sum = facet?.summary?.[0] || { total: 0, completed: 0, overdue: 0 };
  const statusMap = new Map(
    (facet?.byStatus || []).map((s) => [s._id, s.count])
  );
  const priorityMap = new Map(
    (facet?.byPriority || []).map((p) => [p._id, p.count])
  );

  return {
    total: sum.total,
    completed: sum.completed,
    overdue: sum.overdue,
    byStatus: Object.values(TASK_STATUS).map((status) => ({
      status,
      count: statusMap.get(status) || 0,
    })),
    byPriority: TASK_PRIORITIES.map((priority) => ({
      priority,
      count: priorityMap.get(priority) || 0,
    })),
  };
};

const aggregateWorkloadMetrics = async ({
  employeeMatch = { employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
  window,
  limit = 15,
}) => {
  const rows = await Employee.aggregate([
    { $match: { isDeleted: { $ne: true }, ...employeeMatch } },
    {
      $lookup: {
        from: Task.collection.name,
        let: { empId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$assignee', '$$empId'] },
                  { $ne: ['$status', TASK_STATUS.DONE] },
                ],
              },
            },
          },
          {
            $project: {
              priority: 1,
              status: 1,
              dueDate: 1,
            },
          },
        ],
        as: 'activeTaskDocs',
      },
    },
    {
      $lookup: {
        from: LeaveRequest.collection.name,
        let: { empId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$employee', '$$empId'] },
                  { $eq: ['$status', LEAVE_STATUS.APPROVED] },
                  { $lte: ['$startDate', window.todayUtc] },
                  { $gte: ['$endDate', window.todayUtc] },
                ],
              },
            },
          },
        ],
        as: 'activeLeaveDocs',
      },
    },
    {
      $lookup: {
        from: Attendance.collection.name,
        let: { empId: '$_id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$employee', '$$empId'] },
                  { $eq: ['$workDate', window.todayWorkDate] },
                ],
              },
            },
          },
          { $project: { status: 1, checkInAt: 1, checkOutAt: 1 } },
        ],
        as: 'todayAttendanceDocs',
      },
    },
    {
      $project: {
        _id: 0,
        id: { $toString: '$_id' },
        employeeId: 1,
        fullName: { $concat: ['$firstName', ' ', '$lastName'] },
        designation: 1,
        workloadLimit: { $ifNull: ['$workloadLimit', DEFAULT_WORKLOAD_LIMIT] },
        totalActiveTasks: { $size: '$activeTaskDocs' },
        highUrgentTasks: {
          $size: {
            $filter: {
              input: '$activeTaskDocs',
              as: 't',
              cond: { $in: ['$$t.priority', ['high', 'urgent']] },
            },
          },
        },
        overdueTasks: {
          $size: {
            $filter: {
              input: '$activeTaskDocs',
              as: 't',
              cond: {
                $and: [
                  { $eq: [{ $type: '$$t.dueDate' }, 'date'] },
                  { $lt: ['$$t.dueDate', window.todayUtc] },
                ],
              },
            },
          },
        },
        onLeaveToday: { $gt: [{ $size: '$activeLeaveDocs' }, 0] },
        todayAttendance: { $arrayElemAt: ['$todayAttendanceDocs', 0] },
      },
    },
    { $sort: { totalActiveTasks: -1, overdueTasks: -1, employeeId: 1 } },
    { $limit: limit },
  ]);

  return rows.map((row) => {
    const wl = row.workloadLimit || DEFAULT_WORKLOAD_LIMIT;
    const utilizationPct =
      wl > 0 ? Math.min(100, Math.round((row.totalActiveTasks / wl) * 100)) : 0;
    return {
      ...row,
      utilizationPct,
      atOrOverLimit: row.totalActiveTasks >= wl,
      attendanceStatusToday: row.todayAttendance?.status || null,
      checkedInToday: Boolean(row.todayAttendance?.checkInAt),
    };
  });
};

const fetchRecentActivity = async ({ projectIds = null, limit = 8 } = {}) => {
  if (Array.isArray(projectIds) && projectIds.length === 0) {
    return [];
  }
  const filter = {};
  if (Array.isArray(projectIds)) {
    filter.project = { $in: projectIds };
  }

  const logs = await ActivityLog.find(filter)
    .populate('actor', 'employeeId firstName lastName designation')
    .populate('project', 'name projectCode')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return logs.map((log) => ({
    id: log._id.toString(),
    action: log.action,
    description: log.description,
    actorName: log.actor
      ? `${log.actor.firstName || ''} ${log.actor.lastName || ''}`.trim()
      : 'System',
    project: log.project
      ? {
          id: log.project._id.toString(),
          name: log.project.name,
          projectCode: log.project.projectCode,
        }
      : null,
    createdAt: log.createdAt,
  }));
};

const finalizeAttendanceActiveCount = (attendance, activeEmployeeCount) => {
  const checkedIn = attendance.totalCheckedInToday || 0;
  return {
    ...attendance,
    activeEmployees: activeEmployeeCount,
    notCheckedInToday: Math.max(0, activeEmployeeCount - checkedIn),
    attendancePercentage:
      activeEmployeeCount > 0
        ? Math.min(100, Math.round((checkedIn / activeEmployeeCount) * 100))
        : 0,
  };
};

const getOrganizationDashboard = async ({ startDate, endDate, now = new Date() }) => {
  const window = resolveDateWindow({ startDate, endDate, defaultDays: 7, now });

  const [employees, attendanceRaw, leaves, projects, tasks, workload, recentActivity] =
    await Promise.all([
      aggregateEmployeeMetrics({}),
      aggregateAttendanceMetrics({
        employeeIds: null,
        activeEmployeeCount: 0,
        window,
      }),
      aggregateLeaveMetrics({ employeeIds: null, window }),
      aggregateProjectMetrics({ projectIds: null, window }),
      aggregateTaskMetrics({ projectIds: null, window }),
      aggregateWorkloadMetrics({
        employeeMatch: { employmentStatus: EMPLOYMENT_STATUS.ACTIVE },
        window,
      }),
      fetchRecentActivity({ projectIds: null, limit: 8 }),
    ]);

  const attendance = finalizeAttendanceActiveCount(attendanceRaw, employees.active);

  return {
    scope: 'organization',
    dateRange: {
      startDate: window.startWorkDate,
      endDate: window.endWorkDate,
      timezone: env.COMPANY_TIMEZONE,
    },
    employees,
    attendance,
    leaves,
    projects,
    tasks,
    workload,
    recentActivity,
  };
};

const getManagerDashboard = async ({ actor, startDate, endDate, now = new Date() }) => {
  const window = resolveDateWindow({ startDate, endDate, defaultDays: 7, now });
  const knownManagerId =
    actor?.employee && mongoose.Types.ObjectId.isValid(String(actor.employee))
      ? new mongoose.Types.ObjectId(String(actor.employee))
      : null;

  let scopeIds;
  if (knownManagerId) {
    scopeIds = await resolveManagerScopeIds(knownManagerId);
  } else {
    const managerEmp = await resolveActorEmployee(actor);
    scopeIds = await resolveManagerScopeIds(managerEmp?._id);
  }

  const { directReportIds, projectIds } = scopeIds;

  const teamEmployeeMatch =
    directReportIds.length > 0
      ? { _id: { $in: directReportIds } }
      : { _id: { $in: [] } };

  const [
    teamEmployees,
    attendanceRaw,
    leaves,
    projects,
    tasks,
    workload,
    projectList,
    recentActivity,
  ] = await Promise.all([
    aggregateEmployeeMetrics(teamEmployeeMatch),
    aggregateAttendanceMetrics({
      employeeIds: directReportIds,
      activeEmployeeCount: 0,
      window,
    }),
    aggregateLeaveMetrics({ employeeIds: directReportIds, window }),
    aggregateProjectMetrics({ projectIds, window }),
    aggregateTaskMetrics({ projectIds, window }),
    directReportIds.length > 0
      ? aggregateWorkloadMetrics({
          employeeMatch: {
            _id: { $in: directReportIds },
            employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
          },
          window,
        })
      : Promise.resolve([]),
    projectIds.length > 0
      ? Project.find({ _id: { $in: projectIds } })
          .select('name projectCode status priority progress endDate startDate')
          .sort({ endDate: 1 })
          .limit(10)
          .lean()
      : Promise.resolve([]),
    fetchRecentActivity({ projectIds, limit: 8 }),
  ]);

  const attendance = finalizeAttendanceActiveCount(attendanceRaw, teamEmployees.active);

  return {
    scope: 'team',
    dateRange: {
      startDate: window.startWorkDate,
      endDate: window.endWorkDate,
      timezone: env.COMPANY_TIMEZONE,
    },
    employees: teamEmployees,
    attendance,
    leaves,
    projects: {
      ...projects,
      items: projectList.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        projectCode: p.projectCode,
        status: p.status,
        priority: p.priority,
        progress: p.progress,
        endDate: p.endDate,
        isOverdue: Boolean(
          ![PROJECT_STATUS.COMPLETED, PROJECT_STATUS.CANCELLED].includes(
            p.status
          ) && p.endDate < window.todayUtc
        ),
      })),
    },
    tasks,
    workload,
    recentActivity,
  };
};

const getEmployeeDashboard = async ({ actor, startDate, endDate, now = new Date() }) => {
  const window = resolveDateWindow({ startDate, endDate, defaultDays: 7, now });
  const emp = await resolveActorEmployee(actor);

  if (!emp) {
    return {
      scope: 'personal',
      hasEmployeeProfile: false,
      dateRange: {
        startDate: window.startWorkDate,
        endDate: window.endWorkDate,
        timezone: env.COMPANY_TIMEZONE,
      },
      attendance: null,
      leaves: null,
      tasks: null,
      projects: { total: 0, items: [] },
      recentActivity: [],
    };
  }

  const [ownedProjects, memberRows] = await Promise.all([
    Project.find({ owner: emp._id }).select('_id').lean(),
    ProjectMember.find({ employee: emp._id, isActive: true })
      .select('project')
      .lean(),
  ]);
  const memberProjectIds = Array.from(
    new Set([
      ...ownedProjects.map((p) => p._id.toString()),
      ...memberRows.map((m) => m.project.toString()),
    ])
  ).map((id) => new mongoose.Types.ObjectId(id));

  const currentYear = Number(window.todayWorkDate.slice(0, 4));

  const [
    todayAttendance,
    personalAttAgg,
    leaveBalances,
    leaveMetrics,
    recentLeaves,
    taskMetrics,
    upcomingTasks,
    myProjects,
    recentActivity,
  ] = await Promise.all([
    Attendance.findOne({
      employee: emp._id,
      workDate: window.todayWorkDate,
    })
      .select('workDate checkInAt checkOutAt workDurationMinutes status')
      .lean(),
    Attendance.aggregate([
      {
        $match: {
          employee: emp._id,
          workDate: { $gte: window.startWorkDate, $lte: window.endWorkDate },
        },
      },
      {
        $group: {
          _id: null,
          totalDays: { $sum: 1 },
          presentDays: {
            $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] },
          },
          lateDays: {
            $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] },
          },
          totalMinutes: { $sum: '$workDurationMinutes' },
          avgDurationMinutes: { $avg: '$workDurationMinutes' },
        },
      },
    ]),
    computeEmployeeLeaveBalances(emp._id, currentYear),
    aggregateLeaveMetrics({ employeeIds: [emp._id], window }),
    LeaveRequest.find({ employee: emp._id })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('leaveType startDate endDate totalDays status')
      .lean(),
    aggregateTaskMetrics({ projectIds: null, assigneeId: emp._id, window }),
    Task.find({
      assignee: emp._id,
      status: { $ne: TASK_STATUS.DONE },
    })
      .populate('project', 'name projectCode')
      .sort({ dueDate: 1, priority: -1 })
      .limit(6)
      .select('title status priority dueDate project')
      .lean(),
    memberProjectIds.length > 0
      ? Project.find({ _id: { $in: memberProjectIds } })
          .select('name projectCode status priority progress endDate')
          .sort({ endDate: 1 })
          .limit(8)
          .lean()
      : Promise.resolve([]),
    fetchRecentActivity({ projectIds: memberProjectIds, limit: 8 }),
  ]);

  const attSummary = personalAttAgg[0] || {
    totalDays: 0,
    presentDays: 0,
    lateDays: 0,
    totalMinutes: 0,
    avgDurationMinutes: 0,
  };

  const activeAssignedCount = Math.max(
    0,
    taskMetrics.total - taskMetrics.completed
  );
  const workloadLimit = emp.workloadLimit || DEFAULT_WORKLOAD_LIMIT;

  return {
    scope: 'personal',
    hasEmployeeProfile: true,
    dateRange: {
      startDate: window.startWorkDate,
      endDate: window.endWorkDate,
      timezone: env.COMPANY_TIMEZONE,
    },
    attendance: {
      workDate: window.todayWorkDate,
      timezone: env.COMPANY_TIMEZONE,
      lateCutoff: env.ATTENDANCE_LATE_CUTOFF,
      today: todayAttendance
        ? {
            hasCheckedIn: true,
            hasCheckedOut: Boolean(todayAttendance.checkOutAt),
            status: todayAttendance.status,
            checkInAt: todayAttendance.checkInAt,
            checkOutAt: todayAttendance.checkOutAt,
            workDurationMinutes: todayAttendance.workDurationMinutes,
          }
        : {
            hasCheckedIn: false,
            hasCheckedOut: false,
            status: null,
            checkInAt: null,
            checkOutAt: null,
            workDurationMinutes: 0,
          },
      summary: {
        totalDays: attSummary.totalDays,
        presentDays: attSummary.presentDays,
        lateDays: attSummary.lateDays,
        totalMinutes: attSummary.totalMinutes,
        avgDurationMinutes: Math.round(attSummary.avgDurationMinutes || 0),
      },
    },
    leaves: {
      year: currentYear,
      balances: leaveBalances,
      statusCounts: leaveMetrics.byStatus,
      recentRequests: recentLeaves.map((l) => ({
        id: l._id.toString(),
        leaveType: l.leaveType,
        startDate: l.startDate,
        endDate: l.endDate,
        totalDays: l.totalDays,
        status: l.status,
      })),
    },
    tasks: {
      ...taskMetrics,
      activeCount: activeAssignedCount,
      workloadLimit,
      utilizationPct:
        workloadLimit > 0
          ? Math.min(100, Math.round((activeAssignedCount / workloadLimit) * 100))
          : 0,
      upcomingDeadlines: upcomingTasks.map((t) => ({
        id: t._id.toString(),
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate,
        isOverdue: Boolean(t.dueDate && t.dueDate < window.todayUtc),
        project: t.project
          ? {
              id: t.project._id.toString(),
              name: t.project.name,
              projectCode: t.project.projectCode,
            }
          : null,
      })),
    },
    projects: {
      total: myProjects.length,
      items: myProjects.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        projectCode: p.projectCode,
        status: p.status,
        priority: p.priority,
        progress: p.progress,
        endDate: p.endDate,
      })),
    },
    recentActivity,
  };
};

/**
 * Dispatches role-scoped dashboard analytics for Admin/HR (org), Manager (team), or Employee (personal).
 */
const getDashboardOverview = async ({
  actor,
  startDate = '',
  endDate = '',
  now = new Date(),
}) => {
  if (!actor) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  if ([ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    return getOrganizationDashboard({ startDate, endDate, now });
  }

  if (actor.role === ROLES.MANAGER) {
    return getManagerDashboard({ actor, startDate, endDate, now });
  }

  return getEmployeeDashboard({ actor, startDate, endDate, now });
};

/**
 * Returns full role-scoped analytics reports payload for Admin, HR, and Manager (403 for Employee).
 */
const getReportsData = async ({
  actor,
  startDate = '',
  endDate = '',
  now = new Date(),
}) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR, ROLES.MANAGER].includes(actor.role)) {
    throw new AppError(
      'Forbidden: insufficient permissions to access analytics reports',
      403,
      'FORBIDDEN'
    );
  }

  if ([ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    return getOrganizationDashboard({ startDate, endDate, now });
  }

  return getManagerDashboard({ actor, startDate, endDate, now });
};

module.exports = {
  resolveDateWindow,
  getDashboardOverview,
  getReportsData,
  aggregateEmployeeMetrics,
  aggregateAttendanceMetrics,
  aggregateLeaveMetrics,
  aggregateProjectMetrics,
  aggregateTaskMetrics,
  aggregateWorkloadMetrics,
};
