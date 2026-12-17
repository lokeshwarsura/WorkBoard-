import apiClient from './apiClient';

export const listNotificationsRequest = async (params = {}) => {
  const response = await apiClient.get('/notifications', { params });
  return response.data;
};

export const getUnreadNotificationCountRequest = async () => {
  const response = await apiClient.get('/notifications/unread-count');
  return response.data.data.unreadCount;
};

export const markNotificationReadRequest = async (id) => {
  const response = await apiClient.patch(`/notifications/${id}/read`);
  return response.data.data;
};

export const markAllNotificationsReadRequest = async () => {
  const response = await apiClient.patch('/notifications/read-all');
  return response.data.data;
};

export const deleteNotificationRequest = async (id) => {
  const response = await apiClient.delete(`/notifications/${id}`);
  return response.data.data;
};
