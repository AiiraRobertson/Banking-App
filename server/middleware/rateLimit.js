const rateLimit = require('express-rate-limit');

function respondRateLimited(req, res, {
  message = 'Too many requests. Please wait before trying again.',
  retryAfterSeconds,
  limit,
  used
} = {}) {
  const rate = req.rateLimit || {};
  const resetTime = rate.resetTime instanceof Date ? rate.resetTime.getTime() : 0;
  const retryAfter = Math.max(1, retryAfterSeconds
    || (resetTime ? Math.ceil((resetTime - Date.now()) / 1000) : 1));
  const requestId = req.requestId || res.getHeader('X-Request-Id') || 'unavailable';

  res.setHeader('Retry-After', String(retryAfter));
  console.warn(JSON.stringify({
    event: 'rate_limit_exceeded',
    requestId,
    timestamp: new Date().toISOString(),
    method: req.method,
    endpoint: `${req.baseUrl || ''}${req.path}`,
    limit: limit ?? rate.limit ?? null,
    used: used ?? rate.used ?? null,
    remaining: rate.remaining ?? null,
    retryAfterSeconds: retryAfter
  }));

  return res.status(429).json({
    error: message,
    code: 'RATE_LIMITED',
    requestId,
    retryAfterSeconds: retryAfter
  });
}

function createRateLimiter({ message, ...options }) {
  return rateLimit({
    ...options,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => respondRateLimited(req, res, {
      message: message?.error || message
    })
  });
}

module.exports = { createRateLimiter, respondRateLimited };
