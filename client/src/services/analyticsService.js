import apiClient from './apiClient';

export const getDashboardOverviewRequest = async (params = {}) => {
  const response = await apiClient.get('/dashboard/overview', { params });
  return response.data.data;
};

export const getAnalyticsReportsRequest = async (params = {}) => {
  const response = await apiClient.get('/analytics/reports', { params });
  return response.data.data;
};

export const getWorkforceAnalyticsRequest = async (params = {}) => {
  const response = await apiClient.get('/analytics/workforce', { params });
  return response.data.data;
};

export const getAttendanceAnalyticsRequest = async (params = {}) => {
  const response = await apiClient.get('/analytics/attendance', { params });
  return response.data.data;
};

export const getLeaveAnalyticsRequest = async (params = {}) => {
  const response = await apiClient.get('/analytics/leaves', { params });
  return response.data.data;
};

export const getProjectAnalyticsRequest = async (params = {}) => {
  const response = await apiClient.get('/analytics/projects', { params });
  return response.data.data;
};

export const getWorkloadAnalyticsRequest = async (params = {}) => {
  const response = await apiClient.get('/analytics/workload', { params });
  return response.data.data;
};
