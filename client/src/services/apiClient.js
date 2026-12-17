import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

let csrfTokenInMemory = null;
let unauthorizedHandler = null;

export const setCsrfToken = (token) => {
  csrfTokenInMemory = token || null;
};

export const clearCsrfToken = () => {
  csrfTokenInMemory = null;
};

export const registerUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
};

const readCookie = (name) => {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${name.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&')}=([^;]*)`)
  );
  return match ? decodeURIComponent(match[1]) : null;
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const method = (config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method)) {
    const csrfToken = csrfTokenInMemory || readCookie('wb_csrf_token');
    if (csrfToken) {
      config.headers = config.headers || {};
      config.headers['X-CSRF-Token'] = csrfToken;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status || 0;
    const requestUrl = error.config?.url || '';

    if (
      status === 401 &&
      unauthorizedHandler &&
      !requestUrl.includes('/auth/login') &&
      !requestUrl.includes('/auth/me')
    ) {
      unauthorizedHandler();
    }

    const normalized = {
      status,
      message:
        error.response?.data?.message ||
        error.message ||
        'Network error while contacting WorkBoard API',
      errorCode: error.response?.data?.errorCode || 'NETWORK_ERROR',
      errors: error.response?.data?.errors || null,
      data: error.response?.data?.data || null,
    };

    return Promise.reject(normalized);
  }
);

export default apiClient;
