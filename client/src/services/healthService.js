import apiClient from './apiClient';

/**
 * Fetches backend health diagnostics.
 * Accepts both 200 (healthy) and 503 (degraded/DB disconnected) structured payloads.
 */
export const fetchHealthStatus = async () => {
  try {
    const response = await apiClient.get('/health');
    return response.data;
  } catch (error) {
    if (error.status === 503 && error.data) {
      return {
        success: false,
        message: error.message,
        data: error.data,
      };
    }
    throw error;
  }
};
