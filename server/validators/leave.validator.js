const { body, param, query } = require('express-validator');
const { LEAVE_TYPES, LEAVE_STATUS } = require('../config/constants');

const LEAVE_STATUS_LIST = Object.values(LEAVE_STATUS);

const leaveIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid leave request ID format'),
];

const applyLeaveValidator = [
  body('leaveType')
    .notEmpty()
    .withMessage('Leave type is required')
    .isString()
    .trim()
    .toLowerCase()
    .isIn(LEAVE_TYPES)
    .withMessage(`Leave type must be one of: ${LEAVE_TYPES.join(', ')}`),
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
  body('reason')
    .isString()
    .withMessage('Reason is required')
    .trim()
    .isLength({ min: 3, max: 1000 })
    .withMessage('Reason must be between 3 and 1000 characters'),
];

const reviewLeaveValidator = [
  ...leaveIdParamValidator,
  body('reviewComment')
    .optional()
    .isString()
    .withMessage('Review comment must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Review comment cannot exceed 500 characters'),
];

const leaveBalancesQueryValidator = [
  query('employeeId')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid employee ID format'),
  query('year')
    .optional({ values: 'falsy' })
    .isInt({ min: 2020, max: 2100 })
    .withMessage('Year must be between 2020 and 2100'),
];

const leaveListQueryValidator = [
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
    .isIn(LEAVE_STATUS_LIST)
    .withMessage(`status must be one of: ${LEAVE_STATUS_LIST.join(', ')}`),
  query('leaveType')
    .optional({ values: 'falsy' })
    .isIn(LEAVE_TYPES)
    .withMessage(`leaveType must be one of: ${LEAVE_TYPES.join(', ')}`),
  query('startDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('startDate must be a valid ISO date'),
  query('endDate')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('endDate must be a valid ISO date'),
  query('employee')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid employee filter ID'),
  query('department')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department filter ID'),
  query('scope')
    .optional({ values: 'falsy' })
    .isIn(['approvals', 'oversight'])
    .withMessage('scope must be one of: approvals, oversight'),
];

module.exports = {
  leaveIdParamValidator,
  applyLeaveValidator,
  reviewLeaveValidator,
  leaveBalancesQueryValidator,
  leaveListQueryValidator,
};
