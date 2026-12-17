const { body, param, query } = require('express-validator');
const { TASK_STATUS, TASK_PRIORITIES } = require('../config/constants');

const TASK_STATUS_LIST = Object.values(TASK_STATUS);

const taskIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid task ID format'),
];

const listTasksQueryValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('project')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid project filter ID'),
  query('assignee')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid assignee filter ID'),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(TASK_STATUS_LIST)
    .withMessage(`status must be one of: ${TASK_STATUS_LIST.join(', ')}`),
  query('priority')
    .optional({ values: 'falsy' })
    .isIn(TASK_PRIORITIES)
    .withMessage(`priority must be one of: ${TASK_PRIORITIES.join(', ')}`),
  query('dueBefore')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('dueBefore must be a valid ISO date'),
  query('dueAfter')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('dueAfter must be a valid ISO date'),
];

const createTaskValidator = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Task title is required')
    .isLength({ min: 2, max: 200 })
    .withMessage('Task title must be between 2 and 200 characters'),
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .isLength({ max: 4000 })
    .withMessage('Description cannot exceed 4000 characters'),
  body('project')
    .notEmpty()
    .withMessage('Project reference is required')
    .isMongoId()
    .withMessage('Invalid project ID'),
  body('assignee')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid assignee employee ID'),
  body('priority')
    .optional({ values: 'falsy' })
    .isIn(TASK_PRIORITIES)
    .withMessage(`Priority must be one of: ${TASK_PRIORITIES.join(', ')}`),
  body('status')
    .optional({ values: 'falsy' })
    .isIn(TASK_STATUS_LIST)
    .withMessage(`Status must be one of: ${TASK_STATUS_LIST.join(', ')}`),
  body('dueDate')
    .optional({ nullable: true, values: 'falsy' })
    .isISO8601()
    .withMessage('Due date must be a valid ISO date'),
  body('estimatedHours')
    .optional({ nullable: true })
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Estimated hours must be between 0 and 1000'),
  body('actualHours')
    .optional({ nullable: true })
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Actual hours must be between 0 and 1000'),
  body('tags')
    .optional()
    .isArray({ max: 10 })
    .withMessage('Tags must be an array of at most 10 items'),
];

const updateTaskValidator = [
  ...taskIdParamValidator,
  body('title')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Task title cannot be empty')
    .isLength({ min: 2, max: 200 })
    .withMessage('Task title must be between 2 and 200 characters'),
  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim()
    .isLength({ max: 4000 })
    .withMessage('Description cannot exceed 4000 characters'),
  body('assignee')
    .optional({ nullable: true, values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid assignee employee ID'),
  body('priority')
    .optional()
    .isIn(TASK_PRIORITIES)
    .withMessage(`Priority must be one of: ${TASK_PRIORITIES.join(', ')}`),
  body('status')
    .optional()
    .isIn(TASK_STATUS_LIST)
    .withMessage(`Status must be one of: ${TASK_STATUS_LIST.join(', ')}`),
  body('dueDate')
    .optional({ nullable: true, values: 'falsy' })
    .isISO8601()
    .withMessage('Due date must be a valid ISO date'),
  body('estimatedHours')
    .optional({ nullable: true })
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Estimated hours must be between 0 and 1000'),
  body('actualHours')
    .optional({ nullable: true })
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Actual hours must be between 0 and 1000'),
  body('tags')
    .optional()
    .isArray({ max: 10 })
    .withMessage('Tags must be an array of at most 10 items'),
];

const updateTaskStatusValidator = [
  ...taskIdParamValidator,
  body('status')
    .notEmpty()
    .withMessage('Task status is required')
    .isString()
    .trim()
    .toLowerCase()
    .isIn(TASK_STATUS_LIST)
    .withMessage(`Status must be one of: ${TASK_STATUS_LIST.join(', ')}`),
  body('actualHours')
    .optional({ nullable: true })
    .isFloat({ min: 0, max: 1000 })
    .withMessage('Actual hours must be between 0 and 1000'),
];

const addCommentValidator = [
  ...taskIdParamValidator,
  body('content')
    .isString()
    .withMessage('Comment content is required')
    .trim()
    .notEmpty()
    .withMessage('Comment content cannot be empty')
    .isLength({ max: 2000 })
    .withMessage('Comment content cannot exceed 2000 characters'),
];

module.exports = {
  taskIdParamValidator,
  listTasksQueryValidator,
  createTaskValidator,
  updateTaskValidator,
  updateTaskStatusValidator,
  addCommentValidator,
};
