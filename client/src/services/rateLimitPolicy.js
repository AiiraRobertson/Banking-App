export const MAX_RATE_LIMIT_RETRIES = 2;

export function getRetryAfterMs(error) {
  const retryAfter = error.response?.headers?.['retry-after'];
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;

  const date = Date.parse(retryAfter);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());

  const bodySeconds = Number(error.response?.data?.retryAfterSeconds);
  return Number.isFinite(bodySeconds) && bodySeconds > 0 ? bodySeconds * 1000 : 0;
}

export function isRetryableRateLimitedRequest(method, retryCount) {
  return ['get', 'head', 'options'].includes(String(method || 'get').toLowerCase())
    && retryCount < MAX_RATE_LIMIT_RETRIES;
}

export function getRateLimitRetryDelay(retryCount, retryAfterMs, random = Math.random()) {
  const exponentialDelay = Math.min(1000 * (2 ** retryCount), 8000);
  return Math.max(retryAfterMs, exponentialDelay) + random * 300;
}
