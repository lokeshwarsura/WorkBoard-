const { param, query } = require('express-validator');

const notificationIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid notification ID format'),
];

const listNotificationsQueryValidator = [
  query('page')
    .optional({ values: 'falsy' })
    .isInt({ min: 1 })
    .withMessage('page must be a positive integer'),
  query('limit')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 50 })
    .withMessage('limit must be between 1 and 50'),
  query('unreadOnly')
    .optional({ values: 'falsy' })
    .isIn(['true', 'false'])
    .withMessage('unreadOnly must be true or false'),
];

module.exports = {
  notificationIdParamValidator,
  listNotificationsQueryValidator,
};
