const mongoose = require('mongoose');
const Project = require('../models/Project.model');
const ProjectMember = require('../models/ProjectMember.model');
const Task = require('../models/Task.model');
const ActivityLog = require('../models/ActivityLog.model');
const Department = require('../models/Department.model');
const Employee = require('../models/Employee.model');
const AppError = require('../utils/AppError');
const { runInTransaction } = require('../utils/transaction.utils');
const notificationService = require('./notification.service');
const {
  getEmployeeWorkload,
  getApprovedLeaveConflicts,
  getEmployeesWorkloadMap,
  getApprovedLeaveConflictsMap,
} = require('./availability.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  PROJECT_STATUS,
  PROJECT_PRIORITIES,
  PROJECT_MEMBER_ROLES,
  TASK_STATUS,
  DEFAULT_WORKLOAD_LIMIT,
} = require('../config/constants');

const PROJECT_STATUS_LIST = Object.values(PROJECT_STATUS);
const ALLOWED_SORT_FIELDS = new Set([
  'createdAt',
  'startDate',
  'endDate',
  'name',
  'projectCode',
  'progress',
  'priority',
  'status',
]);

const PROJECT_STATUS_TRANSITIONS = Object.freeze({
  [PROJECT_STATUS.PLANNING]: [
    PROJECT_STATUS.ACTIVE,
    PROJECT_STATUS.ON_HOLD,
    PROJECT_STATUS.CANCELLED,
  ],
  [PROJECT_STATUS.ACTIVE]: [
    PROJECT_STATUS.PLANNING,
    PROJECT_STATUS.ON_HOLD,
    PROJECT_STATUS.COMPLETED,
    PROJECT_STATUS.CANCELLED,
  ],
  [PROJECT_STATUS.ON_HOLD]: [
    PROJECT_STATUS.ACTIVE,
    PROJECT_STATUS.COMPLETED,
    PROJECT_STATUS.CANCELLED,
  ],
  [PROJECT_STATUS.COMPLETED]: [PROJECT_STATUS.ACTIVE],
  [PROJECT_STATUS.CANCELLED]: [],
});

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toUtcDate = (input, fieldName) => {
  const raw = typeof input === 'string' ? input.trim() : input;
  const parsed = new Date(raw);
  if (!raw || Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'INVALID_DATE');
  }
  return parsed;
};

const formatEmployeeMini = (emp) => {
  if (!emp) return null;
  if (typeof emp === 'object' && emp._id) {
    return {
      id: emp._id.toString(),
      employeeId: emp.employeeId,
      firstName: emp.firstName,
      lastName: emp.lastName,
      fullName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
      email: emp.email,
      designation: emp.designation,
      employmentStatus: emp.employmentStatus,
      workloadLimit: emp.workloadLimit,
      department:
        emp.department && typeof emp.department === 'object' && emp.department._id
          ? {
              id: emp.department._id.toString(),
              name: emp.department.name,
              code: emp.department.code,
            }
          : emp.department
          ? { id: emp.department.toString() }
          : null,
    };
  }
  return { id: emp.toString() };
};

const formatProject = (doc, extras = {}) => {
  const obj =
    typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : doc;
  const dept = obj.department;

  return {
    id: (obj._id || obj.id).toString(),
    name: obj.name,
    projectCode: obj.projectCode,
    description: obj.description || '',
    owner: formatEmployeeMini(obj.owner),
    department:
      dept && typeof dept === 'object' && dept._id
        ? {
            id: dept._id.toString(),
            name: dept.name,
            code: dept.code,
          }
        : dept
        ? { id: dept.toString() }
        : null,
    startDate: obj.startDate,
    endDate: obj.endDate,
    status: obj.status,
    priority: obj.priority,
    progress: Number(obj.progress) || 0,
    allowedNextStatuses: PROJECT_STATUS_TRANSITIONS[obj.status] || [],
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
    ...extras,
  };
};

const resolveActorEmployee = async (actor, { session = null, required = true } = {}) => {
  if (!actor) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  let query = actor.employee
    ? Employee.findById(actor.employee)
    : Employee.findOne({ user: actor.id });
  if (session) {
    query = query.session(session);
  } else {
    query = query.lean();
  }
  const employee = await query;

  if (required && !employee) {
    throw new AppError(
      'A linked employee profile is required for project operations',
      403,
      'EMPLOYEE_PROFILE_REQUIRED'
    );
  }
  return employee;
};

const getProjectAccessContext = async ({ actor, projectId, session = null }) => {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new AppError('Invalid project ID format', 400, 'INVALID_ID');
  }

  let projectQuery = Project.findById(projectId)
    .populate('owner', 'employeeId firstName lastName email designation employmentStatus workloadLimit')
    .populate('department', 'name code isActive');
  if (session) {
    projectQuery = projectQuery.session(session);
  } else {
    projectQuery = projectQuery.lean();
  }
  const project = await projectQuery;

  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const actorEmployee = await resolveActorEmployee(actor, {
    session,
    required: actor?.role !== ROLES.ADMIN,
  });
  const actorEmployeeId = actorEmployee?._id?.toString() || null;

  let membership = null;
  if (actorEmployeeId) {
    let memQuery = ProjectMember.findOne({
      project: project._id,
      employee: actorEmployeeId,
      isActive: true,
    });
    if (session) {
      memQuery = memQuery.session(session);
    } else {
      memQuery = memQuery.lean();
    }
    membership = await memQuery;
  }

  const ownerId = project.owner?._id?.toString() || project.owner?.toString();
  const isAdmin = actor?.role === ROLES.ADMIN;
  const isHR = actor?.role === ROLES.HR;
  const isOwner = Boolean(actorEmployeeId && ownerId && actorEmployeeId === ownerId);
  const isActiveMember = Boolean(membership);

  const canRead = isAdmin || isHR || isOwner || isActiveMember;
  const canManage =
    isAdmin ||
    (actor?.role === ROLES.MANAGER &&
      (isOwner || (isActiveMember && membership.role === 'lead')));

  return {
    project,
    actorEmployee,
    membership,
    canRead,
    canManage,
  };
};

const populateProjectById = async (projectId) =>
  Project.findById(projectId)
    .populate('owner', 'employeeId firstName lastName email designation employmentStatus workloadLimit')
    .populate('department', 'name code isActive');

/**
 * Lists projects scoped by caller role (Admin/HR org-wide; Manager/Employee scoped to assigned/owned projects).
 */
const listProjects = async ({
  actor,
  page = 1,
  limit = 10,
  search = '',
  status = '',
  priority = '',
  department = '',
  scope = 'all',
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const safeSortField = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : 'createdAt';
  const safeSortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const actorEmployee = await resolveActorEmployee(actor, { required: false });
  const filter = {};

  if (!isPrivileged || scope === 'my') {
    if (!actorEmployee) {
      return {
        projects: [],
        meta: { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
      };
    }

    const memberships = await ProjectMember.find({
      employee: actorEmployee._id,
      isActive: true,
    })
      .select('project')
      .lean();

    const memberProjectIds = memberships.map((m) => m.project);
    filter.$or = [
      { owner: actorEmployee._id },
      { _id: { $in: memberProjectIds } },
    ];
  }

  if (status && PROJECT_STATUS_LIST.includes(String(status).trim().toLowerCase())) {
    filter.status = String(status).trim().toLowerCase();
  }

  if (priority && PROJECT_PRIORITIES.includes(String(priority).trim().toLowerCase())) {
    filter.priority = String(priority).trim().toLowerCase();
  }

  if (department) {
    if (!mongoose.Types.ObjectId.isValid(department)) {
      throw new AppError('Invalid department filter ID', 400, 'INVALID_ID');
    }
    filter.department = new mongoose.Types.ObjectId(department);
  }

  if (search && typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [{ name: regex }, { projectCode: regex }, { description: regex }],
    });
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('owner', 'employeeId firstName lastName email designation')
      .populate('department', 'name code isActive')
      .sort({ [safeSortField]: safeSortDir, _id: 1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const projectIds = projects.map((p) => p._id);
  let memberCountMap = new Map();
  let taskStatsMap = new Map();

  if (projectIds.length > 0) {
    const [memberCounts, taskStats] = await Promise.all([
      ProjectMember.aggregate([
        { $match: { project: { $in: projectIds }, isActive: true } },
        { $group: { _id: '$project', count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { project: { $in: projectIds } } },
        {
          $group: {
            _id: '$project',
            total: { $sum: 1 },
            done: {
              $sum: { $cond: [{ $eq: ['$status', TASK_STATUS.DONE] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    memberCountMap = new Map(
      memberCounts.map((item) => [item._id.toString(), item.count])
    );
    taskStatsMap = new Map(
      taskStats.map((item) => [
        item._id.toString(),
        { total: item.total, done: item.done },
      ])
    );
  }

  return {
    projects: projects.map((p) => {
      const id = p._id.toString();
      return formatProject(p, {
        memberCount: memberCountMap.get(id) || 0,
        taskStats: taskStatsMap.get(id) || { total: 0, done: 0 },
      });
    }),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Retrieves detailed project metadata, active member count, and task status summary.
 */
const getProjectById = async ({ actor, projectId }) => {
  const ctx = await getProjectAccessContext({ actor, projectId });
  if (!ctx.canRead) {
    throw new AppError(
      'Forbidden: you do not have access to this project',
      403,
      'FORBIDDEN'
    );
  }

  const [memberCount, taskCounts] = await Promise.all([
    ProjectMember.countDocuments({ project: ctx.project._id, isActive: true }),
    Task.aggregate([
      { $match: { project: ctx.project._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const byStatus = { todo: 0, in_progress: 0, in_review: 0, done: 0 };
  let totalTasks = 0;
  for (const row of taskCounts) {
    byStatus[row._id] = row.count;
    totalTasks += row.count;
  }

  return formatProject(ctx.project, {
    memberCount,
    canManage: ctx.canManage,
    taskStats: {
      total: totalTasks,
      ...byStatus,
    },
  });
};

/**
 * Creates a project, automatically adds owner as active project lead, and logs creation atomically.
 */
const createProject = async ({ actor, payload }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: only Admin or Manager users can create projects',
      403,
      'FORBIDDEN'
    );
  }

  const startDate = toUtcDate(payload.startDate, 'startDate');
  const endDate = toUtcDate(payload.endDate, 'endDate');
  if (endDate < startDate) {
    throw new AppError(
      'End date must be on or after start date',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const projectCode = String(payload.projectCode || '').trim().toUpperCase();

  try {
    const createdId = await runInTransaction(async (session) => {
      const actorEmployee = await resolveActorEmployee(actor, {
        session,
        required: true,
      });

      const department = await Department.findById(payload.department).session(
        session
      );
      if (!department) {
        throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
      }
      if (!department.isActive) {
        throw new AppError(
          'Cannot assign project to an inactive department',
          400,
          'INACTIVE_DEPARTMENT'
        );
      }

      let ownerEmployee = actorEmployee;
      if (payload.owner) {
        if (!mongoose.Types.ObjectId.isValid(payload.owner)) {
          throw new AppError('Invalid project owner ID', 400, 'INVALID_ID');
        }
        if (
          actor.role === ROLES.MANAGER &&
          String(payload.owner) !== actorEmployee._id.toString()
        ) {
          throw new AppError(
            'Managers can only create projects with themselves as owner',
            403,
            'FORBIDDEN'
          );
        }
        ownerEmployee = await Employee.findById(payload.owner).session(session);
        if (!ownerEmployee) {
          throw new AppError('Project owner employee not found', 404, 'OWNER_NOT_FOUND');
        }
      }

      if (ownerEmployee.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
        throw new AppError(
          'Project owner must be an active employee',
          400,
          'EMPLOYEE_NOT_ACTIVE'
        );
      }

      const duplicate = await Project.findOne({ projectCode }).session(session);
      if (duplicate) {
        throw new AppError(
          `Project code "${projectCode}" already exists`,
          409,
          'DUPLICATE_PROJECT_CODE'
        );
      }

      const requestedStatus = payload.status || PROJECT_STATUS.PLANNING;
      if (
        ![PROJECT_STATUS.PLANNING, PROJECT_STATUS.ACTIVE].includes(requestedStatus)
      ) {
        throw new AppError(
          'New projects must start in planning or active status',
          400,
          'INVALID_INITIAL_STATUS'
        );
      }

      const [project] = await Project.create(
        [
          {
            name: payload.name,
            projectCode,
            description: payload.description || '',
            owner: ownerEmployee._id,
            department: department._id,
            startDate,
            endDate,
            status: requestedStatus,
            priority: payload.priority || 'medium',
            progress: 0,
          },
        ],
        { session }
      );

      await ProjectMember.create(
        [
          {
            project: project._id,
            employee: ownerEmployee._id,
            role: 'lead',
            joinedAt: new Date(),
            isActive: true,
          },
        ],
        { session }
      );

      await ActivityLog.create(
        [
          {
            actor: actorEmployee._id,
            project: project._id,
            action: 'PROJECT_CREATED',
            description: `Project "${project.name}" (${project.projectCode}) created with owner ${ownerEmployee.employeeId}`,
          },
        ],
        { session }
      );

      return {
        projectId: project._id,
        projectName: project.name,
        projectCode: project.projectCode,
        ownerEmployeeId: ownerEmployee._id,
      };
    });

    await notificationService.notifyProjectMemberAdded({
      projectId: createdId.projectId,
      projectName: createdId.projectName,
      projectCode: createdId.projectCode,
      memberEmployeeId: createdId.ownerEmployeeId,
      memberRole: 'lead',
      actorUserId: actor.id,
    });

    const populated = await populateProjectById(createdId.projectId);
    return formatProject(populated, {
      memberCount: 1,
      canManage: true,
      taskStats: { total: 0, todo: 0, in_progress: 0, in_review: 0, done: 0 },
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        `Project code "${projectCode}" already exists`,
        409,
        'DUPLICATE_PROJECT_CODE'
      );
    }
    throw err;
  }
};

/**
 * Updates permitted project metadata, reassigning owner lead membership atomically when changed.
 */
const updateProject = async ({ actor, projectId, payload }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: insufficient permissions to update projects',
      403,
      'FORBIDDEN'
    );
  }

  const updateMeta = await runInTransaction(async (session) => {
    const ctx = await getProjectAccessContext({ actor, projectId, session });
    if (!ctx.canManage) {
      throw new AppError(
        'Forbidden: only Admin or the project lead can update this project',
        403,
        'FORBIDDEN'
      );
    }

    const project = ctx.project;
    if (project.status === PROJECT_STATUS.CANCELLED) {
      throw new AppError(
        'Cancelled projects cannot be edited',
        400,
        'PROJECT_CANCELLED'
      );
    }

    const prevOwner = project.owner?._id?.toString() || project.owner?.toString();
    const prevPriority = project.priority;
    const prevEndTime = project.endDate ? new Date(project.endDate).getTime() : null;
    const prevName = project.name;
    let newOwnerEmployeeId = null;

    if (payload.department) {
      const dept = await Department.findById(payload.department).session(session);
      if (!dept) {
        throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
      }
      if (!dept.isActive) {
        throw new AppError(
          'Cannot assign project to an inactive department',
          400,
          'INACTIVE_DEPARTMENT'
        );
      }
      project.department = dept._id;
    }

    if (payload.owner !== undefined) {
      if (actor.role !== ROLES.ADMIN) {
        throw new AppError(
          'Only Admin users can reassign project ownership',
          403,
          'FORBIDDEN'
        );
      }
      const newOwner = await Employee.findById(payload.owner).session(session);
      if (!newOwner) {
        throw new AppError('Owner employee not found', 404, 'OWNER_NOT_FOUND');
      }
      if (newOwner.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
        throw new AppError(
          'Project owner must be an active employee',
          400,
          'EMPLOYEE_NOT_ACTIVE'
        );
      }
      project.owner = newOwner._id;
      if (newOwner._id.toString() !== prevOwner) {
        newOwnerEmployeeId = newOwner._id.toString();
      }

      await ProjectMember.findOneAndUpdate(
        { project: project._id, employee: newOwner._id },
        {
          $set: { role: 'lead', isActive: true },
          $setOnInsert: { joinedAt: new Date() },
        },
        { upsert: true, new: true, session }
      );
    }

    if (payload.name !== undefined) project.name = payload.name;
    if (payload.description !== undefined) project.description = payload.description;
    if (payload.priority !== undefined) project.priority = payload.priority;
    if (payload.startDate !== undefined) {
      project.startDate = toUtcDate(payload.startDate, 'startDate');
    }
    if (payload.endDate !== undefined) {
      project.endDate = toUtcDate(payload.endDate, 'endDate');
    }

    if (project.endDate < project.startDate) {
      throw new AppError(
        'End date must be on or after start date',
        400,
        'INVALID_DATE_RANGE'
      );
    }

    await project.save({ session });

    const changes = [];
    if (project.name !== prevName) changes.push(`name:${project.name}`);
    if (project.priority !== prevPriority) changes.push(`priority:${project.priority}`);
    if (new Date(project.endDate).getTime() !== prevEndTime) {
      changes.push(`deadline:${new Date(project.endDate).toISOString().slice(0, 10)}`);
    }
    if (newOwnerEmployeeId) changes.push('owner');

    const actorEmployee = ctx.actorEmployee || project.owner;
    await ActivityLog.create(
      [
        {
          actor: actorEmployee._id || actorEmployee,
          project: project._id,
          action: 'PROJECT_UPDATED',
          description: `Project "${project.name}" details updated`,
        },
      ],
      { session }
    );

    return {
      projectId: project._id,
      projectName: project.name,
      projectCode: project.projectCode,
      changes,
      newOwnerEmployeeId,
    };
  });

  if (updateMeta.newOwnerEmployeeId) {
    await notificationService.notifyProjectMemberAdded({
      projectId: updateMeta.projectId,
      projectName: updateMeta.projectName,
      projectCode: updateMeta.projectCode,
      memberEmployeeId: updateMeta.newOwnerEmployeeId,
      memberRole: 'lead',
      actorUserId: actor.id,
    });
  }

  if (updateMeta.changes.length > 0) {
    const activeMembers = await ProjectMember.find({
      project: updateMeta.projectId,
      isActive: true,
    }).select('employee');

    await notificationService.notifyProjectUpdated({
      projectId: updateMeta.projectId,
      projectName: updateMeta.projectName,
      projectCode: updateMeta.projectCode,
      memberEmployeeIds: activeMembers.map((m) => m.employee),
      summaryText: 'project timeline, priority, or ownership updated',
      changeKey: updateMeta.changes.join('|'),
      actorUserId: actor.id,
    });
  }

  return getProjectById({ actor, projectId });
};

/**
 * Transitions a project's lifecycle status while enforcing valid transition rules.
 */
const updateProjectStatus = async ({ actor, projectId, status }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: insufficient permissions to change project status',
      403,
      'FORBIDDEN'
    );
  }

  const cleanStatus = String(status || '').trim().toLowerCase();

  const statusMeta = await runInTransaction(async (session) => {
    const ctx = await getProjectAccessContext({ actor, projectId, session });
    if (!ctx.canManage) {
      throw new AppError(
        'Forbidden: only Admin or the project lead can change project status',
        403,
        'FORBIDDEN'
      );
    }

    const project = ctx.project;
    const currentStatus = project.status;
    if (currentStatus === cleanStatus) {
      throw new AppError(
        `Project is already in "${cleanStatus}" status`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    const allowedTargets = PROJECT_STATUS_TRANSITIONS[currentStatus] || [];
    if (!allowedTargets.includes(cleanStatus)) {
      throw new AppError(
        `Cannot transition project status from "${currentStatus}" to "${cleanStatus}"`,
        400,
        'INVALID_STATUS_TRANSITION'
      );
    }

    project.status = cleanStatus;
    await project.save({ session });

    const actorEmployee = ctx.actorEmployee || project.owner;
    await ActivityLog.create(
      [
        {
          actor: actorEmployee._id || actorEmployee,
          project: project._id,
          action: 'PROJECT_STATUS_CHANGED',
          description: `Project status changed from ${currentStatus} to ${cleanStatus}`,
        },
      ],
      { session }
    );

    return {
      projectId: project._id,
      projectName: project.name,
      projectCode: project.projectCode,
    };
  });

  const activeMembers = await ProjectMember.find({
    project: statusMeta.projectId,
    isActive: true,
  }).select('employee');

  await notificationService.notifyProjectUpdated({
    projectId: statusMeta.projectId,
    projectName: statusMeta.projectName,
    projectCode: statusMeta.projectCode,
    memberEmployeeIds: activeMembers.map((m) => m.employee),
    summaryText: `status changed to ${cleanStatus.replace('_', ' ')}`,
    changeKey: `status:${cleanStatus}`,
    actorUserId: actor.id,
  });

  return getProjectById({ actor, projectId });
};

/**
 * Safely deletes a project only when it has zero associated tasks.
 */
const deleteProject = async ({ actor, projectId }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: insufficient permissions to delete projects',
      403,
      'FORBIDDEN'
    );
  }

  return runInTransaction(async (session) => {
    const ctx = await getProjectAccessContext({ actor, projectId, session });
    if (!ctx.canManage) {
      throw new AppError(
        'Forbidden: only Admin or the project lead can delete this project',
        403,
        'FORBIDDEN'
      );
    }

    const hasTasks = await Task.exists({ project: ctx.project._id }).session(session);
    if (hasTasks) {
      throw new AppError(
        'Cannot delete project while tasks exist. Remove tasks or cancel the project instead.',
        409,
        'PROJECT_HAS_TASKS'
      );
    }

    await Promise.all([
      ProjectMember.deleteMany({ project: ctx.project._id }).session(session),
      ActivityLog.deleteMany({ project: ctx.project._id }).session(session),
      Project.findByIdAndDelete(ctx.project._id).session(session),
    ]);

    return { deletedProjectId: ctx.project._id.toString() };
  });
};

/**
 * Lists active members for a project enriched with current task workload & today's leave availability.
 */
const listProjectMembers = async ({ actor, projectId }) => {
  const ctx = await getProjectAccessContext({ actor, projectId });
  if (!ctx.canRead) {
    throw new AppError(
      'Forbidden: you do not have permission to view members of this project',
      403,
      'FORBIDDEN'
    );
  }

  const members = await ProjectMember.find({
    project: ctx.project._id,
    isActive: true,
  })
    .populate({
      path: 'employee',
      select:
        'employeeId firstName lastName email designation department employmentStatus workloadLimit',
      populate: { path: 'department', select: 'name code' },
    })
    .sort({ role: 1, joinedAt: 1 })
    .lean();

  const workloadInputs = members
    .map((member) => member.employee)
    .filter(Boolean);
  const memberEmpIds = members
    .map((member) => member.employee?._id || member.employee)
    .filter(Boolean);

  const [workloadMap, leaveConflictsMap] = await Promise.all([
    getEmployeesWorkloadMap(workloadInputs),
    getApprovedLeaveConflictsMap(memberEmpIds),
  ]);

  const ownerIdStr = String(ctx.project.owner?._id || ctx.project.owner);
  const enriched = members.map((member) => {
    const empId = member.employee?._id || member.employee;
    const empKey = empId ? empId.toString() : '';
    const workload =
      workloadMap.get(empKey) || {
        totalActiveTasks: 0,
        todoTasks: 0,
        inProgressTasks: 0,
        inReviewTasks: 0,
        highUrgentTasks: 0,
        overdueTasks: 0,
        workloadLimit: DEFAULT_WORKLOAD_LIMIT,
        isAtLimit: false,
        isNearLimit: false,
      };
    const leaveConflicts = leaveConflictsMap.get(empKey) || [];

    return {
      id: member._id.toString(),
      project: member.project.toString(),
      role: member.role,
      joinedAt: member.joinedAt,
      isActive: member.isActive,
      isProjectOwner: ownerIdStr === empKey,
      employee: formatEmployeeMini(member.employee),
      workload,
      onLeaveToday: leaveConflicts.some((l) => l.isOnLeaveToday),
      activeLeaves: leaveConflicts,
    };
  });

  return enriched;
};

/**
 * Returns assignee workload & approved leave conflict warnings for a candidate employee & optional dueDate.
 */
const getAssigneeInsights = async ({
  actor,
  projectId,
  employeeId = '',
  dueDate = '',
}) => {
  const ctx = await getProjectAccessContext({ actor, projectId });
  if (!ctx.canManage && ![ROLES.ADMIN, ROLES.HR].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: insufficient permissions to view assignee insights',
      403,
      'FORBIDDEN'
    );
  }

  const targetDue = dueDate ? toUtcDate(dueDate, 'dueDate') : null;

  if (employeeId) {
    if (!mongoose.Types.ObjectId.isValid(employeeId)) {
      throw new AppError('Invalid employee ID format', 400, 'INVALID_ID');
    }
    const member = await ProjectMember.findOne({
      project: ctx.project._id,
      employee: employeeId,
      isActive: true,
    });
    if (!member) {
      throw new AppError(
        'Selected employee is not an active member of this project',
        400,
        'ASSIGNEE_NOT_PROJECT_MEMBER'
      );
    }

    const [workload, leaveConflicts] = await Promise.all([
      getEmployeeWorkload(employeeId),
      getApprovedLeaveConflicts(employeeId, { dueDate: targetDue }),
    ]);

    return {
      employeeId,
      workload,
      leaveConflicts,
      hasLeaveConflict: leaveConflicts.some((l) =>
        targetDue ? l.overlapsDueDate : l.isOnLeaveToday
      ),
    };
  }

  const activeMembers = await ProjectMember.find({
    project: ctx.project._id,
    isActive: true,
  })
    .populate({
      path: 'employee',
      select:
        'employeeId firstName lastName email designation department employmentStatus workloadLimit',
      populate: { path: 'department', select: 'name code' },
    })
    .sort({ role: 1, joinedAt: 1 })
    .lean();

  const validMembers = activeMembers.filter((m) => m.employee && m.employee._id);
  const validEmployees = validMembers.map((m) => m.employee);
  const validEmpIds = validEmployees.map((emp) => emp._id);

  const [workloadMap, leaveConflictsMap] = await Promise.all([
    getEmployeesWorkloadMap(validEmployees),
    getApprovedLeaveConflictsMap(validEmpIds, { dueDate: targetDue }),
  ]);

  const candidates = validMembers.map((m) => {
    const empKey = m.employee._id.toString();
    const workload = workloadMap.get(empKey) || null;
    const leaveConflicts = leaveConflictsMap.get(empKey) || [];
    return {
      employee: formatEmployeeMini(m.employee),
      projectRole: m.role,
      workload,
      leaveConflicts,
      hasLeaveConflict: leaveConflicts.some((l) =>
        targetDue ? l.overlapsDueDate : l.isOnLeaveToday
      ),
    };
  });

  return { candidates };
};

/**
 * Adds an active employee to a project (or reactivates prior membership) inside a transaction.
 */
const addProjectMember = async ({
  actor,
  projectId,
  employeeId,
  role = 'member',
}) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: only Admin or project lead managers can add members',
      403,
      'FORBIDDEN'
    );
  }

  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee ID format', 400, 'INVALID_ID');
  }

  const normalizedRole = String(role || 'member').trim().toLowerCase();
  if (!PROJECT_MEMBER_ROLES.includes(normalizedRole)) {
    throw new AppError(
      `Project member role must be one of: ${PROJECT_MEMBER_ROLES.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }

  const memberMeta = await runInTransaction(async (session) => {
    const ctx = await getProjectAccessContext({ actor, projectId, session });
    if (!ctx.canManage) {
      throw new AppError(
        'Forbidden: only Admin or the project lead can manage members',
        403,
        'FORBIDDEN'
      );
    }

    if (ctx.project.status === PROJECT_STATUS.CANCELLED) {
      throw new AppError(
        'Cannot add members to a cancelled project',
        400,
        'PROJECT_CANCELLED'
      );
    }

    const employee = await Employee.findById(employeeId).session(session);
    if (!employee) {
      throw new AppError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND');
    }
    if (employee.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
      throw new AppError(
        'Cannot add inactive or terminated employee to project',
        400,
        'EMPLOYEE_NOT_ACTIVE'
      );
    }

    const existing = await ProjectMember.findOne({
      project: ctx.project._id,
      employee: employee._id,
    }).session(session);

    if (existing && existing.isActive) {
      throw new AppError(
        'Employee is already an active member of this project',
        409,
        'DUPLICATE_PROJECT_MEMBER'
      );
    }

    if (existing) {
      existing.isActive = true;
      existing.role = normalizedRole;
      existing.joinedAt = new Date();
      await existing.save({ session });
    } else {
      await ProjectMember.create(
        [
          {
            project: ctx.project._id,
            employee: employee._id,
            role: normalizedRole,
            joinedAt: new Date(),
            isActive: true,
          },
        ],
        { session }
      );
    }

    const actorEmployee = ctx.actorEmployee || ctx.project.owner;
    await ActivityLog.create(
      [
        {
          actor: actorEmployee._id || actorEmployee,
          project: ctx.project._id,
          action: 'MEMBER_ADDED',
          description: `${employee.firstName} ${employee.lastName} (${employee.employeeId}) added as ${normalizedRole}`,
        },
      ],
      { session }
    );

    return {
      projectId: ctx.project._id,
      projectName: ctx.project.name,
      projectCode: ctx.project.projectCode,
      memberEmployeeId: employee._id,
      memberRole: normalizedRole,
    };
  });

  await notificationService.notifyProjectMemberAdded({
    ...memberMeta,
    actorUserId: actor.id,
  });

  const members = await listProjectMembers({ actor, projectId });
  return members.find((m) => m.employee.id === employeeId.toString()) || null;
};

/**
 * Safely deactivates a project member while protecting project owners, sole leads, and open tasks.
 */
const removeProjectMember = async ({ actor, projectId, employeeId }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: only Admin or project lead managers can remove members',
      403,
      'FORBIDDEN'
    );
  }

  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee ID format', 400, 'INVALID_ID');
  }

  return runInTransaction(async (session) => {
    const ctx = await getProjectAccessContext({ actor, projectId, session });
    if (!ctx.canManage) {
      throw new AppError(
        'Forbidden: only Admin or the project lead can remove members',
        403,
        'FORBIDDEN'
      );
    }

    const ownerId =
      ctx.project.owner?._id?.toString() || ctx.project.owner?.toString();
    if (ownerId === employeeId.toString()) {
      throw new AppError(
        'Project owner cannot be removed from project membership',
        409,
        'CANNOT_REMOVE_PROJECT_LEAD'
      );
    }

    const membership = await ProjectMember.findOne({
      project: ctx.project._id,
      employee: employeeId,
      isActive: true,
    })
      .populate('employee', 'firstName lastName employeeId')
      .session(session);

    if (!membership) {
      throw new AppError(
        'Active project member not found',
        404,
        'PROJECT_MEMBER_NOT_FOUND'
      );
    }

    if (membership.role === 'lead') {
      const otherActiveLeads = await ProjectMember.countDocuments({
        project: ctx.project._id,
        role: 'lead',
        isActive: true,
        employee: { $ne: membership.employee._id },
      }).session(session);

      if (otherActiveLeads === 0) {
        throw new AppError(
          'Cannot remove the last active project lead',
          409,
          'CANNOT_REMOVE_PROJECT_LEAD'
        );
      }
    }

    const hasOpenTasks = await Task.exists({
      project: ctx.project._id,
      assignee: membership.employee._id,
      status: { $ne: TASK_STATUS.DONE },
    }).session(session);

    if (hasOpenTasks) {
      throw new AppError(
        'Cannot remove member with active assigned tasks. Reassign tasks first.',
        409,
        'MEMBER_HAS_ACTIVE_TASKS'
      );
    }

    membership.isActive = false;
    await membership.save({ session });

    const actorEmployee = ctx.actorEmployee || ctx.project.owner;
    const emp = membership.employee;
    await ActivityLog.create(
      [
        {
          actor: actorEmployee._id || actorEmployee,
          project: ctx.project._id,
          action: 'MEMBER_REMOVED',
          description: `${emp.firstName} ${emp.lastName} (${emp.employeeId}) removed from project`,
        },
      ],
      { session }
    );

    return {
      removedEmployeeId: emp._id.toString(),
      projectId: ctx.project._id.toString(),
    };
  });
};

/**
 * Retrieves chronological project activity history for authorized project readers.
 */
const listProjectActivity = async ({ actor, projectId, page = 1, limit = 20 }) => {
  const ctx = await getProjectAccessContext({ actor, projectId });
  if (!ctx.canRead) {
    throw new AppError(
      'Forbidden: you do not have permission to view project activity',
      403,
      'FORBIDDEN'
    );
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));

  const [logs, total] = await Promise.all([
    ActivityLog.find({ project: ctx.project._id })
      .populate('actor', 'employeeId firstName lastName designation')
      .populate('task', 'title status priority')
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    ActivityLog.countDocuments({ project: ctx.project._id }),
  ]);

  return {
    activities: logs.map((log) => ({
      id: log._id.toString(),
      action: log.action,
      description: log.description,
      project: log.project.toString(),
      task: log.task
        ? {
            id: log.task._id.toString(),
            title: log.task.title,
            status: log.task.status,
            priority: log.task.priority,
          }
        : null,
      actor: formatEmployeeMini(log.actor),
      createdAt: log.createdAt,
    })),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

module.exports = {
  PROJECT_STATUS_TRANSITIONS,
  getProjectAccessContext,
  resolveActorEmployee,
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  updateProjectStatus,
  deleteProject,
  listProjectMembers,
  getAssigneeInsights,
  addProjectMember,
  removeProjectMember,
  listProjectActivity,
};
