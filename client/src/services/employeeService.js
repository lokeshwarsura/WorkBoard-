import apiClient from './apiClient';

export const listEmployeesRequest = async (params = {}) => {
  const response = await apiClient.get('/employees', { params });
  return response.data;
};

export const getMyEmployeeProfileRequest = async () => {
  const response = await apiClient.get('/employees/me');
  return response.data.data.employee;
};

export const getEmployeeByIdRequest = async (id) => {
  const response = await apiClient.get(`/employees/${id}`);
  return response.data.data.employee;
};

export const createEmployeeRequest = async (payload) => {
  const response = await apiClient.post('/employees', payload);
  return response.data.data.employee;
};

export const updateEmployeeRequest = async (id, payload) => {
  const response = await apiClient.patch(`/employees/${id}`, payload);
  return response.data.data.employee;
};

export const updateEmployeeStatusRequest = async (id, employmentStatus) => {
  const response = await apiClient.patch(`/employees/${id}/status`, {
    employmentStatus,
  });
  return response.data.data.employee;
};

export const deleteEmployeeRequest = async (id) => {
  const response = await apiClient.delete(`/employees/${id}`);
  return response.data.data;
};
