const express = require('express');
const attendanceController = require('../controllers/attendance.controller');
const { authenticate, csrfProtection } = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  attendanceIdParamValidator,
  checkInOutValidator,
  attendanceListQueryValidator,
} = require('../validators/attendance.validator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate);

// Self-service attendance endpoints (registered before /:id)
router.post(
  '/check-in',
  csrfProtection,
  checkInOutValidator,
  validateRequest,
  attendanceController.checkIn
);

router.post(
  '/check-out',
  csrfProtection,
  checkInOutValidator,
  validateRequest,
  attendanceController.checkOut
);

router.get('/me/today', attendanceController.getMyTodayAttendance);

router.get(
  '/me',
  attendanceListQueryValidator,
  validateRequest,
  attendanceController.getMyAttendance
);

// Management / HR / Admin attendance overview
router.get(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER),
  attendanceListQueryValidator,
  validateRequest,
  attendanceController.listAttendance
);

router.get(
  '/:id',
  attendanceIdParamValidator,
  validateRequest,
  attendanceController.getAttendanceById
);

module.exports = router;
