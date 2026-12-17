const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const notificationService = require('../services/notification.service');

const listMyNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listMyNotifications({
    actor: req.user,
    page: req.query.page,
    limit: req.query.limit,
    unreadOnly: req.query.unreadOnly,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notifications retrieved successfully',
    data: result.notifications,
    meta: {
      ...result.meta,
      unreadCount: result.unreadCount,
    },
  });
});

const getUnreadCount = asyncHandler(async (req, res) => {
  const data = await notificationService.getUnreadCount({ actor: req.user });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Unread notification count retrieved',
    data,
  });
});

const markNotificationRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markNotificationRead({
    actor: req.user,
    notificationId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notification marked as read',
    data,
  });
});

const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const data = await notificationService.markAllNotificationsRead({
    actor: req.user,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'All notifications marked as read',
    data,
  });
});

const deleteNotification = asyncHandler(async (req, res) => {
  const data = await notificationService.deleteNotification({
    actor: req.user,
    notificationId: req.params.id,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notification deleted successfully',
    data,
  });
});

module.exports = {
  listMyNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
};
