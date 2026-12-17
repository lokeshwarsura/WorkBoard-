import apiClient from './apiClient';

export const listProjectsRequest = async (params = {}) => {
  const response = await apiClient.get('/projects', { params });
  return response.data;
};

export const listMyProjectsRequest = async (params = {}) => {
  const response = await apiClient.get('/projects/my', { params });
  return response.data;
};

export const getProjectByIdRequest = async (id) => {
  const response = await apiClient.get(`/projects/${id}`);
  return response.data.data.project;
};

export const createProjectRequest = async (payload) => {
  const response = await apiClient.post('/projects', payload);
  return response.data.data.project;
};

export const updateProjectRequest = async (id, payload) => {
  const response = await apiClient.patch(`/projects/${id}`, payload);
  return response.data.data.project;
};

export const updateProjectStatusRequest = async (id, status) => {
  const response = await apiClient.patch(`/projects/${id}/status`, { status });
  return response.data.data.project;
};

export const deleteProjectRequest = async (id) => {
  const response = await apiClient.delete(`/projects/${id}`);
  return response.data.data;
};

export const listProjectMembersRequest = async (id) => {
  const response = await apiClient.get(`/projects/${id}/members`);
  return response.data.data.members;
};

export const getAssigneeInsightsRequest = async (id, params = {}) => {
  const response = await apiClient.get(`/projects/${id}/assignee-insights`, {
    params,
  });
  return response.data.data;
};

export const addProjectMemberRequest = async (id, payload) => {
  const response = await apiClient.post(`/projects/${id}/members`, payload);
  return response.data.data.member;
};

export const removeProjectMemberRequest = async (id, employeeId) => {
  const response = await apiClient.delete(`/projects/${id}/members/${employeeId}`);
  return response.data.data;
};

export const listProjectActivityRequest = async (id, params = {}) => {
  const response = await apiClient.get(`/projects/${id}/activity`, { params });
  return response.data;
};
