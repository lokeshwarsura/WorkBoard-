const mongoose = require('mongoose');
const Task = require('../models/Task.model');
const Employee = require('../models/Employee.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const env = require('../config/env');
const { getCompanyWorkDate } = require('../utils/timezone');
const {
  TASK_STATUS,
  LEAVE_STATUS,
  DEFAULT_WORKLOAD_LIMIT,
} = require('../config/constants');

const toUtcDayStart = (dateInput) => {
  if (!dateInput) return null;
  const raw = typeof dateInput === 'string' ? dateInput.trim() : dateInput;
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
};

/**
 * Computes active task workload breakdown for an employee against their workloadLimit.
 */
const getEmployeeWorkload = async (
  employeeId,
  { session = null, excludeTaskId = null, now = new Date() } = {}
) => {
  let empQuery = Employee.findById(employeeId)
    .select('workloadLimit employmentStatus')
    .lean();
  if (session) empQuery = empQuery.session(session);
  const employee = await empQuery;

  const workloadLimit = employee?.workloadLimit || DEFAULT_WORKLOAD_LIMIT;
  const companyWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = toUtcDayStart(companyWorkDate);

  const filter = {
    assignee: employeeId,
    status: { $ne: TASK_STATUS.DONE },
  };
  if (excludeTaskId) {
    filter._id = { $ne: excludeTaskId };
  }

  let taskQuery = Task.find(filter).select('status priority dueDate').lean();
  if (session) taskQuery = taskQuery.session(session);
  const activeTasks = await taskQuery;

  let todoTasks = 0;
  let inProgressTasks = 0;
  let inReviewTasks = 0;
  let highUrgentTasks = 0;
  let overdueTasks = 0;

  for (const task of activeTasks) {
    if (task.status === TASK_STATUS.TODO) todoTasks += 1;
    if (task.status === TASK_STATUS.IN_PROGRESS) inProgressTasks += 1;
    if (task.status === TASK_STATUS.IN_REVIEW) inReviewTasks += 1;
    if (task.priority === 'high' || task.priority === 'urgent') {
      highUrgentTasks += 1;
    }
    if (task.dueDate) {
      const dueUtc = toUtcDayStart(task.dueDate);
      if (dueUtc && todayUtc && dueUtc < todayUtc) {
        overdueTasks += 1;
      }
    }
  }

  const totalActiveTasks = activeTasks.length;
  const warningThreshold = Math.max(1, Math.ceil(workloadLimit * 0.8));

  return {
    totalActiveTasks,
    todoTasks,
    inProgressTasks,
    inReviewTasks,
    highUrgentTasks,
    overdueTasks,
    workloadLimit,
    isAtLimit: totalActiveTasks >= workloadLimit,
    isNearLimit: totalActiveTasks >= warningThreshold,
  };
};

/**
 * Checks approved leaves for an employee that overlap the target date window or today.
 */
const getApprovedLeaveConflicts = async (
  employeeId,
  { dueDate = null, startDate = null, session = null, now = new Date() } = {}
) => {
  const companyWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = toUtcDayStart(companyWorkDate);
  const dueUtc = toUtcDayStart(dueDate);
  const startUtc = toUtcDayStart(startDate);

  const checkWindows = [];
  if (dueUtc) {
    const windowStart = startUtc && startUtc < dueUtc ? startUtc : dueUtc;
    checkWindows.push({ start: windowStart, end: dueUtc, reason: 'due_date' });
  }
  if (todayUtc) {
    checkWindows.push({ start: todayUtc, end: todayUtc, reason: 'today' });
  }

  if (checkWindows.length === 0) {
    return [];
  }

  const overallStart = checkWindows.reduce(
    (min, w) => (w.start < min ? w.start : min),
    checkWindows[0].start
  );
  const overallEnd = checkWindows.reduce(
    (max, w) => (w.end > max ? w.end : max),
    checkWindows[0].end
  );

  let leaveQuery = LeaveRequest.find({
    employee: employeeId,
    status: LEAVE_STATUS.APPROVED,
    startDate: { $lte: overallEnd },
    endDate: { $gte: overallStart },
  })
    .select('leaveType startDate endDate totalDays')
    .sort({ startDate: 1 })
    .lean();

  if (session) leaveQuery = leaveQuery.session(session);
  const approvedLeaves = await leaveQuery;

  return approvedLeaves.map((leave) => {
    const lStart = new Date(leave.startDate);
    const lEnd = new Date(leave.endDate);
    const overlapsDueDate = dueUtc
      ? lStart <= dueUtc && lEnd >= (startUtc && startUtc < dueUtc ? startUtc : dueUtc)
      : false;
    const isOnLeaveToday = todayUtc ? lStart <= todayUtc && lEnd >= todayUtc : false;

    return {
      id: leave._id.toString(),
      leaveType: leave.leaveType,
      startDate: leave.startDate,
      endDate: leave.endDate,
      totalDays: leave.totalDays,
      overlapsDueDate,
      isOnLeaveToday,
    };
  });
};

const toObjectId = (val) => {
  if (!val) return null;
  if (val instanceof mongoose.Types.ObjectId) return val;
  const str = typeof val === 'object' && val._id ? val._id.toString() : String(val);
  return mongoose.Types.ObjectId.isValid(str)
    ? new mongoose.Types.ObjectId(str)
    : null;
};

/**
 * Computes active task workload breakdowns for multiple employees in a single Task aggregation.
 */
const getEmployeesWorkloadMap = async (
  employeeDocsOrIds = [],
  { excludeTaskId = null, now = new Date() } = {}
) => {
  const limitById = new Map();
  const objectIds = [];
  const seen = new Set();

  for (const item of employeeDocsOrIds) {
    const rawId = item && typeof item === 'object' && item._id ? item._id : item;
    const oid = toObjectId(rawId);
    if (!oid) continue;
    const key = oid.toString();
    if (!seen.has(key)) {
      seen.add(key);
      objectIds.push(oid);
    }
    if (item && typeof item === 'object' && typeof item.workloadLimit === 'number') {
      limitById.set(key, item.workloadLimit);
    }
  }

  const workloadMap = new Map();
  if (objectIds.length === 0) return workloadMap;

  const missingLimitIds = objectIds.filter((oid) => !limitById.has(oid.toString()));

  const companyWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = toUtcDayStart(companyWorkDate);

  const matchFilter = {
    assignee: { $in: objectIds },
    status: { $ne: TASK_STATUS.DONE },
  };
  if (excludeTaskId && mongoose.Types.ObjectId.isValid(String(excludeTaskId))) {
    matchFilter._id = { $ne: new mongoose.Types.ObjectId(String(excludeTaskId)) };
  }

  const [missingEmployees, aggRows] = await Promise.all([
    missingLimitIds.length > 0
      ? Employee.find({ _id: { $in: missingLimitIds } })
          .select('workloadLimit')
          .lean()
      : Promise.resolve([]),
    Task.aggregate([
      { $match: matchFilter },
      {
        $group: {
          _id: '$assignee',
          totalActiveTasks: { $sum: 1 },
          todoTasks: {
            $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.TODO] }, 1, 0] },
          },
          inProgressTasks: {
            $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.IN_PROGRESS] }, 1, 0] },
          },
          inReviewTasks: {
            $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.IN_REVIEW] }, 1, 0] },
          },
          highUrgentTasks: {
            $sum: { $cond: [{ $in: ['$priority', ['high', 'urgent']] }, 1, 0] },
          },
          overdueTasks: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: [{ $type: '$dueDate' }, 'date'] },
                    { $lt: ['$dueDate', todayUtc] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  for (const emp of missingEmployees) {
    limitById.set(emp._id.toString(), emp.workloadLimit || DEFAULT_WORKLOAD_LIMIT);
  }

  const statsById = new Map(aggRows.map((r) => [r._id.toString(), r]));

  for (const oid of objectIds) {
    const key = oid.toString();
    const workloadLimit = limitById.get(key) || DEFAULT_WORKLOAD_LIMIT;
    const row = statsById.get(key);
    const totalActiveTasks = row?.totalActiveTasks || 0;
    const warningThreshold = Math.max(1, Math.ceil(workloadLimit * 0.8));

    workloadMap.set(key, {
      totalActiveTasks,
      todoTasks: row?.todoTasks || 0,
      inProgressTasks: row?.inProgressTasks || 0,
      inReviewTasks: row?.inReviewTasks || 0,
      highUrgentTasks: row?.highUrgentTasks || 0,
      overdueTasks: row?.overdueTasks || 0,
      workloadLimit,
      isAtLimit: totalActiveTasks >= workloadLimit,
      isNearLimit: totalActiveTasks >= warningThreshold,
    });
  }

  return workloadMap;
};

/**
 * Fetches approved leave overlaps for multiple employees in a single batch query.
 */
const getApprovedLeaveConflictsMap = async (
  employeeIds = [],
  { dueDate = null, startDate = null, now = new Date() } = {}
) => {
  const objectIds = Array.from(
    new Set(
      employeeIds
        .map((id) => toObjectId(id))
        .filter(Boolean)
        .map((oid) => oid.toString())
    )
  ).map((s) => new mongoose.Types.ObjectId(s));

  const conflictMap = new Map(objectIds.map((oid) => [oid.toString(), []]));
  if (objectIds.length === 0) return conflictMap;

  const companyWorkDate = getCompanyWorkDate(now, env.COMPANY_TIMEZONE);
  const todayUtc = toUtcDayStart(companyWorkDate);
  const dueUtc = toUtcDayStart(dueDate);
  const startUtc = toUtcDayStart(startDate);

  const checkWindows = [];
  if (dueUtc) {
    const windowStart = startUtc && startUtc < dueUtc ? startUtc : dueUtc;
    checkWindows.push({ start: windowStart, end: dueUtc });
  }
  if (todayUtc) {
    checkWindows.push({ start: todayUtc, end: todayUtc });
  }

  if (checkWindows.length === 0) return conflictMap;

  const overallStart = checkWindows.reduce(
    (min, w) => (w.start < min ? w.start : min),
    checkWindows[0].start
  );
  const overallEnd = checkWindows.reduce(
    (max, w) => (w.end > max ? w.end : max),
    checkWindows[0].end
  );

  const approvedLeaves = await LeaveRequest.find({
    employee: { $in: objectIds },
    status: LEAVE_STATUS.APPROVED,
    startDate: { $lte: overallEnd },
    endDate: { $gte: overallStart },
  })
    .select('employee leaveType startDate endDate totalDays')
    .sort({ startDate: 1 })
    .lean();

  for (const leave of approvedLeaves) {
    const empKey = leave.employee.toString();
    const lStart = new Date(leave.startDate);
    const lEnd = new Date(leave.endDate);
    const overlapsDueDate = dueUtc
      ? lStart <= dueUtc && lEnd >= (startUtc && startUtc < dueUtc ? startUtc : dueUtc)
      : false;
    const isOnLeaveToday = todayUtc ? lStart <= todayUtc && lEnd >= todayUtc : false;

    const bucket = conflictMap.get(empKey) || [];
    bucket.push({
      id: leave._id.toString(),
      leaveType: leave.leaveType,
      startDate: leave.startDate,
      endDate: leave.endDate,
      totalDays: leave.totalDays,
      overlapsDueDate,
      isOnLeaveToday,
    });
    conflictMap.set(empKey, bucket);
  }

  return conflictMap;
};

module.exports = {
  getEmployeeWorkload,
  getApprovedLeaveConflicts,
  getEmployeesWorkloadMap,
  getApprovedLeaveConflictsMap,
};
