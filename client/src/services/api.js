import axios from 'axios';
import {
  getRateLimitRetryDelay,
  getRetryAfterMs,
  isRetryableRateLimitedRequest
} from './rateLimitPolicy';
import { sharePendingRequest } from './requestDeduper';

// Determine API base URL based on environment
const getBaseURL = () => {
  // Production: VITE_API_URL points at the hosted backend (e.g. https://kapita-api.onrender.com)
  const explicit = import.meta.env.VITE_API_URL;
  if (explicit) {
    return explicit.replace(/\/+$/, '') + '/api';
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:3001/api';
  }
  // Fallback: relative path (only works when same origin serves frontend + backend)
  return '/api';
};

const api = axios.create({
  baseURL: getBaseURL(),
  headers: { 'Content-Type': 'application/json' }
});

const pendingGetRequests = new Map();
const requestGet = api.get.bind(api);

api.get = (url, config = {}) => {
  if (config.signal) return requestGet(url, config);

  const key = JSON.stringify({
    url,
    params: config.params || null,
    token: localStorage.getItem('token')
  });
  return sharePendingRequest(pendingGetRequests, key, () => requestGet(url, config));
};

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function waitBeforeRetry(delayMs, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new axios.CanceledError());
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new axios.CanceledError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function retryAfterSeconds(error) {
  const delayMs = getRetryAfterMs(error);
  return delayMs > 0 ? Math.ceil(delayMs / 1000) : 0;
}

function rateLimitMessage(seconds, retrying) {
  if (retrying) {
    return seconds
      ? `The service is busy. Retrying in about ${seconds} second${seconds === 1 ? '' : 's'}.`
      : 'The service is busy. Retrying shortly.';
  }
  return seconds
    ? `Too many requests. Please try again in about ${seconds} second${seconds === 1 ? '' : 's'}.`
    : 'Too many requests. Please wait a moment before trying again.';
}

function notifyRateLimit(error, retrying) {
  const seconds = retryAfterSeconds(error);
  const headers = error.response?.headers;
  const requestId = headers?.['x-request-id'] || error.response?.data?.requestId || null;
  const endpoint = String(error.config?.url || '').split('?')[0];
  const detail = {
    endpoint,
    message: rateLimitMessage(seconds, retrying),
    requestId,
    retryAfterSeconds: seconds,
    retrying
  };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('api-rate-limit', { detail }));
  }

  if (!retrying) {
    console.warn('[api-rate-limit]', {
      timestamp: new Date().toISOString(),
      endpoint,
      requestId,
      retryAfterSeconds: seconds
    });
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 429) {
      const config = error.config || {};
      const retries = config.rateLimitRetries || 0;
      const retrying = isRetryableRateLimitedRequest(config.method, retries);

      notifyRateLimit(error, retrying);
      if (error.response.data && typeof error.response.data === 'object') {
        error.response.data.error = rateLimitMessage(retryAfterSeconds(error), false);
        error.response.data.retryAfterSeconds = retryAfterSeconds(error);
      }

      if (retrying) {
        config.rateLimitRetries = retries + 1;
        const delay = getRateLimitRetryDelay(retries, getRetryAfterMs(error));
        await waitBeforeRetry(delay, config.signal);
        return api.request(config);
      }
    }

    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      const isAuthSubmission = /\/auth\/(login|register)\/?$/.test(error.config?.url || '');
      if (!isAuthSubmission) window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
