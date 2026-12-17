const { query } = require('express-validator');
const { isValidWorkDate } = require('../utils/timezone');

const dateRangeQueryValidator = [
  query('startDate')
    .optional({ values: 'falsy' })
    .custom((value) => isValidWorkDate(value))
    .withMessage('startDate must be a valid calendar date in YYYY-MM-DD format'),
  query('endDate')
    .optional({ values: 'falsy' })
    .custom((value) => isValidWorkDate(value))
    .withMessage('endDate must be a valid calendar date in YYYY-MM-DD format'),
];

module.exports = {
  dateRangeQueryValidator,
};
