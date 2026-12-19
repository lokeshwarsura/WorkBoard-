const mongoose = require('mongoose');
const LeaveRequest = require('../models/LeaveRequest.model');
const Employee = require('../models/Employee.model');
const User = require('../models/User.model');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { runInTransaction } = require('../utils/transaction.utils');
const notificationService = require('./notification.service');
const { getCompanyWorkDate } = require('../utils/timezone');
const {
  ROLES,
  EMPLOYMENT_STATUS,
  LEAVE_TYPES,
  LEAVE_STATUS,
  DEFAULT_LEAVE_QUOTAS,
} = require('../config/constants');

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ALLOWED_SORT_FIELDS = new Set([
  'createdAt',
  'startDate',
  'endDate',
  'totalDays',
  'status',
]);

const normalizeUtcDate = (input, fieldName = 'date') => {
  if (!input) {
    throw new AppError(`${fieldName} is required`, 400, 'INVALID_DATE');
  }

  const raw = typeof input === 'string' ? input.trim() : input;
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [year, month, day] = raw.split('-').map(Number);
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    if (
      utcDate.getUTCFullYear() !== year ||
      utcDate.getUTCMonth() !== month - 1 ||
      utcDate.getUTCDate() !== day
    ) {
      throw new AppError(`Invalid ${fieldName}`, 400, 'INVALID_DATE');
    }
    return utcDate;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'INVALID_DATE');
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
};

const computeInclusiveDays = (startDate, endDate) =>
  Math.floor((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1;

const computeOverlappingDaysInYear = (startDate, endDate, year) => {
  const yearStart = Date.UTC(year, 0, 1);
  const yearEnd = Date.UTC(year, 11, 31);
  const rangeStart = Math.max(startDate.getTime(), yearStart);
  const rangeEnd = Math.min(endDate.getTime(), yearEnd);
  if (rangeEnd < rangeStart) return 0;
  return Math.floor((rangeEnd - rangeStart) / MS_PER_DAY) + 1;
};

const enumerateTouchedYears = (startDate, endDate) => {
  const years = [];
  for (
    let y = startDate.getUTCFullYear();
    y <= endDate.getUTCFullYear();
    y += 1
  ) {
    years.push(y);
  }
  return years;
};

const toIdString = (val) => {
  if (!val) return null;
  if (typeof val === 'object' && val._id) return val._id.toString();
  if (typeof val === 'object' && val.id) return String(val.id);
  return String(val);
};

const getExpectedApproverLabel = (applicantRole) => {
  if (applicantRole === ROLES.ADMIN) return 'Admin';
  if (applicantRole === ROLES.HR) return 'Admin';
  if (applicantRole === ROLES.MANAGER) return 'HR, Admin';
  return 'Reporting Manager, HR, Admin';
};

/**
 * Evaluates the WorkBoard leave approval hierarchy:
 * - Employee leave -> assigned Reporting Manager, HR, or Admin
 * - Manager leave -> HR or Admin
 * - HR leave -> Admin
 * - Admin leave -> Admin (explicit self-approval exception)
 * No non-Admin role may review its own leave request.
 */
const evaluateLeaveReviewAuthority = ({
  actor,
  actorEmployeeId,
  leaveDoc,
}) => {
  const applicantEmp = leaveDoc?.employee || {};
  const applicantEmpId = toIdString(applicantEmp._id || applicantEmp);
  const applicantUserId = toIdString(applicantEmp.user?._id || applicantEmp.user);
  const applicantRole = applicantEmp.user?.role || ROLES.EMPLOYEE;
  const assignedManagerId = toIdString(applicantEmp.reportingManager);
  const expectedApprover = getExpectedApproverLabel(applicantRole);

  if (!leaveDoc?.employee || applicantEmp.isDeleted === true) {
    return {
      canReview: false,
      applicantRole,
      expectedApprover,
      errorCode: 'EMPLOYEE_DELETED',
      errorMessage:
        'Cannot review a leave request belonging to a deleted employee profile',
    };
  }

  const actorEmpIdStr = toIdString(actorEmployeeId);
  const actorUserIdStr = toIdString(actor?.id);

  const isSelfReview =
    (actorEmpIdStr && applicantEmpId && actorEmpIdStr === applicantEmpId) ||
    (actorUserIdStr && applicantUserId && actorUserIdStr === applicantUserId);

  if (applicantRole === ROLES.ADMIN) {
    if (actor?.role === ROLES.ADMIN) {
      return { canReview: true, applicantRole, expectedApprover };
    }
    return {
      canReview: false,
      applicantRole,
      expectedApprover,
      errorCode: 'FORBIDDEN',
      errorMessage:
        'Forbidden: administrator leave requests can only be approved or rejected by an Administrator',
    };
  }

  if (isSelfReview) {
    return {
      canReview: false,
      applicantRole,
      expectedApprover,
      errorCode: 'SELF_LEAVE_REVIEW_FORBIDDEN',
      errorMessage: 'Forbidden: you cannot approve or reject your own leave request',
    };
  }

  if (applicantRole === ROLES.HR) {
    if (actor?.role === ROLES.ADMIN) {
      return { canReview: true, applicantRole, expectedApprover };
    }
    return {
      canReview: false,
      applicantRole,
      expectedApprover,
      errorCode: 'FORBIDDEN',
      errorMessage:
        'Forbidden: HR leave requests can only be approved or rejected by an Administrator',
    };
  }

  if (applicantRole === ROLES.MANAGER) {
    if ([ROLES.HR, ROLES.ADMIN].includes(actor?.role)) {
      return { canReview: true, applicantRole, expectedApprover };
    }
    return {
      canReview: false,
      applicantRole,
      expectedApprover,
      errorCode: 'FORBIDDEN',
      errorMessage:
        'Forbidden: Manager leave requests can only be approved or rejected by HR or an Administrator',
    };
  }

  // Employee leave -> assigned Reporting Manager, HR, or Admin
  if ([ROLES.HR, ROLES.ADMIN].includes(actor?.role)) {
    return { canReview: true, applicantRole, expectedApprover };
  }

  if (
    actor?.role === ROLES.MANAGER &&
    actorEmpIdStr &&
    assignedManagerId &&
    actorEmpIdStr === assignedManagerId
  ) {
    return { canReview: true, applicantRole, expectedApprover };
  }

  return {
    canReview: false,
    applicantRole,
    expectedApprover,
    errorCode: 'FORBIDDEN',
    errorMessage:
      'Forbidden: employee leave requests can only be reviewed by their assigned reporting manager, HR, or an Administrator',
  };
};

const formatEmployeeSummary = (emp) => {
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
      role: emp.user?.role || ROLES.EMPLOYEE,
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
      reportingManager: emp.reportingManager
        ? emp.reportingManager.toString()
        : null,
    };
  }
  return { id: emp.toString() };
};

const formatLeaveRecord = (doc, reviewCtx = null) => {
  if (!doc) return null;
  const obj =
    typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : doc;

  const formattedEmployee = formatEmployeeSummary(obj.employee);
  const applicantRole = formattedEmployee?.role || ROLES.EMPLOYEE;
  const requiredApprover = getExpectedApproverLabel(applicantRole);
  const canReview =
    reviewCtx && !reviewCtx.oversightOnly && obj.status === LEAVE_STATUS.PENDING
      ? evaluateLeaveReviewAuthority({
          actor: reviewCtx.actor,
          actorEmployeeId: reviewCtx.actorEmployeeId,
          leaveDoc: obj,
        }).canReview
      : false;

  return {
    id: (obj._id || obj.id).toString(),
    employee: formattedEmployee,
    leaveType: obj.leaveType,
    startDate: obj.startDate,
    endDate: obj.endDate,
    totalDays: Number(obj.totalDays) || 1,
    reason: obj.reason,
    status: obj.status,
    canReview,
    requiredApprover,
    reviewedBy: obj.reviewedBy
      ? typeof obj.reviewedBy === 'object' && obj.reviewedBy._id
        ? {
            id: obj.reviewedBy._id.toString(),
            employeeId: obj.reviewedBy.employeeId,
            firstName: obj.reviewedBy.firstName,
            lastName: obj.reviewedBy.lastName,
            fullName: `${obj.reviewedBy.firstName || ''} ${
              obj.reviewedBy.lastName || ''
            }`.trim(),
            designation: obj.reviewedBy.designation,
          }
        : { id: obj.reviewedBy.toString() }
      : null,
    reviewedByRole: obj.reviewedByRole || null,
    reviewedAt: obj.reviewedAt || null,
    reviewComment: obj.reviewComment || '',
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const populateLeaveQuery = (query) =>
  query
    .populate({
      path: 'employee',
      select:
        'employeeId firstName lastName email designation department reportingManager employmentStatus isDeleted user',
      populate: [
        {
          path: 'department',
          select: 'name code',
        },
        {
          path: 'user',
          select: 'role',
        },
      ],
    })
    .populate(
      'reviewedBy',
      'employeeId firstName lastName designation'
    );

const resolveActorEmployee = async (
  actor,
  { session = null, requireActive = true } = {}
) => {
  if (!actor) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  let empQuery = actor.employee
    ? Employee.findById(actor.employee)
    : Employee.findOne({ user: actor.id });
  if (session) empQuery = empQuery.session(session);
  const employee = await empQuery;

  if (!employee) {
    throw new AppError(
      'A linked employee profile is required for leave operations',
      403,
      'EMPLOYEE_PROFILE_REQUIRED'
    );
  }

  if (requireActive && employee.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    throw new AppError(
      'Only active employees can submit leave requests',
      403,
      'EMPLOYEE_NOT_ACTIVE'
    );
  }

  return employee;
};

const resolveOptionalActorEmployeeId = async (actor, session = null) => {
  if (!actor) return null;
  if (actor.employee && mongoose.Types.ObjectId.isValid(String(actor.employee))) {
    return new mongoose.Types.ObjectId(String(actor.employee));
  }
  let query = Employee.findOne({ user: actor.id }).select('_id').lean();
  if (session) query = query.session(session);
  const employee = await query;
  return employee ? employee._id : null;
};

const getCurrentCompanyYear = () => {
  const workDate = getCompanyWorkDate(new Date(), env.COMPANY_TIMEZONE);
  return Number(workDate.slice(0, 4));
};

/**
 * Computes annual quota balances (allocated, used, pending, remaining) for a calendar year.
 */
const computeEmployeeLeaveBalances = async (
  employeeId,
  year = getCurrentCompanyYear(),
  session = null
) => {
  const numericYear = Number(year) || getCurrentCompanyYear();
  const yearStart = new Date(Date.UTC(numericYear, 0, 1));
  const yearEnd = new Date(Date.UTC(numericYear, 11, 31));

  let query = LeaveRequest.find({
    employee: employeeId,
    status: { $in: [LEAVE_STATUS.APPROVED, LEAVE_STATUS.PENDING] },
    startDate: { $lte: yearEnd },
    endDate: { $gte: yearStart },
  })
    .select('leaveType status startDate endDate')
    .lean();

  if (session) query = query.session(session);
  const leaves = await query;

  const usageMap = {};
  for (const type of LEAVE_TYPES) {
    usageMap[type] = { used: 0, pending: 0 };
  }

  for (const leave of leaves) {
    const daysInYear = computeOverlappingDaysInYear(
      new Date(leave.startDate),
      new Date(leave.endDate),
      numericYear
    );
    if (daysInYear <= 0 || !usageMap[leave.leaveType]) continue;

    if (leave.status === LEAVE_STATUS.APPROVED) {
      usageMap[leave.leaveType].used += daysInYear;
    } else if (leave.status === LEAVE_STATUS.PENDING) {
      usageMap[leave.leaveType].pending += daysInYear;
    }
  }

  return LEAVE_TYPES.map((leaveType) => {
    const allocated = Object.prototype.hasOwnProperty.call(
      DEFAULT_LEAVE_QUOTAS,
      leaveType
    )
      ? DEFAULT_LEAVE_QUOTAS[leaveType]
      : null;
    const { used, pending } = usageMap[leaveType];
    const isCapped = allocated !== null;

    return {
      leaveType,
      year: numericYear,
      allocated,
      used,
      pending,
      remaining: isCapped ? Math.max(0, allocated - used) : null,
      availableAfterPending: isCapped
        ? Math.max(0, allocated - used - pending)
        : null,
      isCapped,
    };
  });
};

const assertQuotaAvailableForRequest = async ({
  employeeId,
  leaveType,
  startDate,
  endDate,
  includePending = true,
  excludeLeaveId = null,
  session = null,
}) => {
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_LEAVE_QUOTAS, leaveType)) {
    return;
  }

  const quota = DEFAULT_LEAVE_QUOTAS[leaveType];
  const years = enumerateTouchedYears(startDate, endDate);

  for (const year of years) {
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year, 11, 31));
    const requestedDaysInYear = computeOverlappingDaysInYear(
      startDate,
      endDate,
      year
    );

    const statusFilter = includePending
      ? [LEAVE_STATUS.APPROVED, LEAVE_STATUS.PENDING]
      : [LEAVE_STATUS.APPROVED];

    const filter = {
      employee: employeeId,
      leaveType,
      status: { $in: statusFilter },
      startDate: { $lte: yearEnd },
      endDate: { $gte: yearStart },
    };

    if (excludeLeaveId) {
      filter._id = { $ne: excludeLeaveId };
    }

    let query = LeaveRequest.find(filter).select('startDate endDate status');
    if (session) query = query.session(session);
    const existing = await query;

    const committedDays = existing.reduce(
      (sum, item) =>
        sum +
        computeOverlappingDaysInYear(
          new Date(item.startDate),
          new Date(item.endDate),
          year
        ),
      0
    );

    if (committedDays + requestedDaysInYear > quota) {
      const remaining = Math.max(0, quota - committedDays);
      throw new AppError(
        `Insufficient ${leaveType} leave balance for ${year}. Remaining: ${remaining} day(s), requested: ${requestedDaysInYear} day(s).`,
        400,
        'INSUFFICIENT_LEAVE_BALANCE'
      );
    }
  }
};

/**
 * Submits a leave request inside an ACID transaction, guarding date validity, overlaps, and annual quota.
 */
const applyLeave = async ({ actor, leaveType, startDate, endDate, reason }) => {
  const normalizedStart = normalizeUtcDate(startDate, 'startDate');
  const normalizedEnd = normalizeUtcDate(endDate, 'endDate');

  if (normalizedEnd < normalizedStart) {
    throw new AppError(
      'End date must be on or after start date',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const totalDays = computeInclusiveDays(normalizedStart, normalizedEnd);
  const cleanType = String(leaveType || '').trim().toLowerCase();
  const cleanReason = typeof reason === 'string' ? reason.trim() : '';

  const { createdId, employeeId, employeeInfo } = await runInTransaction(async (session) => {
    const employee = await resolveActorEmployee(actor, {
      session,
      requireActive: true,
    });

    const overlapping = await LeaveRequest.findOne({
      employee: employee._id,
      status: { $in: [LEAVE_STATUS.PENDING, LEAVE_STATUS.APPROVED] },
      startDate: { $lte: normalizedEnd },
      endDate: { $gte: normalizedStart },
    }).session(session);

    if (overlapping) {
      throw new AppError(
        'You already have a pending or approved leave request overlapping these dates',
        409,
        'OVERLAPPING_LEAVE_REQUEST'
      );
    }

    await assertQuotaAvailableForRequest({
      employeeId: employee._id,
      leaveType: cleanType,
      startDate: normalizedStart,
      endDate: normalizedEnd,
      includePending: true,
      session,
    });

    const [created] = await LeaveRequest.create(
      [
        {
          employee: employee._id,
          leaveType: cleanType,
          startDate: normalizedStart,
          endDate: normalizedEnd,
          totalDays,
          reason: cleanReason,
          status: LEAVE_STATUS.PENDING,
        },
      ],
      { session }
    );

    return {
      createdId: created._id,
      employeeId: employee._id,
      employeeInfo: {
        _id: employee._id,
        firstName: employee.firstName,
        lastName: employee.lastName,
        reportingManager: employee.reportingManager,
      },
    };
  });

  await notificationService.notifyLeaveSubmitted({
    leaveId: createdId,
    applicantEmployee: employeeInfo,
    applicantRole: actor.role,
    leaveType: cleanType,
    totalDays,
    actorUserId: actor.id,
  });

  const [populated, balances] = await Promise.all([
    populateLeaveQuery(LeaveRequest.findById(createdId)),
    computeEmployeeLeaveBalances(employeeId, normalizedStart.getUTCFullYear()),
  ]);

  return {
    leaveRequest: formatLeaveRecord(populated),
    balances,
  };
};

/**
 * Returns leave balances for the caller or an authorized target employee.
 */
const getLeaveBalances = async ({ actor, employeeId = '', year = '' }) => {
  const targetYear = Number(year) || getCurrentCompanyYear();
  let targetEmployeeId = null;

  if (employeeId) {
    if (!mongoose.Types.ObjectId.isValid(employeeId)) {
      throw new AppError('Invalid employee ID format', 400, 'INVALID_ID');
    }

    const targetEmployee = await Employee.findById(employeeId)
      .select('_id reportingManager')
      .lean();
    if (!targetEmployee) {
      throw new AppError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND');
    }

    const actorEmployeeId = await resolveOptionalActorEmployeeId(actor);
    const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
    const isSelf =
      actorEmployeeId &&
      actorEmployeeId.toString() === targetEmployee._id.toString();
    const isDirectManager =
      actor?.role === ROLES.MANAGER &&
      actorEmployeeId &&
      targetEmployee.reportingManager &&
      targetEmployee.reportingManager.toString() === actorEmployeeId.toString();

    if (!isPrivileged && !isSelf && !isDirectManager) {
      throw new AppError(
        'Forbidden: insufficient permissions to view these leave balances',
        403,
        'FORBIDDEN'
      );
    }

    targetEmployeeId = targetEmployee._id;
  } else {
    const actorEmployeeId = await resolveOptionalActorEmployeeId(actor);
    if (!actorEmployeeId) {
      return {
        year: targetYear,
        employeeId: null,
        balances: [],
      };
    }
    targetEmployeeId = actorEmployeeId;
  }

  const balances = await computeEmployeeLeaveBalances(targetEmployeeId, targetYear);

  return {
    year: targetYear,
    employeeId: targetEmployeeId.toString(),
    balances,
  };
};

const buildLeaveFilter = ({ status, leaveType, startDate, endDate }) => {
  const filter = {};

  if (
    status &&
    Object.values(LEAVE_STATUS).includes(String(status).trim().toLowerCase())
  ) {
    filter.status = String(status).trim().toLowerCase();
  }

  if (
    leaveType &&
    LEAVE_TYPES.includes(String(leaveType).trim().toLowerCase())
  ) {
    filter.leaveType = String(leaveType).trim().toLowerCase();
  }

  let normalizedStart = null;
  let normalizedEnd = null;
  if (startDate) normalizedStart = normalizeUtcDate(startDate, 'startDate');
  if (endDate) normalizedEnd = normalizeUtcDate(endDate, 'endDate');

  if (normalizedStart && normalizedEnd && normalizedEnd < normalizedStart) {
    throw new AppError(
      'Start date must be on or before end date',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  // Filter leaves that overlap the requested date range window
  if (normalizedStart && normalizedEnd) {
    filter.startDate = { $lte: normalizedEnd };
    filter.endDate = { $gte: normalizedStart };
  } else if (normalizedStart) {
    filter.endDate = { $gte: normalizedStart };
  } else if (normalizedEnd) {
    filter.startDate = { $lte: normalizedEnd };
  }

  return filter;
};

const executeLeaveListQuery = async ({
  filter,
  page = 1,
  limit = 10,
  sortBy = 'createdAt',
  sortOrder = 'desc',
  reviewCtx = null,
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const safeSortField = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : 'createdAt';
  const safeSortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  const [leaveRequests, total] = await Promise.all([
    populateLeaveQuery(
      LeaveRequest.find(filter)
        .sort({ [safeSortField]: safeSortDir, _id: 1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
    ),
    LeaveRequest.countDocuments(filter),
  ]);

  return {
    leaveRequests: leaveRequests.map((doc) => formatLeaveRecord(doc, reviewCtx)),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

const resolveApprovableEmployeeIds = async ({ actor, actorEmployeeId }) => {
  if (!actor) return [];

  // Admin can review all employee, manager, HR, and Admin leaves; null signals unrestricted scope
  if (actor.role === ROLES.ADMIN) {
    return null;
  }

  if (actor.role === ROLES.HR) {
    const approvableUsers = await User.find({
      role: { $in: [ROLES.EMPLOYEE, ROLES.MANAGER] },
      isDeleted: { $ne: true },
    })
      .select('_id')
      .lean();
    if (approvableUsers.length === 0) return [];
    const filter = {
      user: { $in: approvableUsers.map((u) => u._id) },
      isDeleted: { $ne: true },
    };
    if (actorEmployeeId) {
      filter._id = { $ne: actorEmployeeId };
    }
    const matches = await Employee.find(filter).select('_id').lean();
    return matches.map((e) => e._id);
  }

  if (actor.role === ROLES.MANAGER) {
    if (!actorEmployeeId) return [];
    const employeeUsers = await User.find({
      role: ROLES.EMPLOYEE,
      isDeleted: { $ne: true },
    })
      .select('_id')
      .lean();
    if (employeeUsers.length === 0) return [];
    const directEmployeeReports = await Employee.find({
      reportingManager: actorEmployeeId,
      user: { $in: employeeUsers.map((u) => u._id) },
      _id: { $ne: actorEmployeeId },
      isDeleted: { $ne: true },
    })
      .select('_id')
      .lean();
    return directEmployeeReports.map((e) => e._id);
  }

  return [];
};

/**
 * Lists the caller's own leave requests with filters and pagination.
 */
const getMyLeaves = async ({
  actor,
  page = 1,
  limit = 10,
  status = '',
  leaveType = '',
  startDate = '',
  endDate = '',
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) => {
  const employeeId = await resolveOptionalActorEmployeeId(actor);
  if (!employeeId) {
    throw new AppError(
      'A linked employee profile is required for leave operations',
      403,
      'EMPLOYEE_PROFILE_REQUIRED'
    );
  }
  const filter = {
    employee: employeeId,
    ...buildLeaveFilter({ status, leaveType, startDate, endDate }),
  };

  return executeLeaveListQuery({
    filter,
    page,
    limit,
    sortBy,
    sortOrder,
  });
};

/**
 * Lists leave requests while strictly scoping pending leaves to their authorized approvers
 * and preserving organization-wide decided-leave oversight for Admin and HR.
 */
const listLeaves = async ({
  actor,
  page = 1,
  limit = 10,
  status = '',
  leaveType = '',
  employee = '',
  department = '',
  scope = '',
  startDate = '',
  endDate = '',
  sortBy = 'createdAt',
  sortOrder = 'desc',
}) => {
  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const isManager = actor?.role === ROLES.MANAGER;

  if (!isPrivileged && !isManager) {
    throw new AppError(
      'Forbidden: insufficient permissions to list team leave requests',
      403,
      'FORBIDDEN'
    );
  }

  const actorEmployeeId = await resolveOptionalActorEmployeeId(actor);
  const approvableEmployeeIds = await resolveApprovableEmployeeIds({
    actor,
    actorEmployeeId,
  });

  const baseFilter = buildLeaveFilter({ status, leaveType, startDate, endDate });
  const normalizedScope = String(scope || '').trim().toLowerCase();

  let scopedEmployeeIds = null;
  if (isManager || normalizedScope === 'approvals') {
    scopedEmployeeIds = approvableEmployeeIds;
  }

  if (department) {
    if (!mongoose.Types.ObjectId.isValid(department)) {
      throw new AppError('Invalid department filter ID', 400, 'INVALID_ID');
    }
    const deptEmployees = await Employee.find({
      department: new mongoose.Types.ObjectId(department),
    })
      .select('_id')
      .lean();
    const deptSet = new Set(deptEmployees.map((d) => d._id.toString()));

    if (scopedEmployeeIds !== null) {
      scopedEmployeeIds = scopedEmployeeIds.filter((id) =>
        deptSet.has(id.toString())
      );
    } else {
      scopedEmployeeIds = deptEmployees.map((d) => d._id);
    }
  }

  if (employee) {
    if (!mongoose.Types.ObjectId.isValid(employee)) {
      throw new AppError('Invalid employee filter ID', 400, 'INVALID_ID');
    }
    const requestedEmpId = new mongoose.Types.ObjectId(employee);

    if (isManager) {
      const permitted =
        Array.isArray(scopedEmployeeIds) &&
        scopedEmployeeIds.some(
          (id) => id.toString() === requestedEmpId.toString()
        );
      if (!permitted) {
        throw new AppError(
          'Forbidden: managers can only access leave requests for their direct reports',
          403,
          'FORBIDDEN'
        );
      }
    }

    if (scopedEmployeeIds !== null) {
      scopedEmployeeIds = scopedEmployeeIds.filter(
        (id) => id.toString() === requestedEmpId.toString()
      );
    } else {
      scopedEmployeeIds = [requestedEmpId];
    }
  }

  const andClauses = [baseFilter];
  if (scopedEmployeeIds !== null) {
    andClauses.push({ employee: { $in: scopedEmployeeIds } });
  }

  let deletedEmployeeIds = [];
  if (actor?.role === ROLES.ADMIN && normalizedScope !== 'oversight') {
    const deletedEmployees = await Employee.find({ isDeleted: true })
      .select('_id')
      .lean();
    deletedEmployeeIds = deletedEmployees.map((emp) => emp._id);
  }

  if (normalizedScope === 'approvals') {
    andClauses.push({ status: LEAVE_STATUS.PENDING });
    if (deletedEmployeeIds.length > 0) {
      andClauses.push({ employee: { $nin: deletedEmployeeIds } });
    }
  } else if (
    isPrivileged &&
    normalizedScope !== 'oversight' &&
    approvableEmployeeIds !== null
  ) {
    // Show pending requests strictly to their authorized approvers; preserve oversight on decided history
    andClauses.push({
      $or: [
        { status: { $ne: LEAVE_STATUS.PENDING } },
        {
          status: LEAVE_STATUS.PENDING,
          employee: { $in: approvableEmployeeIds },
        },
      ],
    });
  } else if (
    actor?.role === ROLES.ADMIN &&
    normalizedScope !== 'oversight' &&
    deletedEmployeeIds.length > 0
  ) {
    // Hide soft-deleted employees' pending requests from Admin actionable lists while keeping decided history
    andClauses.push({
      $or: [
        { status: { $ne: LEAVE_STATUS.PENDING } },
        {
          status: LEAVE_STATUS.PENDING,
          employee: { $nin: deletedEmployeeIds },
        },
      ],
    });
  }

  const finalFilter =
    andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

  return executeLeaveListQuery({
    filter: finalFilter,
    page,
    limit,
    sortBy,
    sortOrder,
    reviewCtx: {
      actor,
      actorEmployeeId,
      oversightOnly: normalizedScope === 'oversight',
    },
  });
};

/**
 * Fetches a single leave request while enforcing owner / hierarchy approver / decided-oversight permissions.
 */
const getLeaveById = async ({ actor, leaveId }) => {
  if (!mongoose.Types.ObjectId.isValid(leaveId)) {
    throw new AppError('Invalid leave request ID format', 400, 'INVALID_ID');
  }

  const leave = await populateLeaveQuery(LeaveRequest.findById(leaveId));
  if (!leave) {
    throw new AppError('Leave request not found', 404, 'LEAVE_NOT_FOUND');
  }

  const actorEmployeeId = await resolveOptionalActorEmployeeId(actor);
  const ownerId = leave.employee?._id?.toString();
  const isOwner =
    (actorEmployeeId && ownerId && actorEmployeeId.toString() === ownerId) ||
    (leave.employee?.user &&
      toIdString(leave.employee.user?._id || leave.employee.user) ===
        toIdString(actor?.id));

  if (isOwner) {
    return formatLeaveRecord(leave, { actor, actorEmployeeId });
  }

  const authority = evaluateLeaveReviewAuthority({
    actor,
    actorEmployeeId,
    leaveDoc: leave,
  });

  if (leave.status === LEAVE_STATUS.PENDING) {
    if (authority.canReview) {
      return formatLeaveRecord(leave, { actor, actorEmployeeId });
    }
    throw new AppError(
      'Forbidden: pending leave requests can only be viewed by the requester and their authorized approver',
      403,
      authority.errorCode || 'FORBIDDEN'
    );
  }

  // Non-pending decided requests retain oversight for Admin, HR, and direct Employee Reporting Managers
  if ([ROLES.ADMIN, ROLES.HR].includes(actor?.role) || authority.canReview) {
    return formatLeaveRecord(leave, { actor, actorEmployeeId });
  }

  const isDirectReportEmp =
    actor?.role === ROLES.MANAGER &&
    actorEmployeeId &&
    leave.employee?.reportingManager &&
    leave.employee.reportingManager.toString() === actorEmployeeId.toString() &&
    (leave.employee?.user?.role || ROLES.EMPLOYEE) === ROLES.EMPLOYEE;

  if (isDirectReportEmp) {
    return formatLeaveRecord(leave, { actor, actorEmployeeId });
  }

  throw new AppError(
    'Forbidden: you do not have permission to view this leave request',
    403,
    'FORBIDDEN'
  );
};

/**
 * Approves or rejects a pending leave request inside an ACID transaction enforcing strict hierarchy.
 */
const reviewLeaveRequest = async ({
  actor,
  leaveId,
  decision,
  reviewComment = '',
}) => {
  if (!mongoose.Types.ObjectId.isValid(leaveId)) {
    throw new AppError('Invalid leave request ID format', 400, 'INVALID_ID');
  }

  if (![LEAVE_STATUS.APPROVED, LEAVE_STATUS.REJECTED].includes(decision)) {
    throw new AppError('Invalid review decision', 400, 'INVALID_DECISION');
  }

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const isManager = actor?.role === ROLES.MANAGER;
  if (!isPrivileged && !isManager) {
    throw new AppError(
      'Forbidden: insufficient permissions to review leave requests',
      403,
      'FORBIDDEN'
    );
  }

  const cleanComment = typeof reviewComment === 'string' ? reviewComment.trim() : '';

  const {
    updatedId,
    applicantEmployeeId,
    applicantRole,
    reportingManagerId,
    leaveType,
  } = await runInTransaction(
    async (session) => {
      const leave = await LeaveRequest.findById(leaveId)
        .populate({
          path: 'employee',
          select: 'reportingManager employmentStatus isDeleted user',
          populate: { path: 'user', select: 'role' },
        })
        .session(session);

      if (!leave) {
        throw new AppError('Leave request not found', 404, 'LEAVE_NOT_FOUND');
      }

      const reviewerEmployeeId = await resolveOptionalActorEmployeeId(
        actor,
        session
      );

      const authority = evaluateLeaveReviewAuthority({
        actor,
        actorEmployeeId: reviewerEmployeeId,
        leaveDoc: leave,
      });

      if (!authority.canReview) {
        throw new AppError(
          authority.errorMessage,
          403,
          authority.errorCode || 'FORBIDDEN'
        );
      }

      if (leave.status !== LEAVE_STATUS.PENDING) {
        throw new AppError(
          `Cannot ${decision === LEAVE_STATUS.APPROVED ? 'approve' : 'reject'} a leave request with status "${leave.status}"`,
          409,
          'INVALID_LEAVE_STATUS_TRANSITION'
        );
      }

      if (decision === LEAVE_STATUS.APPROVED) {
        const approvedOverlap = await LeaveRequest.findOne({
          _id: { $ne: leave._id },
          employee: leave.employee._id,
          status: LEAVE_STATUS.APPROVED,
          startDate: { $lte: leave.endDate },
          endDate: { $gte: leave.startDate },
        }).session(session);

        if (approvedOverlap) {
          throw new AppError(
            'Cannot approve leave request because an approved overlapping leave already exists',
            409,
            'OVERLAPPING_LEAVE_REQUEST'
          );
        }

        await assertQuotaAvailableForRequest({
          employeeId: leave.employee._id,
          leaveType: leave.leaveType,
          startDate: new Date(leave.startDate),
          endDate: new Date(leave.endDate),
          includePending: false,
          excludeLeaveId: leave._id,
          session,
        });
      }

      const updatedDoc = await LeaveRequest.findOneAndUpdate(
        { _id: leave._id, status: LEAVE_STATUS.PENDING },
        {
          $set: {
            status: decision,
            reviewedBy: reviewerEmployeeId || null,
            reviewedByRole: actor.role,
            reviewedAt: new Date(),
            reviewComment: cleanComment,
          },
        },
        { new: true, session }
      );

      if (!updatedDoc) {
        throw new AppError(
          'Leave request has already been processed',
          409,
          'INVALID_LEAVE_STATUS_TRANSITION'
        );
      }

      return {
        updatedId: updatedDoc._id,
        applicantEmployeeId: leave.employee._id,
        applicantRole: authority.applicantRole,
        reportingManagerId: leave.employee.reportingManager || null,
        leaveType: leave.leaveType,
      };
    }
  );

  await notificationService.notifyLeaveReviewed({
    leaveId: updatedId,
    applicantEmployeeId,
    applicantRole,
    reportingManagerId,
    leaveType,
    decision,
    actorUserId: actor.id,
  });

  const populated = await populateLeaveQuery(LeaveRequest.findById(updatedId));
  return formatLeaveRecord(populated);
};

/**
 * Allows the request owner to cancel their own pending leave request.
 */
const cancelLeaveRequest = async ({ actor, leaveId }) => {
  if (!mongoose.Types.ObjectId.isValid(leaveId)) {
    throw new AppError('Invalid leave request ID format', 400, 'INVALID_ID');
  }

  const { updatedId, employeeId, year } = await runInTransaction(async (session) => {
    const actorEmployee = await resolveActorEmployee(actor, {
      session,
      requireActive: false,
    });

    const leave = await LeaveRequest.findById(leaveId).session(session);
    if (!leave) {
      throw new AppError('Leave request not found', 404, 'LEAVE_NOT_FOUND');
    }

    if (leave.employee.toString() !== actorEmployee._id.toString()) {
      throw new AppError(
        'Forbidden: you can only cancel your own leave requests',
        403,
        'FORBIDDEN'
      );
    }

    if (leave.status !== LEAVE_STATUS.PENDING) {
      throw new AppError(
        `Only pending leave requests can be cancelled (current status: "${leave.status}")`,
        409,
        'INVALID_LEAVE_STATUS_TRANSITION'
      );
    }

    leave.status = LEAVE_STATUS.CANCELLED;
    await leave.save({ session });

    return {
      updatedId: leave._id,
      employeeId: actorEmployee._id,
      year: new Date(leave.startDate).getUTCFullYear(),
    };
  });

  const [populated, balances] = await Promise.all([
    populateLeaveQuery(LeaveRequest.findById(updatedId)),
    computeEmployeeLeaveBalances(employeeId, year),
  ]);

  return {
    leaveRequest: formatLeaveRecord(populated),
    balances,
  };
};

module.exports = {
  applyLeave,
  getLeaveBalances,
  getMyLeaves,
  listLeaves,
  getLeaveById,
  reviewLeaveRequest,
  cancelLeaveRequest,
  computeEmployeeLeaveBalances,
};
