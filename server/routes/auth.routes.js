const express = require('express');
const { ROLES } = require('../config/constants');
const authController = require('../controllers/auth.controller');
const { authLimiter } = require('../middleware/rateLimit.middleware');
const {
  authenticate,
  csrfProtection,
} = require('../middleware/auth.middleware');
const {
  authorizeRoles,
  authorizeSelfOrRoles,
} = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  loginValidator,
  createUserValidator,
  userIdParamValidator,
  updateRoleValidator,
  updateStatusValidator,
} = require('../validators/auth.validator');

const router = express.Router();

// Public login (no public self-registration per WorkBoard policy)
router.post(
  '/login',
  authLimiter,
  loginValidator,
  validateRequest,
  authController.login
);

// Protected session lifecycle
router.post('/logout', authenticate, csrfProtection, authController.logout);
router.get('/me', authenticate, authController.getMe);

// Privileged user provisioning & RBAC management
router.get(
  '/users',
  authenticate,
  authorizeRoles(ROLES.ADMIN, ROLES.HR),
  authController.listUsers
);

router.post(
  '/users',
  authenticate,
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR),
  createUserValidator,
  validateRequest,
  authController.createUser
);

router.get(
  '/users/:id',
  authenticate,
  userIdParamValidator,
  validateRequest,
  authorizeSelfOrRoles('id', ROLES.ADMIN, ROLES.HR),
  authController.getUserById
);

router.patch(
  '/users/:id/role',
  authenticate,
  csrfProtection,
  authorizeRoles(ROLES.ADMIN),
  updateRoleValidator,
  validateRequest,
  authController.updateUserRole
);

router.patch(
  '/users/:id/status',
  authenticate,
  csrfProtection,
  authorizeRoles(ROLES.ADMIN),
  updateStatusValidator,
  validateRequest,
  authController.updateUserStatus
);

module.exports = router;
