const express = require('express');
const { ROLES } = require('../config/constants');
const departmentController = require('../controllers/department.controller');
const {
  authenticate,
  csrfProtection,
} = require('../middleware/auth.middleware');
const { authorizeRoles } = require('../middleware/rbac.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  departmentIdValidator,
  createDepartmentValidator,
  updateDepartmentValidator,
  updateDepartmentStatusValidator,
} = require('../validators/department.validator');

const router = express.Router();

router.use(authenticate);

router.get('/', departmentController.listDepartments);

router.get(
  '/:id',
  departmentIdValidator,
  validateRequest,
  departmentController.getDepartmentById
);

router.post(
  '/',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN),
  createDepartmentValidator,
  validateRequest,
  departmentController.createDepartment
);

router.patch(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN, ROLES.HR),
  updateDepartmentValidator,
  validateRequest,
  departmentController.updateDepartment
);

router.patch(
  '/:id/status',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN),
  updateDepartmentStatusValidator,
  validateRequest,
  departmentController.updateDepartmentStatus
);

router.delete(
  '/:id',
  csrfProtection,
  authorizeRoles(ROLES.ADMIN),
  departmentIdValidator,
  validateRequest,
  departmentController.deleteDepartment
);

module.exports = router;
