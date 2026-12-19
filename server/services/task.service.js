const mongoose = require('mongoose');
const Task = require('../models/Task.model');
const Project = require('../models/Project.model');
const ProjectMember = require('../models/ProjectMember.model');
const Comment = require('../models/Comment.model');
const ActivityLog = require('../models/ActivityLog.model');
const Employee = require('../models/Employee.model');
const AppError = require('../utils/AppError');
const { runInTransaction } = require('../utils/transaction.utils');
const { getCompanyTodayUtcStart } = require('../utils/timezone');
const notificationService = require('./notification.service');
const {
  getEmployeeWorkload,
  getApprovedLeaveConflicts,
} = require('./availability.service');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  PROJECT_STATUS,
  TASK_STATUS,
  TASK_PRIORITIES,
  EMPLOYEE_ALLOWED_TASK_STATUSES,
} = require('../config/constants');

const TASK_STATUS_LIST = Object.values(TASK_STATUS);
const ALLOWED_SORT_FIELDS = new Set([
  'createdAt',
  'dueDate',
  'priority',
  'status',
  'title',
  'updatedAt',
]);

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseOptionalDate = (input, fieldName) => {
  if (input === null || input === undefined || input === '') return null;
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'INVALID_DATE');
  }
  return parsed;
};

const formatEmployeeRef = (emp) => {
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
      workloadLimit: emp.workloadLimit,
    };
  }
  return { id: emp.toString() };
};

const formatTask = (doc, extras = {}) => {
  const obj =
    typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : doc;
  const proj = obj.project;

  const todayUtcStart = getCompanyTodayUtcStart();
  const isOverdue = Boolean(
    obj.dueDate &&
      obj.status !== TASK_STATUS.DONE &&
      new Date(obj.dueDate) < todayUtcStart
  );

  return {
    id: (obj._id || obj.id).toString(),
    title: obj.title,
    description: obj.description || '',
    project:
      proj && typeof proj === 'object' && proj._id
        ? {
            id: proj._id.toString(),
            name: proj.name,
            projectCode: proj.projectCode,
            status: proj.status,
            owner: proj.owner ? proj.owner.toString() : null,
          }
        : proj
        ? { id: proj.toString() }
        : null,
    assignee: formatEmployeeRef(obj.assignee),
    reporter: formatEmployeeRef(obj.reporter),
    priority: obj.priority,
    status: obj.status,
    dueDate: obj.dueDate || null,
    estimatedHours: Number(obj.estimatedHours) || 0,
    actualHours: Number(obj.actualHours) || 0,
    tags: Array.isArray(obj.tags) ? obj.tags : [],
    completedAt: obj.completedAt || null,
    isOverdue,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
    ...extras,
  };
};

const populateTaskQuery = (query) =>
  query
    .populate('project', 'name projectCode status owner')
    .populate(
      'assignee',
      'employeeId firstName lastName email designation workloadLimit'
    )
    .populate('reporter', 'employeeId firstName lastName email designation');

const resolveActorEmployee = async (actor, { session = null, required = true } = {}) => {
  if (!actor) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  let query = actor.employee
    ? Employee.findById(actor.employee)
    : Employee.findOne({ user: actor.id });
  if (session) query = query.session(session);
  const employee = await query;

  if (required && !employee) {
    throw new AppError(
      'A linked employee profile is required for task operations',
      403,
      'EMPLOYEE_PROFILE_REQUIRED'
    );
  }
  return employee;
};

const getProjectPermissionsForActor = async ({
  actor,
  projectId,
  session = null,
}) => {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new AppError('Invalid project ID format', 400, 'INVALID_ID');
  }

  let projQuery = Project.findById(projectId);
  if (session) projQuery = projQuery.session(session);
  const project = await projQuery;
  if (!project) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const actorEmployee = await resolveActorEmployee(actor, {
    session,
    required: actor?.role !== ROLES.ADMIN,
  });
  const actorEmpId = actorEmployee?._id?.toString() || null;

  let membership = null;
  if (actorEmpId) {
    let memQuery = ProjectMember.findOne({
      project: project._id,
      employee: actorEmpId,
      isActive: true,
    });
    if (session) memQuery = memQuery.session(session);
    membership = await memQuery;
  }

  const isOwner = Boolean(actorEmpId && project.owner.toString() === actorEmpId);
  const isActiveMember = Boolean(membership);
  const isAdmin = actor?.role === ROLES.ADMIN;
  const isHR = actor?.role === ROLES.HR;
  const isManager = actor?.role === ROLES.MANAGER;

  return {
    project,
    actorEmployee,
    actorEmpId,
    isOwner,
    isActiveMember,
    canRead: isAdmin || isHR || isOwner || isActiveMember,
    canComment: isAdmin || isOwner || isActiveMember,
    canManageTasks: isAdmin || (isManager && (isOwner || isActiveMember)),
  };
};

const recalculateProjectProgress = async (projectId, session = null) => {
  let totalQ = Task.countDocuments({ project: projectId });
  let doneQ = Task.countDocuments({ project: projectId, status: TASK_STATUS.DONE });
  if (session) {
    totalQ = totalQ.session(session);
    doneQ = doneQ.session(session);
  }
  const [total, done] = await Promise.all([totalQ, doneQ]);
  const progress = total === 0 ? 0 : Math.round((done / total) * 100);
  await Project.findByIdAndUpdate(projectId, { progress }, { session });
  return progress;
};

const buildLeaveConflictWarnings = (leaveConflicts, dueDate) => {
  if (!Array.isArray(leaveConflicts) || leaveConflicts.length === 0) {
    return [];
  }

  const matching = leaveConflicts.filter((leave) =>
    dueDate ? leave.overlapsDueDate : leave.isOnLeaveToday
  );

  if (matching.length === 0) {
    return [];
  }

  return matching.map((leave) => ({
    code: 'LEAVE_CONFLICT',
    message: `Assignee has approved ${leave.leaveType} leave (${new Date(
      leave.startDate
    )
      .toISOString()
      .slice(0, 10)} to ${new Date(leave.endDate)
      .toISOString()
      .slice(0, 10)}).`,
    leave,
  }));
};

const validateAssigneeForProject = async ({
  projectId,
  assigneeId,
  dueDate = null,
  targetStatus = TASK_STATUS.TODO,
  excludeTaskId = null,
  session,
}) => {
  if (!assigneeId) {
    return { employee: null, workload: null, warnings: [] };
  }

  if (!mongoose.Types.ObjectId.isValid(assigneeId)) {
    throw new AppError('Invalid assignee employee ID format', 400, 'INVALID_ID');
  }

  const employee = await Employee.findById(assigneeId).session(session);
  if (!employee) {
    throw new AppError('Assignee employee not found', 404, 'EMPLOYEE_NOT_FOUND');
  }

  if (employee.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    throw new AppError(
      'Cannot assign tasks to an inactive or terminated employee',
      400,
      'EMPLOYEE_NOT_ACTIVE'
    );
  }

  const membership = await ProjectMember.findOne({
    project: projectId,
    employee: employee._id,
    isActive: true,
  }).session(session);

  if (!membership) {
    throw new AppError(
      'Assignee must be an active member of this project',
      400,
      'ASSIGNEE_NOT_PROJECT_MEMBER'
    );
  }

  const workload = await getEmployeeWorkload(employee._id, {
    session,
    excludeTaskId,
  });

  if (
    targetStatus !== TASK_STATUS.DONE &&
    workload.totalActiveTasks >= workload.workloadLimit
  ) {
    throw new AppError(
      `${employee.firstName} ${employee.lastName} has reached their active task workload limit (${workload.totalActiveTasks}/${workload.workloadLimit})`,
      409,
      'WORKLOAD_LIMIT_EXCEEDED'
    );
  }

  const leaveConflicts = await getApprovedLeaveConflicts(employee._id, {
    dueDate,
    session,
  });
  const warnings = buildLeaveConflictWarnings(leaveConflicts, dueDate);

  return { employee, workload, warnings };
};

/**
 * Lists tasks with role scoping, search, filtering, and pagination.
 */
const listTasks = async ({
  actor,
  project = '',
  assignee = '',
  priority = '',
  status = '',
  overdue = '',
  dueBefore = '',
  dueAfter = '',
  search = '',
  scope = 'all',
  page = 1,
  limit = 10,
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

  if (project) {
    const perms = await getProjectPermissionsForActor({
      actor,
      projectId: project,
    });
    if (!perms.canRead) {
      throw new AppError(
        'Forbidden: you do not have access to tasks in this project',
        403,
        'FORBIDDEN'
      );
    }
    filter.project = perms.project._id;
  } else if (!isPrivileged) {
    if (!actorEmployee) {
      return {
        tasks: [],
        meta: { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
      };
    }

    const [ownedProjects, memberships] = await Promise.all([
      Project.find({ owner: actorEmployee._id }).select('_id').lean(),
      ProjectMember.find({ employee: actorEmployee._id, isActive: true })
        .select('project')
        .lean(),
    ]);
    const accessibleProjectIds = Array.from(
      new Set([
        ...ownedProjects.map((p) => p._id.toString()),
        ...memberships.map((m) => m.project.toString()),
      ])
    ).map((id) => new mongoose.Types.ObjectId(id));

    filter.project = { $in: accessibleProjectIds };
  }

  if (scope === 'my') {
    if (!actorEmployee) {
      return {
        tasks: [],
        meta: { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
      };
    }
    filter.assignee = actorEmployee._id;
  } else if (assignee) {
    if (!mongoose.Types.ObjectId.isValid(assignee)) {
      throw new AppError('Invalid assignee filter ID', 400, 'INVALID_ID');
    }
    filter.assignee = new mongoose.Types.ObjectId(assignee);
  }

  if (status && TASK_STATUS_LIST.includes(String(status).trim().toLowerCase())) {
    filter.status = String(status).trim().toLowerCase();
  }

  if (
    priority &&
    TASK_PRIORITIES.includes(String(priority).trim().toLowerCase())
  ) {
    filter.priority = String(priority).trim().toLowerCase();
  }

  const todayUtc = getCompanyTodayUtcStart();

  if (overdue === 'true' || overdue === true) {
    filter.dueDate = { $lt: todayUtc };
    if (!filter.status) {
      filter.status = { $ne: TASK_STATUS.DONE };
    }
  } else if (dueBefore || dueAfter) {
    const start = parseOptionalDate(dueAfter, 'dueAfter');
    const end = parseOptionalDate(dueBefore, 'dueBefore');
    if (start && end && end < start) {
      throw new AppError(
        'dueAfter must be on or before dueBefore',
        400,
        'INVALID_DATE_RANGE'
      );
    }
    filter.dueDate = {};
    if (start) filter.dueDate.$gte = start;
    if (end) filter.dueDate.$lte = end;
  }

  if (search && typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ title: regex }, { description: regex }, { tags: regex }];
  }

  const [tasks, total] = await Promise.all([
    populateTaskQuery(
      Task.find(filter)
        .sort({ [safeSortField]: safeSortDir, _id: 1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
    ),
    Task.countDocuments(filter),
  ]);

  return {
    tasks: tasks.map((t) => formatTask(t)),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Retrieves a single task with assignee workload & leave conflict warnings.
 */
const getTaskById = async ({ actor, taskId }) => {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  const task = await populateTaskQuery(Task.findById(taskId).lean());
  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }
  if (!task.project || !task.project._id) {
    throw new AppError('Associated project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const perms = await getProjectPermissionsForActor({
    actor,
    projectId: task.project._id,
  });
  if (!perms.canRead) {
    throw new AppError(
      'Forbidden: you do not have access to this task',
      403,
      'FORBIDDEN'
    );
  }

  let workload = null;
  let warnings = [];
  if (task.assignee?._id) {
    const [wl, leaves] = await Promise.all([
      getEmployeeWorkload(task.assignee._id),
      getApprovedLeaveConflicts(task.assignee._id, { dueDate: task.dueDate }),
    ]);
    workload = wl;
    warnings = buildLeaveConflictWarnings(leaves, task.dueDate);
  }

  return {
    task: formatTask(task, {
      canEdit: perms.canManageTasks,
      canComment: perms.canComment,
    }),
    workload,
    warnings,
  };
};

/**
 * Creates a task, validates active project membership & workloadLimit, recalculates progress, and returns leave warnings.
 */
const createTask = async ({ actor, payload }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: only Admin or authorized project Managers can create tasks',
      403,
      'FORBIDDEN'
    );
  }

  const dueDate = parseOptionalDate(payload.dueDate, 'dueDate');
  const requestedStatus = payload.status || TASK_STATUS.TODO;
  const requestedPriority = payload.priority || 'medium';

  const result = await runInTransaction(async (session) => {
    const perms = await getProjectPermissionsForActor({
      actor,
      projectId: payload.project,
      session,
    });

    if (!perms.canManageTasks) {
      throw new AppError(
        'Forbidden: managers can only create tasks inside projects they belong to or own',
        403,
        'FORBIDDEN'
      );
    }

    if (perms.project.status === PROJECT_STATUS.CANCELLED) {
      throw new AppError(
        'Cannot create tasks inside a cancelled project',
        400,
        'PROJECT_CANCELLED'
      );
    }

    const reporterEmployee = perms.actorEmployee || perms.project.owner;
    const assigneeCheck = await validateAssigneeForProject({
      projectId: perms.project._id,
      assigneeId: payload.assignee || null,
      dueDate,
      targetStatus: requestedStatus,
      session,
    });

    const [created] = await Task.create(
      [
        {
          title: payload.title,
          description: payload.description || '',
          project: perms.project._id,
          assignee: assigneeCheck.employee ? assigneeCheck.employee._id : null,
          reporter: reporterEmployee._id || reporterEmployee,
          priority: requestedPriority,
          status: requestedStatus,
          dueDate,
          estimatedHours: Number(payload.estimatedHours) || 0,
          actualHours: Number(payload.actualHours) || 0,
          tags: Array.isArray(payload.tags) ? payload.tags : [],
          completedAt: requestedStatus === TASK_STATUS.DONE ? new Date() : null,
        },
      ],
      { session }
    );

    const projectProgress = await recalculateProjectProgress(
      perms.project._id,
      session
    );

    const logsToInsert = [
      {
        actor: reporterEmployee._id || reporterEmployee,
        project: perms.project._id,
        task: created._id,
        action: 'TASK_CREATED',
        description: `Task "${created.title}" created (${created.priority})`,
      },
    ];

    if (assigneeCheck.employee) {
      logsToInsert.push({
        actor: reporterEmployee._id || reporterEmployee,
        project: perms.project._id,
        task: created._id,
        action: 'TASK_ASSIGNED',
        description: `Assigned "${created.title}" to ${assigneeCheck.employee.firstName} ${assigneeCheck.employee.lastName} (${assigneeCheck.employee.employeeId})`,
      });
    }

    await ActivityLog.create(logsToInsert, { session, ordered: true });

    return {
      taskId: created._id,
      taskTitle: created.title,
      projectCode: perms.project.projectCode,
      assigneeEmployeeId: assigneeCheck.employee
        ? assigneeCheck.employee._id.toString()
        : null,
      warnings: assigneeCheck.warnings,
      workload: assigneeCheck.employee
        ? {
            ...assigneeCheck.workload,
            totalActiveTasks:
              assigneeCheck.workload.totalActiveTasks +
              (requestedStatus === TASK_STATUS.DONE ? 0 : 1),
          }
        : null,
      projectProgress,
    };
  });

  if (result.assigneeEmployeeId) {
    await notificationService.notifyTaskAssigned({
      taskId: result.taskId,
      taskTitle: result.taskTitle,
      projectCode: result.projectCode,
      assigneeEmployeeId: result.assigneeEmployeeId,
      actorUserId: actor.id,
    });
  }

  const populated = await populateTaskQuery(Task.findById(result.taskId));
  return {
    task: formatTask(populated),
    workload: result.workload,
    warnings: result.warnings,
    projectProgress: result.projectProgress,
  };
};

/**
 * Updates task details, assignee, priority, hours, and recalculates project progress inside a transaction.
 */
const updateTask = async ({ actor, taskId, payload }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: only Admin or authorized project Managers can edit task details',
      403,
      'FORBIDDEN'
    );
  }

  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  const result = await runInTransaction(async (session) => {
    const task = await Task.findById(taskId).session(session);
    if (!task) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    const perms = await getProjectPermissionsForActor({
      actor,
      projectId: task.project,
      session,
    });
    if (!perms.canManageTasks) {
      throw new AppError(
        'Forbidden: you do not have permission to edit tasks in this project',
        403,
        'FORBIDDEN'
      );
    }
    if (perms.project.status === PROJECT_STATUS.CANCELLED) {
      throw new AppError(
        'Cannot update tasks inside a cancelled project',
        400,
        'PROJECT_CANCELLED'
      );
    }

    const actorEmp = perms.actorEmployee || perms.project.owner;
    const prevPriority = task.priority;
    const prevStatus = task.status;
    const prevAssignee = task.assignee ? task.assignee.toString() : null;

    if (payload.title !== undefined) task.title = payload.title;
    if (payload.description !== undefined) task.description = payload.description;
    if (payload.priority !== undefined) task.priority = payload.priority;
    if (payload.dueDate !== undefined) {
      task.dueDate = parseOptionalDate(payload.dueDate, 'dueDate');
    }
    if (payload.estimatedHours !== undefined) {
      task.estimatedHours = Number(payload.estimatedHours) || 0;
    }
    if (payload.actualHours !== undefined) {
      task.actualHours = Number(payload.actualHours) || 0;
    }
    if (payload.tags !== undefined) {
      task.tags = Array.isArray(payload.tags) ? payload.tags : [];
    }
    if (payload.status !== undefined) {
      task.status = payload.status;
      task.completedAt =
        payload.status === TASK_STATUS.DONE ? task.completedAt || new Date() : null;
    }

    let warnings = [];
    let workload = null;

    if (payload.assignee !== undefined) {
      const nextAssignee = payload.assignee ? payload.assignee.toString() : null;
      if (nextAssignee !== prevAssignee || task.dueDate !== undefined) {
        const assigneeCheck = await validateAssigneeForProject({
          projectId: perms.project._id,
          assigneeId: nextAssignee,
          dueDate: task.dueDate,
          targetStatus: task.status,
          excludeTaskId: task._id,
          session,
        });
        task.assignee = assigneeCheck.employee
          ? assigneeCheck.employee._id
          : null;
        warnings = assigneeCheck.warnings;
        workload = assigneeCheck.workload;
      }
    } else if (task.assignee) {
      if (
        prevStatus === TASK_STATUS.DONE &&
        task.status !== TASK_STATUS.DONE
      ) {
        const wlCheck = await getEmployeeWorkload(task.assignee, {
          session,
          excludeTaskId: task._id,
        });
        if (wlCheck.totalActiveTasks >= wlCheck.workloadLimit) {
          throw new AppError(
            `Cannot reopen task because assignee is at workload limit (${wlCheck.totalActiveTasks}/${wlCheck.workloadLimit})`,
            409,
            'WORKLOAD_LIMIT_EXCEEDED'
          );
        }
      }
      const leaves = await getApprovedLeaveConflicts(task.assignee, {
        dueDate: task.dueDate,
        session,
      });
      warnings = buildLeaveConflictWarnings(leaves, task.dueDate);
      workload = await getEmployeeWorkload(task.assignee, { session });
    }

    await task.save({ session });
    const projectProgress = await recalculateProjectProgress(
      perms.project._id,
      session
    );

    const logs = [];
    const nextAssigneeStr = task.assignee ? task.assignee.toString() : null;
    if (nextAssigneeStr !== prevAssignee) {
      logs.push({
        actor: actorEmp._id || actorEmp,
        project: perms.project._id,
        task: task._id,
        action: 'TASK_ASSIGNED',
        description: nextAssigneeStr
          ? `Task "${task.title}" reassigned`
          : `Task "${task.title}" unassigned`,
      });
    }
    if (task.priority !== prevPriority) {
      logs.push({
        actor: actorEmp._id || actorEmp,
        project: perms.project._id,
        task: task._id,
        action: 'TASK_PRIORITY_CHANGED',
        description: `Priority changed from ${prevPriority} to ${task.priority}`,
      });
    }
    if (task.status !== prevStatus) {
      logs.push({
        actor: actorEmp._id || actorEmp,
        project: perms.project._id,
        task: task._id,
        action: 'TASK_STATUS_CHANGED',
        description: `Status moved from ${prevStatus} to ${task.status}`,
      });
    }
    if (logs.length === 0) {
      logs.push({
        actor: actorEmp._id || actorEmp,
        project: perms.project._id,
        task: task._id,
        action: 'TASK_UPDATED',
        description: `Task "${task.title}" details updated`,
      });
    }
    await ActivityLog.create(logs, { session, ordered: true });

    return {
      taskId: task._id,
      taskTitle: task.title,
      projectCode: perms.project.projectCode,
      projectOwnerEmployeeId: perms.project.owner
        ? perms.project.owner.toString()
        : null,
      prevAssignee,
      nextAssigneeStr,
      prevStatus,
      nextStatus: task.status,
      warnings,
      workload,
      projectProgress,
    };
  });

  if (result.nextAssigneeStr && result.nextAssigneeStr !== result.prevAssignee) {
    await notificationService.notifyTaskAssigned({
      taskId: result.taskId,
      taskTitle: result.taskTitle,
      projectCode: result.projectCode,
      assigneeEmployeeId: result.nextAssigneeStr,
      actorUserId: actor.id,
    });
  }

  if (result.prevStatus !== result.nextStatus) {
    await notificationService.notifyTaskStatusChanged({
      taskId: result.taskId,
      taskTitle: result.taskTitle,
      projectCode: result.projectCode,
      prevStatus: result.prevStatus,
      nextStatus: result.nextStatus,
      projectOwnerEmployeeId: result.projectOwnerEmployeeId,
      assigneeEmployeeId: result.nextAssigneeStr,
      actorUserId: actor.id,
    });
  }

  const populated = await populateTaskQuery(Task.findById(result.taskId));
  return {
    task: formatTask(populated),
    warnings: result.warnings,
    workload: result.workload,
    projectProgress: result.projectProgress,
  };
};

/**
 * Transitions task status while enforcing Employee (todo/in_progress/in_review only on assigned tasks)
 * vs Manager/Admin (including done) permissions and updating completedAt + Project.progress.
 */
const updateTaskStatus = async ({
  actor,
  taskId,
  status,
  actualHours,
}) => {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  const nextStatus = String(status || '').trim().toLowerCase();
  if (!TASK_STATUS_LIST.includes(nextStatus)) {
    throw new AppError(
      `Task status must be one of: ${TASK_STATUS_LIST.join(', ')}`,
      400,
      'VALIDATION_ERROR'
    );
  }

  const result = await runInTransaction(async (session) => {
    const task = await Task.findById(taskId).session(session);
    if (!task) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    const perms = await getProjectPermissionsForActor({
      actor,
      projectId: task.project,
      session,
    });

    if (actor?.role === ROLES.HR) {
      throw new AppError(
        'Forbidden: HR users do not have permission to mutate task statuses',
        403,
        'FORBIDDEN'
      );
    }

    if (perms.project.status === PROJECT_STATUS.CANCELLED) {
      throw new AppError(
        'Cannot update task status inside a cancelled project',
        400,
        'PROJECT_CANCELLED'
      );
    }

    if (actor?.role === ROLES.EMPLOYEE) {
      const isAssignee = Boolean(
        perms.actorEmpId &&
          task.assignee &&
          task.assignee.toString() === perms.actorEmpId
      );

      if (!perms.isActiveMember || !isAssignee) {
        throw new AppError(
          'Forbidden: employees can only update statuses on tasks assigned to them within their project',
          403,
          'FORBIDDEN'
        );
      }

      if (task.status === TASK_STATUS.DONE) {
        throw new AppError(
          'Forbidden: completed tasks can only be reopened by a Manager or Admin',
          403,
          'TASK_COMPLETION_FORBIDDEN'
        );
      }

      if (!EMPLOYEE_ALLOWED_TASK_STATUSES.includes(nextStatus)) {
        throw new AppError(
          'Forbidden: only authorized Managers or Admins can mark tasks as Done',
          403,
          'TASK_COMPLETION_FORBIDDEN'
        );
      }
    } else if (!perms.canManageTasks) {
      throw new AppError(
        'Forbidden: you do not have permission to change task status in this project',
        403,
        'FORBIDDEN'
      );
    }

    const prevStatus = task.status;
    if (
      nextStatus !== TASK_STATUS.DONE &&
      prevStatus === TASK_STATUS.DONE &&
      task.assignee
    ) {
      // Reopening a done task increases active workload; enforce limit safely
      const wl = await getEmployeeWorkload(task.assignee, {
        session,
        excludeTaskId: task._id,
      });
      if (wl.totalActiveTasks >= wl.workloadLimit) {
        throw new AppError(
          `Cannot reopen task because assignee is at workload limit (${wl.totalActiveTasks}/${wl.workloadLimit})`,
          409,
          'WORKLOAD_LIMIT_EXCEEDED'
        );
      }
    }

    task.status = nextStatus;
    task.completedAt =
      nextStatus === TASK_STATUS.DONE ? task.completedAt || new Date() : null;
    if (actualHours !== undefined) {
      task.actualHours = Number(actualHours) || 0;
    }

    await task.save({ session });
    const projectProgress = await recalculateProjectProgress(
      perms.project._id,
      session
    );

    const actorEmp = perms.actorEmployee || perms.project.owner;
    if (prevStatus !== nextStatus) {
      await ActivityLog.create(
        [
          {
            actor: actorEmp._id || actorEmp,
            project: perms.project._id,
            task: task._id,
            action: 'TASK_STATUS_CHANGED',
            description: `Moved "${task.title}" from ${prevStatus} to ${nextStatus}`,
          },
        ],
        { session }
      );
    }

    return {
      taskId: task._id,
      taskTitle: task.title,
      projectCode: perms.project.projectCode,
      projectOwnerEmployeeId: perms.project.owner
        ? perms.project.owner.toString()
        : null,
      assigneeEmployeeId: task.assignee ? task.assignee.toString() : null,
      prevStatus,
      nextStatus,
      projectProgress,
    };
  });

  if (result.prevStatus !== result.nextStatus) {
    await notificationService.notifyTaskStatusChanged({
      taskId: result.taskId,
      taskTitle: result.taskTitle,
      projectCode: result.projectCode,
      prevStatus: result.prevStatus,
      nextStatus: result.nextStatus,
      projectOwnerEmployeeId: result.projectOwnerEmployeeId,
      assigneeEmployeeId: result.assigneeEmployeeId,
      actorUserId: actor.id,
    });
  }

  const populated = await populateTaskQuery(Task.findById(result.taskId));
  return {
    task: formatTask(populated),
    projectProgress: result.projectProgress,
  };
};

/**
 * Deletes a task and its comments inside a transaction and refreshes project progress.
 */
const deleteTask = async ({ actor, taskId }) => {
  if (![ROLES.ADMIN, ROLES.MANAGER].includes(actor?.role)) {
    throw new AppError(
      'Forbidden: only Admin or authorized project Managers can delete tasks',
      403,
      'FORBIDDEN'
    );
  }

  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  return runInTransaction(async (session) => {
    const task = await Task.findById(taskId).session(session);
    if (!task) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    const perms = await getProjectPermissionsForActor({
      actor,
      projectId: task.project,
      session,
    });
    if (!perms.canManageTasks) {
      throw new AppError(
        'Forbidden: you do not have permission to delete tasks in this project',
        403,
        'FORBIDDEN'
      );
    }

    await Comment.deleteMany({ task: task._id }).session(session);
    await Task.findByIdAndDelete(task._id).session(session);
    const projectProgress = await recalculateProjectProgress(
      perms.project._id,
      session
    );

    const actorEmp = perms.actorEmployee || perms.project.owner;
    await ActivityLog.create(
      [
        {
          actor: actorEmp._id || actorEmp,
          project: perms.project._id,
          task: null,
          action: 'TASK_DELETED',
          description: `Task "${task.title}" deleted`,
        },
      ],
      { session }
    );

    return {
      deletedTaskId: task._id.toString(),
      projectId: perms.project._id.toString(),
      projectProgress,
    };
  });
};

/**
 * Lists comments for a task after verifying project read access.
 */
const getTaskComments = async ({ actor, taskId }) => {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  const task = await Task.findById(taskId).select('project title');
  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  const perms = await getProjectPermissionsForActor({
    actor,
    projectId: task.project,
  });
  if (!perms.canRead) {
    throw new AppError(
      'Forbidden: you do not have permission to view comments on this task',
      403,
      'FORBIDDEN'
    );
  }

  const comments = await Comment.find({ task: task._id })
    .populate('author', 'employeeId firstName lastName email designation')
    .sort({ createdAt: 1 })
    .lean();

  return comments.map((c) => ({
    id: c._id.toString(),
    task: c.task.toString(),
    content: c.content,
    author: formatEmployeeRef(c.author),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
};

/**
 * Adds a validated comment on a task for authorized project members / Admin, logging ActivityLog atomically.
 */
const addTaskComment = async ({ actor, taskId, content }) => {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanContent) {
    throw new AppError(
      'Comment content cannot be empty',
      400,
      'VALIDATION_ERROR'
    );
  }

  const createdId = await runInTransaction(async (session) => {
    const task = await Task.findById(taskId).session(session);
    if (!task) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    const perms = await getProjectPermissionsForActor({
      actor,
      projectId: task.project,
      session,
    });
    if (!perms.canComment) {
      throw new AppError(
        'Forbidden: only active project members or Admin can comment on this task',
        403,
        'FORBIDDEN'
      );
    }

    const authorEmployee = perms.actorEmployee || perms.project.owner;
    const [comment] = await Comment.create(
      [
        {
          task: task._id,
          author: authorEmployee._id || authorEmployee,
          content: cleanContent,
        },
      ],
      { session }
    );

    await ActivityLog.create(
      [
        {
          actor: authorEmployee._id || authorEmployee,
          project: perms.project._id,
          task: task._id,
          action: 'COMMENT_ADDED',
          description: `Commented on "${task.title}"`,
        },
      ],
      { session }
    );

    return comment._id;
  });

  const populated = await Comment.findById(createdId).populate(
    'author',
    'employeeId firstName lastName email designation'
  );

  return {
    id: populated._id.toString(),
    task: populated.task.toString(),
    content: populated.content,
    author: formatEmployeeRef(populated.author),
    createdAt: populated.createdAt,
    updatedAt: populated.updatedAt,
  };
};

/**
 * Lists chronological ActivityLog entries scoped to a single task.
 */
const getTaskActivity = async ({ actor, taskId }) => {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new AppError('Invalid task ID format', 400, 'INVALID_ID');
  }

  const task = await Task.findById(taskId).select('project');
  if (!task) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  const perms = await getProjectPermissionsForActor({
    actor,
    projectId: task.project,
  });
  if (!perms.canRead) {
    throw new AppError(
      'Forbidden: you do not have access to this task activity',
      403,
      'FORBIDDEN'
    );
  }

  const logs = await ActivityLog.find({ task: task._id })
    .populate('actor', 'employeeId firstName lastName designation')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return logs.map((log) => ({
    id: log._id.toString(),
    action: log.action,
    description: log.description,
    actor: formatEmployeeRef(log.actor),
    createdAt: log.createdAt,
  }));
};

module.exports = {
  listTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getTaskComments,
  addTaskComment,
  getTaskActivity,
};
