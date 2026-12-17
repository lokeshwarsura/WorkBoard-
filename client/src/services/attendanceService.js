import apiClient from './apiClient';

export const checkInRequest = async (payload = {}) => {
  const response = await apiClient.post('/attendance/check-in', payload);
  return response.data.data.attendance;
};

export const checkOutRequest = async (payload = {}) => {
  const response = await apiClient.post('/attendance/check-out', payload);
  return response.data.data.attendance;
};

export const getMyTodayAttendanceRequest = async () => {
  const response = await apiClient.get('/attendance/me/today');
  return response.data.data;
};

export const getMyAttendanceRequest = async (params = {}) => {
  const response = await apiClient.get('/attendance/me', { params });
  return response.data;
};

export const listAttendanceRequest = async (params = {}) => {
  const response = await apiClient.get('/attendance', { params });
  return response.data;
};

export const getAttendanceByIdRequest = async (id) => {
  const response = await apiClient.get(`/attendance/${id}`);
  return response.data.data.attendance;
};
