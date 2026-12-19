const mongoose = require('mongoose');
const Employee = require('../models/Employee.model');
const Department = require('../models/Department.model');
const User = require('../models/User.model');
const Attendance = require('../models/Attendance.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const Project = require('../models/Project.model');
const ProjectMember = require('../models/ProjectMember.model');
const Task = require('../models/Task.model');
const Comment = require('../models/Comment.model');
const ActivityLog = require('../models/ActivityLog.model');
const AppError = require('../utils/AppError');
const { runInTransaction } = require('../utils/transaction.utils');
const { hashPassword, normalizeEmail } = require('./auth.service');
const {
  ROLES,
  ROLE_LIST,
  EMPLOYMENT_STATUS,
  EMPLOYMENT_TYPES,
  DEFAULT_WORKLOAD_LIMIT,
} = require('../config/constants');

const ALLOWED_SORT_FIELDS = new Set([
  'joiningDate',
  'firstName',
  'lastName',
  'employeeId',
  'createdAt',
]);

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateNextEmployeeId = async (session = null) => {
  let query = Employee.find({ employeeId: /^WB-\d+$/i }).select('employeeId');
  if (session) query = query.session(session);
  const existing = await query;

  let maxNum = 0;
  for (const row of existing) {
    const match = /^WB-(\d+)$/i.exec(row.employeeId || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  let candidateNum = maxNum + 1;
  while (candidateNum < maxNum + 1000) {
    const candidate = `WB-${String(candidateNum).padStart(3, '0')}`;
    let dupQuery = Employee.exists({ employeeId: candidate });
    if (session) dupQuery = dupQuery.session(session);
    const taken = await dupQuery;
    if (!taken) {
      return candidate;
    }
    candidateNum += 1;
  }

  return `WB-${Date.now().toString().slice(-6)}`;
};

const formatDepartmentRef = (dept) => {
  if (!dept) return null;
  if (typeof dept === 'object' && dept._id) {
    return {
      id: dept._id.toString(),
      name: dept.name,
      code: dept.code,
      isActive: dept.isActive,
    };
  }
  return { id: dept.toString() };
};

const formatManagerRef = (mgr) => {
  if (!mgr) return null;
  if (typeof mgr === 'object' && mgr._id) {
    return {
      id: mgr._id.toString(),
      employeeId: mgr.employeeId,
      firstName: mgr.firstName,
      lastName: mgr.lastName,
      fullName: `${mgr.firstName || ''} ${mgr.lastName || ''}`.trim(),
      designation: mgr.designation,
    };
  }
  return { id: mgr.toString() };
};

/**
 * Shapes an employee record according to the caller's role and relationship.
 * Admin/HR/self/direct-report Manager see full profile details; peers see directory-safe fields only.
 */
const projectEmployeeForActor = (employeeDoc, actor) => {
  const emp =
    typeof employeeDoc.toObject === 'function'
      ? employeeDoc.toObject({ virtuals: true })
      : employeeDoc;

  const empIdStr = (emp._id || emp.id).toString();
  const userIdStr = emp.user?._id
    ? emp.user._id.toString()
    : emp.user
    ? emp.user.toString()
    : null;
  const managerIdStr = emp.reportingManager?._id
    ? emp.reportingManager._id.toString()
    : emp.reportingManager
    ? emp.reportingManager.toString()
    : null;

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const isSelf =
    (actor?.employee && String(actor.employee) === empIdStr) ||
    (userIdStr && actor?.id && String(actor.id) === userIdStr);
  const isDirectManager =
    actor?.role === ROLES.MANAGER &&
    actor?.employee &&
    managerIdStr &&
    String(actor.employee) === managerIdStr;

  const base = {
    id: empIdStr,
    employeeId: emp.employeeId,
    firstName: emp.firstName,
    lastName: emp.lastName,
    fullName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
    email: emp.email,
    profileImage: emp.profileImage || '',
    department: formatDepartmentRef(emp.department),
    designation: emp.designation,
    employmentType: emp.employmentType,
    employmentStatus: emp.employmentStatus,
    joiningDate: emp.joiningDate,
    reportingManager: formatManagerRef(emp.reportingManager),
  };

  if (isPrivileged || isSelf || isDirectManager) {
    return {
      ...base,
      user: emp.user?._id
        ? {
            id: emp.user._id.toString(),
            role: emp.user.role,
            isActive: emp.user.isActive,
            mustChangePassword: Boolean(emp.user.mustChangePassword),
            isProtected: Boolean(emp.user.isProtected),
          }
        : userIdStr,
      phone: emp.phone || '',
      address: emp.address || {
        street: '',
        city: '',
        state: '',
        country: '',
        postalCode: '',
      },
      workloadLimit: emp.workloadLimit ?? DEFAULT_WORKLOAD_LIMIT,
      accessScope: isPrivileged
        ? 'full'
        : isSelf
        ? 'self'
        : 'direct_report',
      createdAt: emp.createdAt,
      updatedAt: emp.updatedAt,
    };
  }

  return {
    ...base,
    accessScope: 'directory',
  };
};

const validateDepartmentRef = async (departmentId, session = null) => {
  if (!mongoose.Types.ObjectId.isValid(departmentId)) {
    throw new AppError('Invalid department ID', 400, 'INVALID_ID');
  }

  const query = Department.findById(departmentId);
  if (session) query.session(session);
  const dept = await query;

  if (!dept) {
    throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }
  if (!dept.isActive) {
    throw new AppError(
      'Cannot assign employee to an inactive department',
      400,
      'INACTIVE_DEPARTMENT'
    );
  }
  return dept;
};

const validateReportingManagerRef = async (
  managerId,
  selfEmployeeId = null,
  session = null
) => {
  if (!managerId) return null;

  if (!mongoose.Types.ObjectId.isValid(managerId)) {
    throw new AppError('Invalid reporting manager ID', 400, 'INVALID_ID');
  }
  if (selfEmployeeId && String(managerId) === String(selfEmployeeId)) {
    throw new AppError(
      'An employee cannot be their own reporting manager',
      400,
      'INVALID_MANAGER'
    );
  }

  const query = Employee.findById(managerId);
  if (session) query.session(session);
  const manager = await query;

  if (!manager) {
    throw new AppError(
      'Reporting manager employee not found',
      404,
      'MANAGER_NOT_FOUND'
    );
  }
  if (manager.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
    throw new AppError(
      'Reporting manager must be an active employee',
      400,
      'INVALID_MANAGER'
    );
  }

  // Detect reporting-line cycle (e.g. A -> B -> A)
  if (selfEmployeeId) {
    let cursor = manager;
    const visited = new Set([String(selfEmployeeId)]);
    while (cursor && cursor.reportingManager) {
      const nextId = String(cursor.reportingManager);
      if (visited.has(nextId)) {
        throw new AppError(
          'Circular reporting manager hierarchy is not allowed',
          400,
          'CIRCULAR_REPORTING_HIERARCHY'
        );
      }
      visited.add(nextId);
      const nextQuery = Employee.findById(nextId).select('reportingManager');
      if (session) nextQuery.session(session);
      cursor = await nextQuery;
    }
  }

  return manager._id;
};

/**
 * Lists employees with pagination, search, filters, sorting, and role-based scoping.
 */
const listEmployees = async ({
  actor,
  page = 1,
  limit = 10,
  search = '',
  department = '',
  employmentStatus = '',
  employmentType = '',
  role = '',
  scope = 'all',
  sortBy = 'joiningDate',
  sortOrder = 'desc',
}) => {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
  const safeSortField = ALLOWED_SORT_FIELDS.has(sortBy)
    ? sortBy
    : 'joiningDate';
  const safeSortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  const filter = { isDeleted: { $ne: true } };
  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);

  if (department) {
    if (!mongoose.Types.ObjectId.isValid(department)) {
      throw new AppError('Invalid department filter ID', 400, 'INVALID_ID');
    }
    filter.department = new mongoose.Types.ObjectId(department);
  }

  if (
    employmentType &&
    EMPLOYMENT_TYPES.includes(String(employmentType).trim().toLowerCase())
  ) {
    filter.employmentType = String(employmentType).trim().toLowerCase();
  }

  if (role && ROLE_LIST.includes(String(role).trim().toLowerCase())) {
    const matchingUsers = await User.find({
      role: String(role).trim().toLowerCase(),
      isDeleted: { $ne: true },
    })
      .select('_id')
      .lean();
    filter.user = { $in: matchingUsers.map((u) => u._id) };
  }

  if (!isPrivileged) {
    if (scope === 'team' && actor?.role === ROLES.MANAGER) {
      if (!actor?.employee) {
        return {
          employees: [],
          meta: { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
        };
      }
      filter.reportingManager = actor.employee;
    }
    // Non-privileged directory excludes terminated employees
    if (
      employmentStatus &&
      [EMPLOYMENT_STATUS.ACTIVE, EMPLOYMENT_STATUS.INACTIVE].includes(
        String(employmentStatus).trim().toLowerCase()
      )
    ) {
      filter.employmentStatus = String(employmentStatus).trim().toLowerCase();
    } else {
      filter.employmentStatus = { $ne: EMPLOYMENT_STATUS.TERMINATED };
    }
  } else if (
    employmentStatus &&
    Object.values(EMPLOYMENT_STATUS).includes(
      String(employmentStatus).trim().toLowerCase()
    )
  ) {
    filter.employmentStatus = String(employmentStatus).trim().toLowerCase();
  }

  if (search && typeof search === 'string' && search.trim()) {
    const terms = search.trim().split(/\s+/).slice(0, 4);
    filter.$and = terms.map((term) => {
      const regex = new RegExp(escapeRegex(term), 'i');
      return {
        $or: [
          { firstName: regex },
          { lastName: regex },
          { email: regex },
          { employeeId: regex },
          { designation: regex },
        ],
      };
    });
  }

  const sortSpec =
    safeSortField === 'firstName'
      ? { firstName: safeSortDir, lastName: safeSortDir, _id: 1 }
      : { [safeSortField]: safeSortDir, _id: 1 };

  const [employees, total] = await Promise.all([
    Employee.find(filter)
      .populate('department', 'name code isActive')
      .populate('reportingManager', 'employeeId firstName lastName designation')
      .populate('user', 'role isActive mustChangePassword isProtected')
      .sort(sortSpec)
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Employee.countDocuments(filter),
  ]);

  return {
    employees: employees.map((emp) => projectEmployeeForActor(emp, actor)),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Fetches a single employee profile respecting role & ownership visibility.
 */
const getEmployeeById = async ({ actor, employeeId }) => {
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee ID', 400, 'INVALID_ID');
  }

  const employee = await Employee.findById(employeeId)
    .populate('department', 'name code isActive')
    .populate('reportingManager', 'employeeId firstName lastName designation')
    .populate('user', 'role isActive mustChangePassword isProtected')
    .lean();

  if (!employee) {
    throw new AppError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND');
  }

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor?.role);
  const isSelf =
    (actor?.employee && String(actor.employee) === String(employee._id)) ||
    (employee.user && String(employee.user._id || employee.user) === String(actor?.id));

  if (
    !isPrivileged &&
    !isSelf &&
    employee.employmentStatus === EMPLOYMENT_STATUS.TERMINATED
  ) {
    throw new AppError(
      'You do not have permission to view this terminated record',
      403,
      'FORBIDDEN'
    );
  }

  return projectEmployeeForActor(employee, actor);
};

/**
 * Returns the authenticated caller's complete linked Employee profile.
 */
const getMyEmployeeProfile = async ({ actor }) => {
  const employee = actor?.employee
    ? await Employee.findById(actor.employee)
        .populate('department', 'name code isActive')
        .populate('reportingManager', 'employeeId firstName lastName designation')
        .populate('user', 'role isActive mustChangePassword isProtected')
        .lean()
    : await Employee.findOne({ user: actor.id })
        .populate('department', 'name code isActive')
        .populate('reportingManager', 'employeeId firstName lastName designation')
        .populate('user', 'role isActive mustChangePassword isProtected')
        .lean();

  if (!employee) {
    throw new AppError(
      'No employee profile is linked to this user account yet',
      404,
      'EMPLOYEE_PROFILE_NOT_FOUND'
    );
  }

  return projectEmployeeForActor(employee, actor);
};

/**
 * Atomically creates an Employee profile and linked User account (defaulting strictly to Employee role)
 * inside a MongoDB replica-set ACID transaction so partial records cannot persist.
 */
const createEmployee = async ({ actor, payload }) => {
  if (
    !actor ||
    ![ROLES.ADMIN, ROLES.HR, ROLES.MANAGER].includes(actor.role)
  ) {
    throw new AppError(
      'Only Admin, HR, or authorized Managers can create employee records',
      403,
      'FORBIDDEN'
    );
  }

  let assignedRole = ROLES.EMPLOYEE;
  if (
    payload.role !== undefined &&
    payload.role !== null &&
    payload.role !== ''
  ) {
    const normalizedRole = String(payload.role).trim().toLowerCase();
    if (!ROLE_LIST.includes(normalizedRole)) {
      throw new AppError('Invalid role specified', 400, 'INVALID_ROLE');
    }
    if (actor.role !== ROLES.ADMIN && normalizedRole !== ROLES.EMPLOYEE) {
      throw new AppError(
        'Only Administrators can assign elevated roles; new accounts default to Employee',
        403,
        'PRIVILEGE_ESCALATION'
      );
    }
    assignedRole = normalizedRole;
  }

  const normalizedEmail = normalizeEmail(payload.email);
  const firstName = String(payload.firstName || '').trim();
  const lastName = String(payload.lastName || '').trim();
  const fullName = `${firstName} ${lastName}`.trim();

  if (!firstName || !lastName) {
    throw new AppError(
      'First name and last name are required',
      400,
      'VALIDATION_ERROR'
    );
  }

  let initialStatus = EMPLOYMENT_STATUS.ACTIVE;
  if (payload.employmentStatus !== undefined && payload.employmentStatus !== '') {
    initialStatus = payload.employmentStatus;
  } else if (typeof payload.isActive === 'boolean') {
    initialStatus = payload.isActive
      ? EMPLOYMENT_STATUS.ACTIVE
      : EMPLOYMENT_STATUS.INACTIVE;
  }

  const isUserActive =
    typeof payload.isActive === 'boolean'
      ? payload.isActive
      : initialStatus === EMPLOYMENT_STATUS.ACTIVE;
  const mustChangePassword = true;

  const passwordHash = await hashPassword(payload.password);

  const createdEmployeeId = await runInTransaction(async (session) => {
    let targetDepartment = payload.department;
    let targetManager = payload.reportingManager || null;

    if (actor.role === ROLES.MANAGER) {
      let mgrQuery = actor.employee
        ? Employee.findById(actor.employee)
        : Employee.findOne({ user: actor.id });
      mgrQuery = mgrQuery.session(session);
      const actorEmp = await mgrQuery;

      if (!actorEmp || actorEmp.employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
        throw new AppError(
          'An active linked manager profile is required to add team members',
          403,
          'EMPLOYEE_PROFILE_REQUIRED'
        );
      }

      if (
        targetDepartment &&
        String(targetDepartment) !== String(actorEmp.department)
      ) {
        throw new AppError(
          'Managers can only create employees within their own department',
          403,
          'FORBIDDEN'
        );
      }
      targetDepartment = actorEmp.department.toString();

      if (
        targetManager &&
        String(targetManager) !== String(actorEmp._id)
      ) {
        throw new AppError(
          'Managers can only assign themselves as the reporting manager for new team members',
          403,
          'FORBIDDEN'
        );
      }
      targetManager = actorEmp._id.toString();
    } else if (!targetDepartment) {
      throw new AppError('Department is required', 400, 'VALIDATION_ERROR');
    }

    const normalizedEmpId = payload.employeeId
      ? String(payload.employeeId).trim().toUpperCase()
      : await generateNextEmployeeId(session);

    const [dupEmpId, dupEmpEmail, dupUserEmail] = await Promise.all([
      Employee.findOne({ employeeId: normalizedEmpId }).session(session),
      Employee.findOne({ email: normalizedEmail }).session(session),
      User.findOne({ email: normalizedEmail }).session(session),
    ]);

    if (dupEmpId) {
      throw new AppError(
        'An employee with this Employee ID already exists',
        409,
        'DUPLICATE_EMPLOYEE_ID'
      );
    }
    if (dupEmpEmail || dupUserEmail) {
      throw new AppError(
        'An account or employee with this email already exists',
        409,
        'DUPLICATE_EMAIL'
      );
    }

    await validateDepartmentRef(targetDepartment, session);
    const validatedManagerId = await validateReportingManagerRef(
      targetManager,
      null,
      session
    );

    const userId = new mongoose.Types.ObjectId();
    const employeeDocId = new mongoose.Types.ObjectId();

    await User.create(
      [
        {
          _id: userId,
          name: fullName,
          email: normalizedEmail,
          passwordHash,
          role: assignedRole,
          employee: employeeDocId,
          isActive: isUserActive,
          mustChangePassword,
        },
      ],
      { session }
    );

    await Employee.create(
      [
        {
          _id: employeeDocId,
          employeeId: normalizedEmpId,
          user: userId,
          firstName,
          lastName,
          email: normalizedEmail,
          phone: payload.phone ? String(payload.phone).trim() : '',
          profileImage: payload.profileImage
            ? String(payload.profileImage).trim()
            : '',
          department: targetDepartment,
          designation: String(payload.designation || '').trim(),
          employmentType: payload.employmentType || 'full_time',
          joiningDate: payload.joiningDate || new Date(),
          reportingManager: validatedManagerId,
          employmentStatus: initialStatus,
          workloadLimit:
            payload.workloadLimit !== undefined
              ? Number(payload.workloadLimit)
              : DEFAULT_WORKLOAD_LIMIT,
          address: payload.address || {},
        },
      ],
      { session }
    );

    return employeeDocId.toString();
  });

  return getEmployeeById({ actor, employeeId: createdEmployeeId });
};

/**
 * Updates employee profile fields and keeps linked User name/email synchronized transactionally.
 */
const updateEmployee = async ({ actor, employeeId, payload }) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'Only Admin or HR users can update employee records',
      403,
      'FORBIDDEN'
    );
  }

  if (
    payload.role !== undefined ||
    payload.password !== undefined ||
    payload.passwordHash !== undefined
  ) {
    throw new AppError(
      'Role and password cannot be modified through the employee update endpoint',
      403,
      'PRIVILEGE_ESCALATION'
    );
  }

  await runInTransaction(async (session) => {
    const employee = await Employee.findOne({
      _id: employeeId,
      isDeleted: { $ne: true },
    }).session(session);
    if (!employee) {
      throw new AppError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND');
    }

    const linkedUserForUpdate = await User.findById(employee.user)
      .select('role isProtected name email')
      .session(session);

    if (
      actor.role !== ROLES.ADMIN &&
      (linkedUserForUpdate?.role === ROLES.ADMIN || linkedUserForUpdate?.isProtected)
    ) {
      throw new AppError(
        'HR cannot modify a protected administrator account',
        403,
        'PROTECTED_ADMIN_ACCOUNT'
      );
    }

    if (payload.employeeId !== undefined) {
      const normalizedEmpId = String(payload.employeeId).trim().toUpperCase();
      const dup = await Employee.findOne({
        _id: { $ne: employee._id },
        employeeId: normalizedEmpId,
      }).session(session);
      if (dup) {
        throw new AppError(
          'An employee with this Employee ID already exists',
          409,
          'DUPLICATE_EMPLOYEE_ID'
        );
      }
      employee.employeeId = normalizedEmpId;
    }

    if (payload.email !== undefined) {
      const normalizedEmail = normalizeEmail(payload.email);
      const [dupEmp, dupUser] = await Promise.all([
        Employee.findOne({
          _id: { $ne: employee._id },
          email: normalizedEmail,
        }).session(session),
        User.findOne({
          _id: { $ne: employee.user },
          email: normalizedEmail,
        }).session(session),
      ]);
      if (dupEmp || dupUser) {
        throw new AppError(
          'An account or employee with this email already exists',
          409,
          'DUPLICATE_EMAIL'
        );
      }
      employee.email = normalizedEmail;
    }

    if (payload.department !== undefined) {
      await validateDepartmentRef(payload.department, session);
      employee.department = payload.department;
    }

    if (payload.reportingManager !== undefined) {
      employee.reportingManager = payload.reportingManager
        ? await validateReportingManagerRef(
            payload.reportingManager,
            employee._id,
            session
          )
        : null;
    }

    if (payload.firstName !== undefined) {
      employee.firstName = String(payload.firstName).trim();
    }
    if (payload.lastName !== undefined) {
      employee.lastName = String(payload.lastName).trim();
    }
    if (payload.phone !== undefined) {
      employee.phone = String(payload.phone || '').trim();
    }
    if (payload.profileImage !== undefined) {
      employee.profileImage = String(payload.profileImage || '').trim();
    }
    if (payload.designation !== undefined) {
      employee.designation = String(payload.designation).trim();
    }
    if (payload.employmentType !== undefined) {
      employee.employmentType = payload.employmentType;
    }
    if (payload.joiningDate !== undefined) {
      employee.joiningDate = payload.joiningDate;
    }
    if (payload.workloadLimit !== undefined) {
      employee.workloadLimit = Number(payload.workloadLimit);
    }
    if (payload.address !== undefined) {
      employee.address = {
        ...(employee.address?.toObject ? employee.address.toObject() : employee.address),
        ...payload.address,
      };
    }

    await employee.save({ session });

    // Synchronize identity display name and login email on linked User
    const linkedUser = await User.findById(employee.user).session(session);
    if (linkedUser) {
      linkedUser.name = `${employee.firstName} ${employee.lastName}`.trim();
      linkedUser.email = employee.email;
      await linkedUser.save({ session });
    }
  });

  return getEmployeeById({ actor, employeeId });
};

/**
 * Updates employment status and atomically syncs linked User active status & session revocation.
 */
const updateEmployeeStatus = async ({
  actor,
  employeeId,
  employmentStatus,
}) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'Only Admin or HR users can change employment status',
      403,
      'FORBIDDEN'
    );
  }

  await runInTransaction(async (session) => {
    const employee = await Employee.findOne({
      _id: employeeId,
      isDeleted: { $ne: true },
    }).session(session);
    if (!employee) {
      throw new AppError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND');
    }

    const linkedUser = await User.findById(employee.user)
      .select('+tokenVersion')
      .session(session);

    if (
      linkedUser &&
      String(linkedUser._id) === String(actor.id) &&
      employmentStatus !== EMPLOYMENT_STATUS.ACTIVE
    ) {
      throw new AppError(
        'You cannot deactivate or terminate your own account',
        400,
        'CANNOT_DEACTIVATE_SELF'
      );
    }

    if (
      actor.role !== ROLES.ADMIN &&
      linkedUser &&
      linkedUser.role === ROLES.ADMIN
    ) {
      throw new AppError(
        'HR cannot alter the employment status of an Admin user',
        403,
        'PRIVILEGE_ESCALATION'
      );
    }

    if (
      linkedUser &&
      linkedUser.isProtected &&
      employmentStatus !== EMPLOYMENT_STATUS.ACTIVE
    ) {
      throw new AppError(
        'Protected administrator accounts cannot be deactivated',
        403,
        'PROTECTED_ADMIN_ACCOUNT'
      );
    }

    if (
      linkedUser &&
      linkedUser.role === ROLES.ADMIN &&
      employmentStatus !== EMPLOYMENT_STATUS.ACTIVE
    ) {
      const otherActiveAdmins = await User.countDocuments({
        _id: { $ne: linkedUser._id },
        role: ROLES.ADMIN,
        isActive: true,
      }).session(session);
      if (otherActiveAdmins === 0) {
        throw new AppError(
          'Cannot deactivate the last active administrator account',
          409,
          'PROTECTED_ADMIN_ACCOUNT'
        );
      }
    }

    employee.employmentStatus = employmentStatus;
    await employee.save({ session });

    if (linkedUser) {
      const shouldBeActive = employmentStatus === EMPLOYMENT_STATUS.ACTIVE;
      linkedUser.isActive = shouldBeActive;
      if (!shouldBeActive) {
        linkedUser.tokenVersion = (linkedUser.tokenVersion || 0) + 1;
      }
      await linkedUser.save({ session });
    }

    if (employmentStatus !== EMPLOYMENT_STATUS.ACTIVE) {
      await ProjectMember.updateMany(
        { employee: employee._id, isActive: true },
        { $set: { isActive: false } },
        { session }
      );
    }
  });

  return getEmployeeById({ actor, employeeId });
};

/**
 * Safely deletes an unreferenced employee and their linked User account inside a transaction (Admin only).
 */
const deleteEmployee = async ({ actor, employeeId }) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can delete employee records',
      403,
      'FORBIDDEN'
    );
  }

  await runInTransaction(async (session) => {
    const employee = await Employee.findOne({
      _id: employeeId,
      isDeleted: { $ne: true },
    }).session(session);
    if (!employee) {
      throw new AppError('Employee not found', 404, 'EMPLOYEE_NOT_FOUND');
    }

    const linkedUserForDelete = await User.findById(employee.user)
      .select('role isProtected')
      .session(session);

    if (String(employee.user) === String(actor.id)) {
      throw new AppError(
        'Admin cannot delete their own employee profile',
        400,
        'CANNOT_DELETE_SELF'
      );
    }

    if (linkedUserForDelete?.role === ROLES.ADMIN || linkedUserForDelete?.isProtected) {
      throw new AppError(
        'Protected administrator accounts cannot be deleted',
        403,
        'PROTECTED_ADMIN_ACCOUNT'
      );
    }

    const [
      headedDept,
      directReport,
      ownedProject,
      projectMembership,
      linkedTask,
      attendanceRecord,
      leaveRecord,
      commentRecord,
      activityRecord,
    ] = await Promise.all([
      Department.findOne({ departmentHead: employee._id }).session(session),
      Employee.findOne({ reportingManager: employee._id }).session(session),
      Project.exists({ owner: employee._id }).session(session),
      ProjectMember.exists({ employee: employee._id }).session(session),
      Task.exists({
        $or: [{ assignee: employee._id }, { reporter: employee._id }],
      }).session(session),
      Attendance.exists({ employee: employee._id }).session(session),
      LeaveRequest.exists({ employee: employee._id }).session(session),
      Comment.exists({ author: employee._id }).session(session),
      ActivityLog.exists({ actor: employee._id }).session(session),
    ]);

    if (headedDept) {
      throw new AppError(
        `Cannot delete employee while assigned as head of "${headedDept.name}". Reassign department head or deactivate instead.`,
        409,
        'EMPLOYEE_IS_DEPARTMENT_HEAD'
      );
    }

    if (directReport) {
      throw new AppError(
        'Cannot delete employee while other employees report to them. Reassign reporting manager or deactivate instead.',
        409,
        'EMPLOYEE_HAS_DIRECT_REPORTS'
      );
    }

    if (
      ownedProject ||
      projectMembership ||
      linkedTask ||
      attendanceRecord ||
      leaveRecord ||
      commentRecord ||
      activityRecord
    ) {
      throw new AppError(
        'Cannot delete employee with linked projects, tasks, attendance, leaves, or activity history. Deactivate or mark terminated instead.',
        409,
        'EMPLOYEE_HAS_REFERENCES'
      );
    }

    await Employee.deleteOne({ _id: employee._id }).session(session);
    await User.deleteOne({ _id: employee.user }).session(session);
  });

  return { deleted: true, id: employeeId };
};

module.exports = {
  projectEmployeeForActor,
  listEmployees,
  getEmployeeById,
  getMyEmployeeProfile,
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
  deleteEmployee,
};
