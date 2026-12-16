const { body, param } = require('express-validator');

const departmentIdValidator = [
  param('id').isMongoId().withMessage('Invalid department ID format'),
];

const createDepartmentValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Department name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Department name must be between 2 and 100 characters'),
  body('code')
    .trim()
    .toUpperCase()
    .notEmpty()
    .withMessage('Department code is required')
    .matches(/^[A-Z0-9_-]{2,20}$/)
    .withMessage(
      'Department code must be 2–20 characters (A-Z, 0-9, _ or -)'
    ),
  body('description')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('departmentHead')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department head employee ID'),
];

const updateDepartmentValidator = [
  ...departmentIdValidator,
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Department name must be between 2 and 100 characters'),
  body('code')
    .optional()
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9_-]{2,20}$/)
    .withMessage(
      'Department code must be 2–20 characters (A-Z, 0-9, _ or -)'
    ),
  body('description')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters'),
  body('departmentHead')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department head employee ID'),
];

const updateDepartmentStatusValidator = [
  ...departmentIdValidator,
  body('isActive')
    .isBoolean({ strict: true })
    .withMessage('isActive must be a boolean'),
];

module.exports = {
  departmentIdValidator,
  createDepartmentValidator,
  updateDepartmentValidator,
  updateDepartmentStatusValidator,
};
