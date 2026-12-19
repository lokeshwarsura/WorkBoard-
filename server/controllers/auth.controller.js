const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const authService = require('../services/auth.service');
const settingsService = require('../services/settings.service');
const {
  setAuthCookies,
  clearAuthCookies,
  generateCsrfToken,
  buildCsrfCookieOptions,
} = require('../utils/jwt.utils');

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { user, accessToken, csrfToken } = await authService.loginUser({
    email,
    password,
  });

  setAuthCookies(res, { accessToken, csrfToken });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: {
      user,
      csrfToken,
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logoutUser(req.user.id);
  clearAuthCookies(res);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
    data: { loggedOut: true },
  });
});

const getMe = asyncHandler(async (req, res) => {
  const user = req.user || (await authService.getCurrentUser(req.user?.id));

  let csrfToken = req.cookies?.[env.CSRF_COOKIE_NAME];
  if (!csrfToken) {
    csrfToken = generateCsrfToken();
    res.cookie(env.CSRF_COOKIE_NAME, csrfToken, buildCsrfCookieOptions());
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Current user retrieved',
    data: {
      user,
      csrfToken,
    },
  });
});

const createUser = asyncHandler(async (req, res) => {
  const created = await authService.provisionUserAccount({
    actor: req.user,
    name: req.body.name,
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    email: req.body.email,
    password: req.body.password,
    role: req.body.role,
    employeeId: req.body.employeeId,
    department: req.body.department,
    designation: req.body.designation,
    reportingManager: req.body.reportingManager,
    joiningDate: req.body.joiningDate,
    employmentType: req.body.employmentType,
    isActive: req.body.isActive,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: created.employee
      ? 'User account and linked employee profile created successfully'
      : 'User account created successfully',
    data: created.employee
      ? { user: created.user, employee: created.employee }
      : { user: created.user },
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const result = await authService.listUsers({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    role: req.query.role,
    department: req.query.department,
    isActive: req.query.isActive,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Users retrieved successfully',
    data: result.users,
    meta: result.meta,
  });
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await authService.getUserById({
    actor: req.user,
    targetUserId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User retrieved successfully',
    data: { user },
  });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const user = await authService.updateUserRole({
    actor: req.user,
    targetUserId: req.params.id,
    role: req.body.role,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User role updated successfully',
    data: { user },
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await authService.updateUserStatus({
    actor: req.user,
    targetUserId: req.params.id,
    isActive: req.body.isActive,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User account status updated successfully',
    data: { user },
  });
});

const deleteUser = asyncHandler(async (req, res) => {
  const result = await authService.deleteUserProfile({
    actor: req.user,
    targetUserId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'User profile deleted successfully',
    data: result,
  });
});

const getSettings = asyncHandler(async (req, res) => {
  const settings = await settingsService.getAccountSettings({
    actor: req.user,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Account settings retrieved successfully',
    data: settings,
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const settings = await settingsService.updateAccountProfile({
    actor: req.user,
    payload: req.body,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile settings updated successfully',
    data: settings,
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { user, passwordChangedAt, accessToken, csrfToken } =
    await authService.changePassword({
      actor: req.user,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
      confirmPassword: req.body.confirmPassword,
    });

  // Rotate HTTP-only JWT cookie + CSRF cookie for current session while invalidating prior tokens
  setAuthCookies(res, { accessToken, csrfToken });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password updated successfully. Other active sessions have been revoked.',
    data: {
      user,
      passwordChangedAt,
      csrfToken,
      sessionsRevoked: true,
    },
  });
});

module.exports = {
  login,
  logout,
  getMe,
  createUser,
  listUsers,
  getUserById,
  updateUserRole,
  updateUserStatus,
  deleteUser,
  getSettings,
  updateProfile,
  changePassword,
};
