const bcrypt = require('bcryptjs');
const User = require('../models/User.model');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const { ROLES, ROLE_LIST } = require('../config/constants');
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

const sanitizeUser = (user) => {
  if (!user) return null;
  if (typeof user.toSafeObject === 'function') {
    return user.toSafeObject();
  }

  return {
    id: user._id ? user._id.toString() : user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    employee: user.employee ? user.employee.toString() : null,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  };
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

  if (!user) {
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

  const user = await User.findById(userId);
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

  return sanitizeUser(user);
};

/**
 * Verifies a JWT and ensures the corresponding user is active and session tokenVersion matches.
 */
const verifyUserSessionFromToken = async (token) => {
  const decoded = verifyAccessToken(token);

  const user = await User.findById(decoded.sub).select('+tokenVersion');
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
const createUser = async ({
  actor,
  name,
  email,
  password,
  role,
  employeeId = null,
}) => {
  if (!actor || ![ROLES.ADMIN, ROLES.HR].includes(actor.role)) {
    throw new AppError(
      'Only Admin or HR users can create accounts',
      403,
      'FORBIDDEN'
    );
  }

  const normalizedEmail = normalizeEmail(email);
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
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
      throw new AppError(
        'Invalid role specified',
        400,
        'INVALID_ROLE'
      );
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
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: assignedRole,
    employee: employeeId || null,
    isActive: true,
  });

  return sanitizeUser(user);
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
  if (!targetUser) {
    throw new AppError('Target user not found', 404, 'USER_NOT_FOUND');
  }

  targetUser.role = normalizedRole;
  targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  await targetUser.save();

  return sanitizeUser(targetUser);
};

/**
 * Lists users with pagination, search, and role/status filtering (Admin and HR only).
 */
const listUsers = async ({
  actor,
  page = 1,
  limit = 10,
  search = '',
  role = '',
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
  const filter = {};

  if (search && typeof search === 'string' && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }];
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
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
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

  const user = await User.findById(targetUserId);
  if (!user) {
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
  if (!targetUser) {
    throw new AppError('Target user not found', 404, 'USER_NOT_FOUND');
  }

  targetUser.isActive = isActive;
  if (!isActive) {
    targetUser.tokenVersion = (targetUser.tokenVersion || 0) + 1;
  }
  await targetUser.save();

  return sanitizeUser(targetUser);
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
  updateUserRole,
  listUsers,
  getUserById,
  updateUserStatus,
  changePassword,
};
