import axios from 'axios';

export const TOKEN_KEY = 'campusfix_token';

const http = axios.create({ baseURL: '/api', timeout: 15000 });

// Attach the JWT to every request.
http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/**
 * Normalises every failure into an ApiRequestError with:
 *  - message: something safe to show the user
 *  - status:  HTTP status (0 if the server could not be reached)
 *  - fields:  { fieldName: message } from server validation errors
 */
export class ApiRequestError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fields = fields;
  }
}

http.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      const message =
        error.code === 'ECONNABORTED'
          ? 'The server took too long to respond. Please try again.'
          : 'Cannot reach the server. Check that the API is running.';
      return Promise.reject(new ApiRequestError(message, 0));
    }

    const { status, data } = error.response;
    const fields = {};
    (data?.error?.details || []).forEach(({ field, message }) => {
      if (!fields[field]) fields[field] = message;
    });

    // A rejected token on any request other than login means the session is over.
    if (status === 401 && !error.config.url.includes('/auth/login')) {
      window.dispatchEvent(new Event('auth:expired'));
    }

    const message = data?.error?.message || `Request failed (${status})`;
    return Promise.reject(new ApiRequestError(message, status, fields));
  }
);

export default http;
