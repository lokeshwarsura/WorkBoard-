const { body, param, query } = require('express-validator');
const { ATTENDANCE_STATUS } = require('../config/constants');
const { isValidWorkDate } = require('../utils/timezone');

const ATTENDANCE_STATUS_LIST = Object.values(ATTENDANCE_STATUS);

const attendanceIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid attendance ID format'),
];

const checkInOutValidator = [
  body('notes')
    .optional()
    .isString()
    .withMessage('Notes must be a string')
    .trim()
    .isLength({ max: 500 })
    .withMessage('Notes cannot exceed 500 characters'),
];

const attendanceListQueryValidator = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('startDate')
    .optional({ values: 'falsy' })
    .custom((value) => isValidWorkDate(value))
    .withMessage('startDate must be a valid calendar date in YYYY-MM-DD format'),
  query('endDate')
    .optional({ values: 'falsy' })
    .custom((value) => isValidWorkDate(value))
    .withMessage('endDate must be a valid calendar date in YYYY-MM-DD format'),
  query('status')
    .optional({ values: 'falsy' })
    .isIn(ATTENDANCE_STATUS_LIST)
    .withMessage(`status must be one of: ${ATTENDANCE_STATUS_LIST.join(', ')}`),
  query('employee')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid employee filter ID'),
  query('department')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Invalid department filter ID'),
];

module.exports = {
  attendanceIdParamValidator,
  checkInOutValidator,
  attendanceListQueryValidator,
};
