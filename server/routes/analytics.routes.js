const express = require('express');
const analyticsController = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const { dateRangeQueryValidator } = require('../validators/analytics.validator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);
router.use(authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER));

router.get(
  '/reports',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getReports
);

router.get(
  '/workforce',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getWorkforceAnalytics
);

router.get(
  '/attendance',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getAttendanceAnalytics
);

router.get(
  '/leaves',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getLeaveAnalytics
);

router.get(
  '/projects',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getProjectAnalytics
);

router.get(
  '/workload',
  dateRangeQueryValidator,
  validateRequest,
  analyticsController.getWorkloadAnalytics
);

module.exports = router;
