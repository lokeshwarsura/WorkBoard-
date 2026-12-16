import apiClient from './apiClient';

export const listDepartmentsRequest = async (params = {}) => {
  const response = await apiClient.get('/departments', { params });
  return response.data;
};

export const getDepartmentByIdRequest = async (id) => {
  const response = await apiClient.get(`/departments/${id}`);
  return response.data.data.department;
};

export const createDepartmentRequest = async (payload) => {
  const response = await apiClient.post('/departments', payload);
  return response.data.data.department;
};

export const updateDepartmentRequest = async (id, payload) => {
  const response = await apiClient.patch(`/departments/${id}`, payload);
  return response.data.data.department;
};

export const updateDepartmentStatusRequest = async (id, isActive) => {
  const response = await apiClient.patch(`/departments/${id}/status`, {
    isActive,
  });
  return response.data.data.department;
};

export const deleteDepartmentRequest = async (id) => {
  const response = await apiClient.delete(`/departments/${id}`);
  return response.data.data;
};
