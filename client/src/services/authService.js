import apiClient, { clearCsrfToken, setCsrfToken } from './apiClient';

export const loginRequest = async ({ email, password }) => {
  const response = await apiClient.post('/auth/login', { email, password });
  const { user, csrfToken } = response.data.data;
  setCsrfToken(csrfToken);
  return user;
};

export const logoutRequest = async () => {
  try {
    await apiClient.post('/auth/logout');
  } finally {
    clearCsrfToken();
  }
};

export const getCurrentUserRequest = async () => {
  const response = await apiClient.get('/auth/me');
  const { user, csrfToken } = response.data.data;
  if (csrfToken) {
    setCsrfToken(csrfToken);
  }
  return user;
};

export const listUsersRequest = async (params = {}) => {
  const response = await apiClient.get('/auth/users', { params });
  return response.data;
};

export const createUserRequest = async (payload) => {
  const response = await apiClient.post('/auth/users', payload);
  const { user, employee } = response.data.data || {};
  return {
    ...user,
    employeeProfile: employee || user?.employeeProfile || null,
  };
};

export const updateUserRoleRequest = async (userId, role) => {
  const response = await apiClient.patch(`/auth/users/${userId}/role`, { role });
  return response.data.data.user;
};

export const updateUserStatusRequest = async (userId, isActive) => {
  const response = await apiClient.patch(`/auth/users/${userId}/status`, {
    isActive,
  });
  return response.data.data.user;
};

export const deleteUserRequest = async (userId) => {
  const response = await apiClient.delete(`/auth/users/${userId}`);
  return response.data.data;
};

export const getAccountSettingsRequest = async () => {
  const response = await apiClient.get('/auth/settings');
  return response.data.data;
};

export const updateProfileSettingsRequest = async (payload) => {
  const response = await apiClient.patch('/auth/profile', payload);
  return response.data.data;
};

export const changePasswordRequest = async (payload) => {
  const response = await apiClient.patch('/auth/change-password', payload);
  const data = response.data.data;
  if (data?.csrfToken) {
    setCsrfToken(data.csrfToken);
  }
  return data;
};
