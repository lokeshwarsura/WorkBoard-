const express = require('express');
const leaveController = require('../controllers/leave.controller');
const { authenticate, csrfProtection } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  leaveIdParamValidator,
  applyLeaveValidator,
  reviewLeaveValidator,
  leaveBalancesQueryValidator,
  leaveListQueryValidator,
} = require('../validators/leave.validator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);

// Self-service and balance endpoints (registered before /:id)
router.get(
  '/balances',
  leaveBalancesQueryValidator,
  validateRequest,
  leaveController.getLeaveBalances
);

router.get(
  '/my',
  leaveListQueryValidator,
  validateRequest,
  leaveController.getMyLeaves
);

router.get(
  '/me',
  leaveListQueryValidator,
  validateRequest,
  leaveController.getMyLeaves
);

router.post(
  '/',
  csrfProtection,
  applyLeaveValidator,
  validateRequest,
  leaveController.applyLeave
);

// Management / HR / Admin leave listing & approvals
router.get(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER),
  leaveListQueryValidator,
  validateRequest,
  leaveController.listLeaves
);

router.get(
  '/:id',
  leaveIdParamValidator,
  validateRequest,
  leaveController.getLeaveById
);

router.patch(
  '/:id/approve',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER),
  reviewLeaveValidator,
  validateRequest,
  leaveController.approveLeave
);

router.patch(
  '/:id/reject',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER),
  reviewLeaveValidator,
  validateRequest,
  leaveController.rejectLeave
);

router.patch(
  '/:id/cancel',
  csrfProtection,
  leaveIdParamValidator,
  validateRequest,
  leaveController.cancelLeave
);

module.exports = router;
