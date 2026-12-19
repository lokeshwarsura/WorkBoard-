const mongoose = require('mongoose');
const Attendance = require('../models/Attendance.model');
const Employee = require('../models/Employee.model');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { runInTransaction } = require('../utils/transaction.utils');
const {
  getCompanyWorkDate,
  evaluateAttendanceStatus,
} = require('../utils/timezone');
const { ROLES, EMPLOYMENT_STATUS, ATTENDANCE_STATUS } = require('../config/constants');

const ALLOWED_SORT_FIELDS = new Set([
  'workDate',
  'checkInAt',
  'checkOutAt',
  'workDurationMinutes',
  'createdAt',
]);

const ATTENDANCE_STATUS_LIST = Object.values(ATTENDANCE_STATUS);

const formatAttendanceRecord = (doc) => {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : doc;
  const emp = obj.employee;

  return {
    id: (obj._id || obj.id).toString(),
    employee:
      emp && typeof emp === 'object' && emp._id
        ? {
            id: emp._id.toString(),
            employeeId: emp.employeeId,
            firstName: emp.firstName,
            lastName: emp.lastName,
            fullName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
            email: emp.email,
            designation: emp.designation,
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
          }
        : emp
        ? { id: emp.toString() }
        : null,
    workDate: obj.workDate,
    checkInAt: obj.checkInAt,
    checkOutAt: obj.checkOutAt || null,
    workDurationMinutes: Number(obj.workDurationMinutes) || 0,
    status: obj.status,
    notes: obj.notes || '',
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
};

const resolveActorEmployee = async (actor, { session = null, requireActive = true } = {}) => {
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
      'An active linked employee profile is required for attendance operations',
      403,
      'EMPLOYEE_PROFILE_REQUIRED'
    );
  }

  if (requireActive && employee.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    throw new AppError(
      'Only active employees can record attendance',
      403,
      'EMPLOYEE_NOT_ACTIVE'
    );
  }

  return employee;
};

const resolveOptionalActorEmployeeId = async (actor) => {
  if (!actor) return null;
  if (actor.employee && mongoose.Types.ObjectId.isValid(String(actor.employee))) {
    return new mongoose.Types.ObjectId(String(actor.employee));
  }
  const employee = await Employee.findOne({ user: actor.id })
    .select('_id')
    .lean();
  return employee ? employee._id : null;
};

const populateAttendanceQuery = (query) =>
  query.populate({
    path: 'employee',
    select:
      'employeeId firstName lastName email designation department reportingManager',
    populate: {
      path: 'department',
      select: 'name code',
    },
  });

/**
 * Records a server-timestamped check-in for the authenticated employee in the company timezone.
 */
const checkIn = async ({ actor, notes = '', now = new Date() }) => {
  const timestamp = now instanceof Date ? now : new Date(now);
  const workDate = getCompanyWorkDate(timestamp, env.COMPANY_TIMEZONE);
  const status = evaluateAttendanceStatus(
    timestamp,
    env.ATTENDANCE_LATE_CUTOFF,
    env.COMPANY_TIMEZONE
  );
  const cleanNotes = typeof notes === 'string' ? notes.trim() : '';

  try {
    const createdId = await runInTransaction(async (session) => {
      const employee = await resolveActorEmployee(actor, {
        session,
        requireActive: true,
      });

      const existing = await Attendance.findOne({
        employee: employee._id,
        workDate,
      }).session(session);

      if (existing) {
        throw new AppError(
          `Attendance already checked in for ${workDate}`,
          409,
          'ALREADY_CHECKED_IN'
        );
      }

      const [created] = await Attendance.create(
        [
          {
            employee: employee._id,
            workDate,
            checkInAt: timestamp,
            checkOutAt: null,
            workDurationMinutes: 0,
            status,
            notes: cleanNotes,
          },
        ],
        { session }
      );

      return created._id;
    });

    const populated = await populateAttendanceQuery(Attendance.findById(createdId));
    return formatAttendanceRecord(populated);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        `Attendance already checked in for ${workDate}`,
        409,
        'ALREADY_CHECKED_IN'
      );
    }
    throw err;
  }
};

/**
 * Records a server-timestamped check-out for today's active attendance record.
 */
const checkOut = async ({ actor, notes, now = new Date() }) => {
  const timestamp = now instanceof Date ? now : new Date(now);
  const workDate = getCompanyWorkDate(timestamp, env.COMPANY_TIMEZONE);
  const cleanNotes = typeof notes === 'string' ? notes.trim() : '';

  const updatedId = await runInTransaction(async (session) => {
    const employee = await resolveActorEmployee(actor, {
      session,
      requireActive: true,
    });

    const record = await Attendance.findOne({
      employee: employee._id,
      workDate,
    }).session(session);

    if (!record) {
      throw new AppError(
        `No active check-in found for ${workDate}`,
        400,
        'NOT_CHECKED_IN'
      );
    }

    if (record.checkOutAt) {
      throw new AppError(
        `Attendance already checked out for ${workDate}`,
        409,
        'ALREADY_CHECKED_OUT'
      );
    }

    if (timestamp.getTime() < record.checkInAt.getTime()) {
      throw new AppError(
        'Check-out timestamp cannot precede check-in timestamp',
        400,
        'INVALID_CHECKOUT_TIME'
      );
    }

    const durationMinutes = Math.max(
      0,
      Math.round((timestamp.getTime() - record.checkInAt.getTime()) / 60000)
    );

    record.checkOutAt = timestamp;
    record.workDurationMinutes = durationMinutes;

    if (cleanNotes) {
      record.notes = record.notes
        ? `${record.notes} | Check-out: ${cleanNotes}`.slice(0, 500)
        : cleanNotes;
    }

    await record.save({ session });
    return record._id;
  });

  const populated = await populateAttendanceQuery(Attendance.findById(updatedId));
  return formatAttendanceRecord(populated);
};

/**
 * Returns today's company-timezone attendance status for the authenticated user.
 */
const getMyTodayAttendance = async ({ actor, now = new Date() }) => {
  const timestamp = now instanceof Date ? now : new Date(now);
  const workDate = getCompanyWorkDate(timestamp, env.COMPANY_TIMEZONE);
  const actorEmployeeId = await resolveOptionalActorEmployeeId(actor);

  if (!actorEmployeeId) {
    return {
      workDate,
      timezone: env.COMPANY_TIMEZONE,
      lateCutoff: env.ATTENDANCE_LATE_CUTOFF,
      hasEmployeeProfile: false,
      attendance: null,
    };
  }

  const record = await populateAttendanceQuery(
    Attendance.findOne({
      employee: actorEmployeeId,
      workDate,
    }).lean()
  );

  return {
    workDate,
    timezone: env.COMPANY_TIMEZONE,
    lateCutoff: env.ATTENDANCE_LATE_CUTOFF,
    hasEmployeeProfile: true,
    attendance: formatAttendanceRecord(record),
  };
};

const buildDateAndStatusFilter = ({ startDate, endDate, status }) => {
  const filter = {};

  if (startDate && endDate && startDate > endDate) {
    throw new AppError(
      'Start date must be on or before end date',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  if (startDate || endDate) {
    filter.workDate = {};
    if (startDate) filter.workDate.$gte = startDate;
    if (endDate) filter.workDate.$lte = endDate;
  }

  if (status && ATTENDANCE_STATUS_LIST.includes(String(status).trim().toLowerCase())) {
    filter.status = String(status).trim().toLowerCase();
  }

  return filter;
};

const executeAttendanceListQuery = async ({
  filter,
  page = 1,
  limit = 10,
  sortBy = 'workDate',
  sortOrder = 'desc',
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const safeSortField = ALLOWED_SORT_FIELDS.has(sortBy) ? sortBy : 'workDate';
  const safeSortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  const sortSpec =
    safeSortField === 'workDate'
      ? { workDate: safeSortDir, checkInAt: safeSortDir, _id: 1 }
      : { [safeSortField]: safeSortDir, _id: 1 };

  const [records, total] = await Promise.all([
    populateAttendanceQuery(
      Attendance.find(filter)
        .sort(sortSpec)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
    ),
    Attendance.countDocuments(filter),
  ]);

  return {
    records: records.map(formatAttendanceRecord),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Lists the authenticated user's own attendance history with date/status filters & pagination.
 */
const getMyAttendance = async ({
  actor,
  page = 1,
  limit = 10,
  startDate = '',
  endDate = '',
  status = '',
  sortBy = 'workDate',
  sortOrder = 'desc',
}) => {
  const employeeId = await resolveOptionalActorEmployeeId(actor);
  if (!employeeId) {
    throw new AppError(
      'An active linked employee profile is required for attendance operations',
      403,
      'EMPLOYEE_PROFILE_REQUIRED'
    );
  }
  const filter = {
    employee: employeeId,
    ...buildDateAndStatusFilter({ startDate, endDate, status }),
  };

  return executeAttendanceListQuery({
    filter,
    page,
    limit,
    sortBy,
    sortOrder,
  });
};

/**
 * Lists organization or team attendance records with role-based scoping (Admin/HR org-wide, Manager direct reports).
 */
const listAttendance = async ({
  actor,
  page = 1,
  limit = 10,
  startDate = '',
  endDate = '',
  status = '',
  employee = '',
  department = '',
  sortBy = 'workDate',
  sortOrder = 'desc',
}) => {
  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const isManager = actor?.role === ROLES.MANAGER;

  if (!isPrivileged && !isManager) {
    throw new AppError(
      'Forbidden: insufficient permissions to view team attendance',
      403,
      'FORBIDDEN'
    );
  }

  const filter = buildDateAndStatusFilter({ startDate, endDate, status });

  let scopedEmployeeIds = null;

  if (isManager) {
    const managerEmployeeId = await resolveOptionalActorEmployeeId(actor);
    if (!managerEmployeeId) {
      scopedEmployeeIds = [];
    } else {
      const directReports = await Employee.find({
        reportingManager: managerEmployeeId,
      })
        .select('_id')
        .lean();
      scopedEmployeeIds = directReports.map((emp) => emp._id);
    }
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
    const deptIds = new Set(deptEmployees.map((d) => d._id.toString()));

    if (scopedEmployeeIds !== null) {
      scopedEmployeeIds = scopedEmployeeIds.filter((id) =>
        deptIds.has(id.toString())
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
      const isPermitted =
        Array.isArray(scopedEmployeeIds) &&
        scopedEmployeeIds.some((id) => id.toString() === requestedEmpId.toString());
      if (!isPermitted) {
        throw new AppError(
          'Forbidden: managers can only access attendance for their direct reports',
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

  if (scopedEmployeeIds !== null) {
    filter.employee = { $in: scopedEmployeeIds };
  }

  return executeAttendanceListQuery({
    filter,
    page,
    limit,
    sortBy,
    sortOrder,
  });
};

/**
 * Fetches a single attendance record while enforcing owner / direct-report manager / HR / Admin access.
 */
const getAttendanceById = async ({ actor, attendanceId }) => {
  if (!mongoose.Types.ObjectId.isValid(attendanceId)) {
    throw new AppError('Invalid attendance ID format', 400, 'INVALID_ID');
  }

  const record = await populateAttendanceQuery(Attendance.findById(attendanceId));
  if (!record) {
    throw new AppError('Attendance record not found', 404, 'ATTENDANCE_NOT_FOUND');
  }

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  if (isPrivileged) {
    return formatAttendanceRecord(record);
  }

  const actorEmployeeId = await resolveOptionalActorEmployeeId(actor);
  const recordEmployeeId = record.employee?._id?.toString();
  const isSelf =
    actorEmployeeId && recordEmployeeId && actorEmployeeId.toString() === recordEmployeeId;

  if (isSelf) {
    return formatAttendanceRecord(record);
  }

  const isDirectManager =
    actor?.role === ROLES.MANAGER &&
    actorEmployeeId &&
    record.employee?.reportingManager &&
    record.employee.reportingManager.toString() === actorEmployeeId.toString();

  if (isDirectManager) {
    return formatAttendanceRecord(record);
  }

  throw new AppError(
    'Forbidden: you do not have permission to view this attendance record',
    403,
    'FORBIDDEN'
  );
};

module.exports = {
  checkIn,
  checkOut,
  getMyTodayAttendance,
  getMyAttendance,
  listAttendance,
  getAttendanceById,
};
