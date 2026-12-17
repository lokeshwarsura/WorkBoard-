const express = require('express');
const { ROLES } = require('../config/constants');
const employeeController = require('../controllers/employee.controller');
const {
  authenticate,
  csrfProtection,
} = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  employeeIdParamValidator,
  createEmployeeValidator,
  updateEmployeeValidator,
  updateEmployeeStatusValidator,
} = require('../validators/employee.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', employeeController.listEmployees);
router.get('/me', employeeController.getMyEmployeeProfile);

router.get(
  '/:id',
  employeeIdParamValidator,
  validateRequest,
  employeeController.getEmployeeById
);

router.post(
  '/',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER),
  createEmployeeValidator,
  validateRequest,
  employeeController.createEmployee
);

router.patch(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR),
  updateEmployeeValidator,
  validateRequest,
  employeeController.updateEmployee
);

router.patch(
  '/:id/status',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR),
  updateEmployeeStatusValidator,
  validateRequest,
  employeeController.updateEmployeeStatus
);

router.delete(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN),
  employeeIdParamValidator,
  validateRequest,
  employeeController.deleteEmployee
);

module.exports = router;
