const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User.model');
const Employee = require('../models/Employee.model');
const Department = require('../models/Department.model');
const ProjectMember = require('../models/ProjectMember.model');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { runInTransaction } = require('../utils/transaction.utils');
const {
  ROLES,
  ROLE_LIST,
  EMPLOYMENT_STATUS,
} = require('../config/constants');
const {
  signAccessToken,
  verifyAccessToken,
  generateCsrfToken,
} = require('../utils/jwt.utils');

const BCRYPT_SALT_ROUNDS = env.isTest ? 10 : 12;

// Precomputed valid bcrypt hash used for constant-time work when an email is unknown
const DUMMY_BCRYPT_HASH =
  '$2a$10$CwTycUXWue0Thq9StjUM0uJ8h7Z3i8e/4gA2C4uI4iK3X0H7xS3xK';

const normalizeEmail = (email) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

const executeLeanQuery = (query, selectFields = null) => {
  let cursor = query;
  if (selectFields && cursor && typeof cursor.select === 'function') {
    cursor = cursor.select(selectFields);
  }
  if (cursor && typeof cursor.lean === 'function') {
    cursor = cursor.lean();
  }
  return cursor;
};

const sanitizeUser = (user) => {
  if (!user) return null;

  let base;
  if (typeof user.toSafeObject === 'function') {
    base = user.toSafeObject();
  } else {
    base = {
      id: user._id ? user._id.toString() : user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      employee: user.employee ? user.employee.toString() : null,
      isActive: user.isActive,
      mustChangePassword: Boolean(user.mustChangePassword),
      isProtected: Boolean(user.isProtected),
      isDeleted: Boolean(user.isDeleted),
      lastLoginAt: user.lastLoginAt || null,
      createdAt: user.createdAt || null,
      updatedAt: user.updatedAt || null,
    };
  }

  if (user.employee && typeof user.employee === 'object' && user.employee._id) {
    base.employee = user.employee._id.toString();
    base.employeeProfile = {
      id: user.employee._id.toString(),
      employeeId: user.employee.employeeId,
      designation: user.employee.designation,
      employmentStatus: user.employee.employmentStatus,
      department:
        user.employee.department &&
        typeof user.employee.department === 'object' &&
        user.employee.department._id
          ? {
              id: user.employee.department._id.toString(),
              name: user.employee.department.name,
              code: user.employee.department.code,
            }
          : user.employee.department
          ? { id: user.employee.department.toString() }
          : null,
      reportingManager: user.employee.reportingManager
        ? typeof user.employee.reportingManager === 'object' &&
          user.employee.reportingManager._id
          ? {
              id: user.employee.reportingManager._id.toString(),
              employeeId: user.employee.reportingManager.employeeId,
              fullName: `${user.employee.reportingManager.firstName || ''} ${
                user.employee.reportingManager.lastName || ''
              }`.trim(),
            }
          : { id: user.employee.reportingManager.toString() }
        : null,
    };
  }

  return base;
};

/**
 * Validates plaintext password strength and hashes it using bcrypt.
 */
const hashPassword = async (plainPassword) => {
  if (typeof plainPassword !== 'string' || plainPassword.length < 8) {
    throw new AppError(
      'Password must be at least 8 characters long',
      400,
      'WEAK_PASSWORD'
    );
  }
  if (plainPassword.length > 128) {
    throw new AppError(
      'Password cannot exceed 128 characters',
      400,
      'INVALID_PASSWORD'
    );
  }
  return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS);
};

/**
 * Authenticates a user by email and password, checks active status,
 * updates lastLoginAt, and issues a signed JWT plus CSRF token.
 */
const loginUser = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || typeof password !== 'string' || !password) {
    throw new AppError(
      'Email and password are required',
      400,
      'MISSING_CREDENTIALS'
    );
  }

  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash +tokenVersion'
  );

  if (!user || user.isDeleted) {
    // Perform dummy bcrypt compare to avoid timing-based account enumeration
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError(
      'Invalid email or password',
      401,
      'INVALID_CREDENTIALS'
    );
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new AppError(
      'Invalid email or password',
      401,
      'INVALID_CREDENTIALS'
    );
  }

  if (!user.isActive) {
    throw new AppError(
      'Account is inactive. Please contact an administrator.',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  user.lastLoginAt = new Date();
  await user.save();

  const accessToken = signAccessToken({
    userId: user._id,
    role: user.role,
    tokenVersion: user.tokenVersion || 0,
  });
  const csrfToken = generateCsrfToken();

  return {
    user: sanitizeUser(user),
    accessToken,
    csrfToken,
  };
};

/**
 * Invalidates active JWT sessions for the user by incrementing tokenVersion.
 */
const logoutUser = async (userId) => {
  if (!userId) {
    return { revoked: false };
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { tokenVersion: 1 } },
    { new: true }
  );

  return { revoked: Boolean(updated) };
};

/**
 * Loads the currently authenticated active user without passwordHash.
 */
const getCurrentUser = async (userId) => {
  if (!userId) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const user = await executeLeanQuery(
    User.findById(userId),
    'name email role employee isActive mustChangePassword isProtected isDeleted passwordChangedAt lastLoginAt createdAt updatedAt'
  );
  if (!user || user.isDeleted) {
    throw new AppError('Authenticated user not found', 401, 'UNAUTHORIZED');
  }

  if (!user.isActive) {
    throw new AppError(
      'Account is inactive. Please contact an administrator.',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  return sanitizeUser(user);
};

/**
 * Verifies a JWT and ensures the corresponding user is active and session tokenVersion matches.
 */
const verifyUserSessionFromToken = async (token) => {
  const decoded = verifyAccessToken(token);

  const user = await executeLeanQuery(
    User.findById(decoded.sub),
    'name email role employee isActive mustChangePassword isProtected isDeleted passwordChangedAt lastLoginAt createdAt updatedAt +tokenVersion'
  );
  if (!user || user.isDeleted) {
    throw new AppError('Authenticated user not found', 401, 'UNAUTHORIZED');
  }

  if (!user.isActive) {
    throw new AppError(
      'Account is inactive. Please contact an administrator.',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  const currentVersion = user.tokenVersion || 0;
  if (typeof decoded.tv !== 'number' || decoded.tv !== currentVersion) {
    throw new AppError(
      'Session is no longer valid. Please log in again.',
      401,
      'SESSION_REVOKED'
    );
  }

  if (user.passwordChangedAt && decoded.iat) {
    const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1000);
    if (decoded.iat < changedAtSec) {
      throw new AppError(
        'Password was changed recently. Please log in again.',
        401,
        'SESSION_REVOKED'
      );
    }
  }

  return sanitizeUser(user);
};

/**
 * Creates a new user account on behalf of an authorized Admin or HR actor.
 * Public self-registration is disabled; newly created accounts default to 'employee'.
 * Only Admin may assign a non-employee role; HR attempts to assign elevated roles are rejected.
 */
const splitFullName = (fullName) => {
  const clean = typeof fullName === 'string' ? fullName.trim().replace(/\s+/g, ' ') : '';
  if (!clean) return { firstName: '', lastName: '' };
  const parts = clean.split(' ');
  const firstName = parts[0];
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : 'User';
  return { firstName, lastName };
};

/**
 * Creates a new user account on behalf of an authorized Admin or HR actor.
 * Supports full unified User + Employee provisioning when department/designation are provided,
 * and blocks non-Admin privilege escalation cleanly.
 */
const createUser = async ({
  actor,
  name,
  firstName,
  lastName,
  email,
  password,
  role,
  employeeId = null,
  isActive = true,
  mustChangePassword = true,
}) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'Only Admin or HR users can create accounts',
      403,
      'FORBIDDEN'
    );
  }

  const normalizedEmail = normalizeEmail(email);
  const derivedNames =
    firstName && lastName
      ? { firstName: String(firstName).trim(), lastName: String(lastName).trim() }
      : splitFullName(name);
  const resolvedFullName =
    name && String(name).trim()
      ? String(name).trim()
      : `${derivedNames.firstName} ${derivedNames.lastName}`.trim();

  if (!resolvedFullName || resolvedFullName.length < 2) {
    throw new AppError(
      'Name must be at least 2 characters',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!normalizedEmail) {
    throw new AppError('Valid email is required', 400, 'VALIDATION_ERROR');
  }

  // Enforce default Employee role and block unauthorized role escalation
  let assignedRole = ROLES.EMPLOYEE;
  if (role !== undefined && role !== null && role !== '') {
    const normalizedRole = String(role).trim().toLowerCase();
    if (!ROLE_LIST.includes(normalizedRole)) {
      throw new AppError('Invalid role specified', 400, 'INVALID_ROLE');
    }
    if (actor.role !== ROLES.ADMIN && normalizedRole !== ROLES.EMPLOYEE) {
      throw new AppError(
        'HR cannot assign elevated roles; new accounts receive the employee role by default',
        403,
        'PRIVILEGE_ESCALATION'
      );
    }
    assignedRole = normalizedRole;
  }

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError(
      'An account with this email already exists',
      409,
      'DUPLICATE_EMAIL'
    );
  }

  const passwordHash = await hashPassword(password);

  const user = await User.create({
    name: resolvedFullName,
    email: normalizedEmail,
    passwordHash,
    role: assignedRole,
    employee: employeeId || null,
    isActive: typeof isActive === 'boolean' ? isActive : true,
    mustChangePassword:
      mustChangePassword !== undefined ? Boolean(mustChangePassword) : true,
  });

  return sanitizeUser(user);
};

/**
 * Provisions either a full User + Employee record (when department/designation are provided)
 * or a standalone User record while preserving role and transaction guarantees.
 */
const provisionUserAccount = async ({
  actor,
  name,
  firstName,
  lastName,
  email,
  password,
  role,
  employeeId = null,
  department,
  designation,
  reportingManager,
  joiningDate,
  employmentType,
  isActive,
}) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'Only Admin or HR users can create accounts',
      403,
      'FORBIDDEN'
    );
  }

  const hasEmployeeFields = Boolean(department || designation);
  if (!hasEmployeeFields) {
    const user = await createUser({
      actor,
      name,
      firstName,
      lastName,
      email,
      password,
      role,
      employeeId,
      isActive,
      mustChangePassword: true,
    });
    return { user, employee: null };
  }

  if (!department || !designation) {
    throw new AppError(
      'Department and designation are both required when provisioning an employee profile',
      400,
      'VALIDATION_ERROR'
    );
  }

  const derivedNames =
    firstName && lastName
      ? { firstName: String(firstName).trim(), lastName: String(lastName).trim() }
      : splitFullName(name);

  if (!derivedNames.firstName || !derivedNames.lastName) {
    throw new AppError(
      'Full name must be at least 2 characters',
      400,
      'VALIDATION_ERROR'
    );
  }

  // Lazy require avoids circular import between auth.service and employee.service
  const { createEmployee } = require('./employee.service');
  const createdEmployee = await createEmployee({
    actor,
    payload: {
      employeeId: employeeId || undefined,
      firstName: derivedNames.firstName,
      lastName: derivedNames.lastName,
      email,
      password,
      role,
      department,
      designation,
      reportingManager: reportingManager || null,
      joiningDate: joiningDate || undefined,
      employmentType: employmentType || 'full_time',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    },
  });

  const userDoc = await User.findById(
    createdEmployee.user?.id || createdEmployee.user
  ).populate({
    path: 'employee',
    select: 'employeeId designation department reportingManager employmentStatus',
    populate: [
      { path: 'department', select: 'name code' },
      { path: 'reportingManager', select: 'employeeId firstName lastName' },
    ],
  });

  return {
    user: sanitizeUser(userDoc),
    employee: createdEmployee,
  };
};

/**
 * Allows an Admin to update another user's role and immediately revokes stale sessions.
 */
const updateUserRole = async ({ actor, targetUserId, role }) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can change user roles',
      403,
      'FORBIDDEN'
    );
  }

  const normalizedRole =
    typeof role === 'string' ? role.trim().toLowerCase() : '';
  if (!ROLE_LIST.includes(normalizedRole)) {
    throw new AppError('Invalid role specified', 400, 'INVALID_ROLE');
  }

  if (String(actor.id) === String(targetUserId) && normalizedRole !== ROLES.ADMIN) {
    throw new AppError(
      'Admin cannot demote their own role',
      400,
      'CANNOT_DEMOTE_SELF'
    );
  }

  const targetUser = await User.findById(targetUserId).select('+tokenVersion');
  if (!targetUser || targetUser.isDeleted) {
    throw new AppError('Target user not found', 404, 'USER_NOT_FOUND');
  }

  if (targetUser.isProtected && normalizedRole !== ROLES.ADMIN) {
    throw new AppError(
      'Protected administrator accounts cannot be demoted',
      403,
      'PROTECTED_ADMIN_ACCOUNT'
    );
  }

  if (targetUser.role === ROLES.ADMIN && normalizedRole !== ROLES.ADMIN) {
    const otherActiveAdmins = await User.countDocuments({
      _id: { $ne: targetUser._id },
      role: ROLES.ADMIN,
      isActive: true,
      isDeleted: { $ne: true },
    });
    if (otherActiveAdmins === 0) {
      throw new AppError(
        'Cannot demote the last active administrator account',
        409,
        'PROTECTED_ADMIN_ACCOUNT'
      );
    }
  }

  targetUser.role = normalizedRole;
  targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  await targetUser.save();

  return sanitizeUser(targetUser);
};

/**
 * Lists users with pagination, search, department, and role/status filtering (Admin and HR only).
 */
const listUsers = async ({
  actor,
  page = 1,
  limit = 10,
  search = '',
  role = '',
  department = '',
  isActive,
}) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'Only Admin or HR users can view user accounts',
      403,
      'FORBIDDEN'
    );
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const filter = { isDeleted: { $ne: true } };

  const trimmedSearch =
    search && typeof search === 'string' && search.trim() ? search.trim() : '';

  const [deptEmployees, matchingEmployees] = await Promise.all([
    department
      ? Employee.find({
          department,
          isDeleted: { $ne: true },
        })
          .select('_id')
          .lean()
      : Promise.resolve(null),
    trimmedSearch
      ? (() => {
          const escaped = trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const regex = new RegExp(escaped, 'i');
          return Employee.find({
            isDeleted: { $ne: true },
            $or: [{ employeeId: regex }, { designation: regex }],
          })
            .select('_id')
            .lean();
        })()
      : Promise.resolve(null),
  ]);

  if (deptEmployees) {
    filter.employee = { $in: deptEmployees.map((e) => e._id) };
  }

  if (trimmedSearch) {
    const escaped = trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchedEmpIds = (matchingEmployees || []).map((e) => e._id);

    filter.$or = [
      { name: regex },
      { email: regex },
      ...(matchedEmpIds.length > 0 ? [{ employee: { $in: matchedEmpIds } }] : []),
    ];
  }

  if (role && ROLE_LIST.includes(String(role).trim().toLowerCase())) {
    filter.role = String(role).trim().toLowerCase();
  }

  if (isActive === 'true' || isActive === true) {
    filter.isActive = true;
  } else if (isActive === 'false' || isActive === false) {
    filter.isActive = false;
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate({
        path: 'employee',
        select:
          'employeeId designation department reportingManager employmentStatus',
        populate: [
          { path: 'department', select: 'name code' },
          { path: 'reportingManager', select: 'employeeId firstName lastName' },
        ],
      })
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(sanitizeUser),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

/**
 * Fetches a user record by ID with resource-level authorization (Admin, HR, or self).
 */
const getUserById = async ({ actor, targetUserId }) => {
  if (!actor) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const isPrivileged = [ROLES.ADMIN, ROLES.HR].includes(actor.role);
  const isSelf = String(actor.id) === String(targetUserId);

  if (!isPrivileged && !isSelf) {
    throw new AppError(
      'You do not have permission to view this user',
      403,
      'FORBIDDEN'
    );
  }

  const user = await executeLeanQuery(
    User.findById(targetUserId),
    'name email role employee isActive mustChangePassword isProtected isDeleted passwordChangedAt lastLoginAt createdAt updatedAt'
  );
  if (!user || user.isDeleted) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  return sanitizeUser(user);
};

/**
 * Allows Admin to activate or deactivate an account and revokes active sessions on deactivation.
 */
const updateUserStatus = async ({ actor, targetUserId, isActive }) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can change account active status',
      403,
      'FORBIDDEN'
    );
  }

  if (typeof isActive !== 'boolean') {
    throw new AppError(
      'isActive must be a boolean',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (String(actor.id) === String(targetUserId) && isActive === false) {
    throw new AppError(
      'Admin cannot deactivate their own account',
      400,
      'CANNOT_DEACTIVATE_SELF'
    );
  }

  const targetUser = await User.findById(targetUserId).select('+tokenVersion');
  if (!targetUser || targetUser.isDeleted) {
    throw new AppError('Target user not found', 404, 'USER_NOT_FOUND');
  }

  if (targetUser.isProtected && isActive === false) {
    throw new AppError(
      'Protected administrator accounts cannot be deactivated',
      403,
      'PROTECTED_ADMIN_ACCOUNT'
    );
  }

  if (targetUser.role === ROLES.ADMIN && isActive === false) {
    const otherActiveAdmins = await User.countDocuments({
      _id: { $ne: targetUser._id },
      role: ROLES.ADMIN,
      isActive: true,
      isDeleted: { $ne: true },
    });
    if (otherActiveAdmins === 0) {
      throw new AppError(
        'Cannot deactivate the last active administrator account',
        409,
        'PROTECTED_ADMIN_ACCOUNT'
      );
    }
  }

  targetUser.isActive = isActive;
  if (!isActive) {
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  }
  await targetUser.save();

  if (targetUser.employee) {
    await Employee.findByIdAndUpdate(targetUser.employee, {
      $set: {
        employmentStatus: isActive
          ? 'active'
          : 'inactive',
      },
    });
  }

  return sanitizeUser(targetUser);
};

/**
 * Soft-deletes a user profile and marks any linked Employee terminated while preserving historical audit references.
 * Protects primary protected Admin, self-deletion, and the last active Administrator.
 */
const deleteUserProfile = async ({ actor, targetUserId }) => {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new AppError(
      'Only Admin users can delete user accounts',
      403,
      'FORBIDDEN'
    );
  }

  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID format', 400, 'INVALID_ID');
  }

  if (String(actor.id) === String(targetUserId)) {
    throw new AppError(
      'Admin cannot delete their own account',
      400,
      'CANNOT_DELETE_SELF'
    );
  }

  return runInTransaction(async (session) => {
    const targetUser = await User.findOne({
      _id: targetUserId,
      isDeleted: { $ne: true },
    })
      .select('+tokenVersion')
      .session(session);

    if (!targetUser) {
      throw new AppError('Target user not found', 404, 'USER_NOT_FOUND');
    }

    if (targetUser.isProtected) {
      throw new AppError(
        'Protected administrator accounts cannot be deleted',
        403,
        'PROTECTED_ADMIN_ACCOUNT'
      );
    }

    if (targetUser.role === ROLES.ADMIN) {
      const otherActiveAdmins = await User.countDocuments({
        _id: { $ne: targetUser._id },
        role: ROLES.ADMIN,
        isActive: true,
        isDeleted: { $ne: true },
      }).session(session);
      if (otherActiveAdmins === 0) {
        throw new AppError(
          'Cannot delete the last active administrator account',
          409,
          'PROTECTED_ADMIN_ACCOUNT'
        );
      }
    }

    const now = new Date();
    targetUser.isDeleted = true;
    targetUser.deletedAt = now;
    targetUser.deletedBy = actor.id;
    targetUser.isActive = false;
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
    await targetUser.save({ session });

    let linkedEmployeeId = null;
    const employeeDoc = targetUser.employee
      ? await Employee.findById(targetUser.employee).session(session)
      : await Employee.findOne({ user: targetUser._id }).session(session);

    if (employeeDoc) {
      linkedEmployeeId = employeeDoc._id.toString();
      employeeDoc.isDeleted = true;
      employeeDoc.deletedAt = now;
      employeeDoc.employmentStatus = EMPLOYMENT_STATUS.TERMINATED;
      await employeeDoc.save({ session });

      await Promise.all([
        ProjectMember.updateMany(
          { employee: employeeDoc._id, isActive: true },
          { $set: { isActive: false } },
          { session }
        ),
        Department.updateMany(
          { departmentHead: employeeDoc._id },
          { $set: { departmentHead: null } },
          { session }
        ),
        Employee.updateMany(
          { reportingManager: employeeDoc._id },
          { $set: { reportingManager: null } },
          { session }
        ),
      ]);
    }

    return {
      deleted: true,
      softDeleted: true,
      id: targetUser._id.toString(),
      employeeId: linkedEmployeeId,
    };
  });
};

/**
 * Verifies the caller's current password, validates & hashes the new password with bcrypt,
 * increments tokenVersion + updates passwordChangedAt to invalidate all prior sessions,
 * and returns a fresh access token & CSRF token for the active session.
 */
const changePassword = async ({
  actor,
  currentPassword,
  newPassword,
  confirmPassword,
}) => {
  if (!actor || !actor.id) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new AppError(
      'Current password is required',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (typeof confirmPassword !== 'string' || newPassword !== confirmPassword) {
    throw new AppError(
      'New password and confirmation do not match',
      400,
      'PASSWORD_MISMATCH'
    );
  }

  if (newPassword === currentPassword) {
    throw new AppError(
      'New password must be different from your current password',
      400,
      'SAME_PASSWORD'
    );
  }

  const user = await User.findById(actor.id).select(
    '+passwordHash +tokenVersion'
  );
  if (!user) {
    throw new AppError('Authenticated user not found', 401, 'UNAUTHORIZED');
  }

  if (!user.isActive) {
    throw new AppError(
      'Account is inactive. Please contact an administrator.',
      403,
      'ACCOUNT_INACTIVE'
    );
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw new AppError(
      'Current password is incorrect',
      400,
      'INVALID_CURRENT_PASSWORD'
    );
  }

  const newHash = await hashPassword(newPassword);
  user.passwordHash = newHash;
  user.passwordChangedAt = new Date();
  user.mustChangePassword = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const accessToken = signAccessToken({
    userId: user._id,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });
  const csrfToken = generateCsrfToken();

  return {
    user: sanitizeUser(user),
    passwordChangedAt: user.passwordChangedAt,
    accessToken,
    csrfToken,
  };
};

module.exports = {
  BCRYPT_SALT_ROUNDS,
  normalizeEmail,
  sanitizeUser,
  hashPassword,
  loginUser,
  logoutUser,
  getCurrentUser,
  verifyUserSessionFromToken,
  createUser,
  provisionUserAccount,
  updateUserRole,
  listUsers,
  getUserById,
  updateUserStatus,
  deleteUserProfile,
  changePassword,
};
