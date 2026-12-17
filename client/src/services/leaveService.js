import apiClient from './apiClient';

export const applyLeaveRequest = async (payload) => {
  const response = await apiClient.post('/leaves', payload);
  return response.data.data;
};

export const getLeaveBalancesRequest = async (params = {}) => {
  const response = await apiClient.get('/leaves/balances', { params });
  return response.data.data;
};

export const getMyLeavesRequest = async (params = {}) => {
  const response = await apiClient.get('/leaves/my', { params });
  return response.data;
};

export const listLeavesRequest = async (params = {}) => {
  const response = await apiClient.get('/leaves', { params });
  return response.data;
};

export const getLeaveByIdRequest = async (id) => {
  const response = await apiClient.get(`/leaves/${id}`);
  return response.data.data.leaveRequest;
};

export const approveLeaveRequest = async (id, reviewComment = '') => {
  const response = await apiClient.patch(`/leaves/${id}/approve`, {
    reviewComment,
  });
  return response.data.data.leaveRequest;
};

export const rejectLeaveRequest = async (id, reviewComment = '') => {
  const response = await apiClient.patch(`/leaves/${id}/reject`, {
    reviewComment,
  });
  return response.data.data.leaveRequest;
};

export const cancelLeaveRequest = async (id) => {
  const response = await apiClient.patch(`/leaves/${id}/cancel`);
  return response.data.data;
};
