import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || '/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = {
      status: error.response?.status || 0,
      message:
        error.response?.data?.message ||
        error.message ||
        'Network error while contacting WorkBoard API',
      errorCode: error.response?.data?.errorCode || 'NETWORK_ERROR',
      data: error.response?.data?.data || null,
    };
    return Promise.reject(normalized);
  }
);

export default apiClient;
