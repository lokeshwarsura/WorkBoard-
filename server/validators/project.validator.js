const { body, param, query } = require('express-validator');
const {
  PROJECT_STATUS,
  PROJECT_PRIORITIES,
  PROJECT_MEMBER_ROLES,
} = require('../config/constants');

const PROJECT_STATUS_LIST = Object.values(PROJECT_STATUS);
const PROJECT_CODE_REGEX = /^[A-Z0-9_-]{2,20}$/;

const projectIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid project ID format'),
];

const removeMemberParamValidator = [
  ...projectIdParamValidator,
  param('employeeId').isMongoId().withMessage('Invalid employee ID format'),
];

const listProjectsQueryValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(PROJECT_STATUS_LIST)
    .withMessage(`status must be one of: ${PROJECT_STATUS_LIST.join(', ')}`),
  query('priority')
    .optional({ values: 'falsy' })
    .isIn(PROJECT_PRIORITIES)
    .withMessage(`priority must be one of: ${PROJECT_PRIORITIES.join(', ')}`),
  query('department')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department filter ID'),
];

const createProjectValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Project name is required')
    .isLength({ min: 2, max: 120 })
    .withMessage('Project name must be between 2 and 120 characters'),
  body('projectCode')
    .trim()
    .toUpperCase()
    .notEmpty()
    .withMessage('Project code is required')
    .matches(PROJECT_CODE_REGEX)
    .withMessage('Project code must be 2–20 characters (A-Z, 0-9, _ or -)'),
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .isLength({ max: 3000 })
    .withMessage('Description cannot exceed 3000 characters'),
  body('department')
    .notEmpty()
    .withMessage('Department is required')
    .isMongoId()
    .withMessage('Invalid department ID'),
  body('owner')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid owner employee ID'),
  body('startDate')
    .notEmpty()
    .withMessage('Start date is required')
    .isISO8601()
    .withMessage('Start date must be a valid ISO date'),
  body('endDate')
    .notEmpty()
    .withMessage('End date is required')
    .isISO8601()
    .withMessage('End date must be a valid ISO date'),
  body('status')
    .optional({ values: 'falsy' })
    .isIn(PROJECT_STATUS_LIST)
    .withMessage(`Status must be one of: ${PROJECT_STATUS_LIST.join(', ')}`),
  body('priority')
    .optional({ values: 'falsy' })
    .isIn(PROJECT_PRIORITIES)
    .withMessage(`Priority must be one of: ${PROJECT_PRIORITIES.join(', ')}`),
];

const updateProjectValidator = [
  ...projectIdParamValidator,
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Project name cannot be empty')
    .isLength({ min: 2, max: 120 })
    .withMessage('Project name must be between 2 and 120 characters'),
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .isLength({ max: 3000 })
    .withMessage('Description cannot exceed 3000 characters'),
  body('department')
    .optional()
    .isMongoId()
    .withMessage('Invalid department ID'),
  body('owner')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid owner employee ID'),
  body('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid ISO date'),
  body('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid ISO date'),
  body('priority')
    .optional()
    .isIn(PROJECT_PRIORITIES)
    .withMessage(`Priority must be one of: ${PROJECT_PRIORITIES.join(', ')}`),
];

const updateProjectStatusValidator = [
  ...projectIdParamValidator,
  body('status')
    .notEmpty()
    .withMessage('Project status is required')
    .isString()
    .trim()
    .toLowerCase()
    .isIn(PROJECT_STATUS_LIST)
    .withMessage(`Status must be one of: ${PROJECT_STATUS_LIST.join(', ')}`),
];

const addProjectMemberValidator = [
  ...projectIdParamValidator,
  body('employee')
    .notEmpty()
    .withMessage('Employee ID is required')
    .isMongoId()
    .withMessage('Invalid employee ID format'),
  body('role')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .toLowerCase()
    .isIn(PROJECT_MEMBER_ROLES)
    .withMessage(`Role must be one of: ${PROJECT_MEMBER_ROLES.join(', ')}`),
];

const assigneeInsightsQueryValidator = [
  ...projectIdParamValidator,
  query('employeeId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid employee ID format'),
  query('dueDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('dueDate must be a valid ISO date'),
];

module.exports = {
  projectIdParamValidator,
  removeMemberParamValidator,
  listProjectsQueryValidator,
  createProjectValidator,
  updateProjectValidator,
  updateProjectStatusValidator,
  addProjectMemberValidator,
  assigneeInsightsQueryValidator,
};
