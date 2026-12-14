const jwt = require('jsonwebtoken');
const { createRateLimiter } = require('./rateLimit');

const authenticatedUserLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 1200,
  keyGenerator: (req) => String(req.user.id),
  message: 'Too many requests for this account. Please wait before trying again.'
});

function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = header.split(' ')[1];
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: payload.id, email: payload.email, role: payload.role };
    return authenticatedUserLimiter(req, res, next);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { authenticate, authorize };
