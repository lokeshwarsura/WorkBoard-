const express = require('express');
const notificationController = require('../controllers/notification.controller');
const { authenticate, csrfProtection } = require('../middleware/auth.middleware');
const { validateRequest } = require('../middleware/validate.middleware');
const {
  notificationIdParamValidator,
  listNotificationsQueryValidator,
} = require('../validators/notification.validator');

const router = express.Router();

router.use(authenticate);

// Specific paths registered before /:id parameter routes
router.get(
  '/',
  listNotificationsQueryValidator,
  validateRequest,
  notificationController.listMyNotifications
);

router.get('/unread-count', notificationController.getUnreadCount);

router.patch(
  '/read-all',
  csrfProtection,
  notificationController.markAllNotificationsRead
);

router.patch(
  '/:id/read',
  csrfProtection,
  notificationIdParamValidator,
  validateRequest,
  notificationController.markNotificationRead
);

router.delete(
  '/:id',
  csrfProtection,
  notificationIdParamValidator,
  validateRequest,
  notificationController.deleteNotification
);

module.exports = router;
