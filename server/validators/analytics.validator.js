const { query } = require('express-validator');

const WORK_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const dateRangeQueryValidator = [
  query('startDate')
    .optional({ values: 'falsy' })
    .matches(WORK_DATE_REGEX)
    .withMessage('startDate must be in YYYY-MM-DD format'),
  query('endDate')
    .optional({ values: 'falsy' })
    .matches(WORK_DATE_REGEX)
    .withMessage('endDate must be in YYYY-MM-DD format'),
];

module.exports = {
  dateRangeQueryValidator,
};
