import apiClient from './apiClient';

export const listTasksRequest = async (params = {}) => {
  const response = await apiClient.get('/tasks', { params });
  return response.data;
};

export const listProjectTasksRequest = async (projectId, params = {}) => {
  const response = await apiClient.get(`/projects/${projectId}/tasks`, { params });
  return response.data;
};

export const getTaskByIdRequest = async (id) => {
  const response = await apiClient.get(`/tasks/${id}`);
  return response.data.data;
};

export const createTaskRequest = async (payload) => {
  const response = await apiClient.post('/tasks', payload);
  return response.data.data;
};

export const updateTaskRequest = async (id, payload) => {
  const response = await apiClient.patch(`/tasks/${id}`, payload);
  return response.data.data;
};

export const updateTaskStatusRequest = async (id, payload) => {
  const response = await apiClient.patch(`/tasks/${id}/status`, payload);
  return response.data.data;
};

export const deleteTaskRequest = async (id) => {
  const response = await apiClient.delete(`/tasks/${id}`);
  return response.data.data;
};

export const getTaskCommentsRequest = async (id) => {
  const response = await apiClient.get(`/tasks/${id}/comments`);
  return response.data.data.comments;
};

export const addTaskCommentRequest = async (id, content) => {
  const response = await apiClient.post(`/tasks/${id}/comments`, { content });
  return response.data.data.comment;
};

export const getTaskActivityRequest = async (id) => {
  const response = await apiClient.get(`/tasks/${id}/activity`);
  return response.data.data.activities;
};
