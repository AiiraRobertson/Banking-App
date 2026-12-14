const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { body } = require('express-validator');
const db = require('../db/database');
const { handleValidation } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { generateAccountNumber } = require('../utils/accountNumber');
const { countries } = require('../utils/currencies');
const {
  sendPasswordResetEmail,
  validatePasswordResetEmailConfig,
} = require('../services/passwordResetEmail');
const { createRateLimiter, respondRateLimited } = require('../middleware/rateLimit');

const router = express.Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many sign-in or registration attempts. Please wait before trying again.'
});

const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many password reset attempts. Please wait before trying again.'
});

// Per-account login limiter — complements the per-IP authLimiter so a shared
// NAT egress can't be locked out by a single attacker hammering one account,
// and a single targeted account is protected even if the attacker rotates IPs.
// In-memory; in cluster mode this is per-worker (a determined attacker hitting
// different workers gets WORKER_COUNT × ACCOUNT_MAX attempts before lockout).
// Move to Redis if exact global limits are required.
const ACCOUNT_WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_MAX_FAILS = 5;
const accountAttempts = new Map();

function recordFailedLogin(email) {
  const key = email.toLowerCase();
  const now = Date.now();
  const entry = accountAttempts.get(key) || { count: 0, firstAt: now };
  if (now - entry.firstAt > ACCOUNT_WINDOW_MS) {
    entry.count = 1;
    entry.firstAt = now;
  } else {
    entry.count += 1;
  }
  accountAttempts.set(key, entry);
}

function clearFailedLogins(email) {
  accountAttempts.delete(email.toLowerCase());
}

function isAccountLocked(email) {
  const entry = accountAttempts.get(email.toLowerCase());
  if (!entry) return false;
  if (Date.now() - entry.firstAt > ACCOUNT_WINDOW_MS) {
    accountAttempts.delete(email.toLowerCase());
    return false;
  }
  return entry.count >= ACCOUNT_MAX_FAILS;
}

const validCountryCodes = countries.map(c => c.code);

const registerValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[a-z]/).withMessage('Password must contain a lowercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a number')
    .matches(/[!@#$%^&*]/).withMessage('Password must contain a special character'),
  body('first_name').trim().notEmpty().withMessage('First name is required'),
  body('last_name').trim().notEmpty().withMessage('Last name is required'),
  body('nationality').isIn(validCountryCodes).withMessage('Valid nationality is required'),
  body('date_of_birth').isDate().withMessage('Valid date of birth is required')
    .custom(value => {
      const dob = new Date(value);
      const today = new Date();
      const age = today.getFullYear() - dob.getFullYear();
      const monthDiff = today.getMonth() - dob.getMonth();
      if (age < 18 || (age === 18 && (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())))) {
        throw new Error('You must be at least 18 years old');
      }
      return true;
    }),
  body('address').trim().notEmpty().withMessage('Home address is required'),
  body('city').trim().notEmpty().withMessage('City is required'),
  body('state').optional({ checkFalsy: true }).trim().isLength({ max: 80 }),
  body('zip_code').trim().notEmpty().withMessage('Postal code is required'),
  body('terms_accepted').equals('true').withMessage('You must accept the terms and conditions'),
  body('profile_photo').optional({ checkFalsy: true })
    .custom((v) => {
      if (typeof v !== 'string') throw new Error('Invalid photo');
      if (!/^data:image\/(jpeg|jpg|png|webp);base64,/.test(v)) throw new Error('Photo must be an image data URL');
      if (v.length > 1_500_000) throw new Error('Photo too large');
      return true;
    }),
  handleValidation
];

const loginValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidation
];

const passwordResetRequestValidation = [
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  handleValidation
];

const passwordResetValidation = [
  body('token').isHexadecimal().isLength({ min: 64, max: 64 }).withMessage('Invalid or expired reset link'),
  body('password')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter')
    .matches(/[a-z]/).withMessage('Password must contain a lowercase letter')
    .matches(/[0-9]/).withMessage('Password must contain a number')
    .matches(/[!@#$%^&*]/).withMessage('Password must contain a special character'),
  handleValidation
];

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '24h', algorithm: 'HS256' }
  );
}

function sanitizeUser(user) {
  const { password_hash, ...safe } = user;
  return safe;
}

router.post('/register', authLimiter, registerValidation, (req, res) => {
  const { email, password, first_name, last_name, nationality, date_of_birth, address, city, state, zip_code, profile_photo } = req.body;

  const existing = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = bcrypt.hashSync(password, 12);

  const register = db.transaction(() => {
    const result = db.prepare(
      'INSERT INTO users (email, password_hash, first_name, last_name, nationality, date_of_birth, address, city, state, zip_code, profile_photo, terms_accepted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(email, passwordHash, first_name, last_name, nationality, date_of_birth, address, city, state || null, zip_code, profile_photo || null, 1);

    const userId = result.lastInsertRowid;
    const accountNumber = generateAccountNumber('checking');

    db.prepare(
      'INSERT INTO accounts (user_id, account_number, account_type, balance, currency) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, accountNumber, 'checking', 1000.00, 'USD');
    for (const currency of ['NGN', 'GHS']) {
      db.prepare(
        'INSERT INTO accounts (user_id, account_number, account_type, balance, currency) VALUES (?, ?, ?, 0, ?)'
      ).run(userId, generateAccountNumber('checking'), 'checking', currency);
    }

    db.prepare(
      'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
    ).run(userId, 'Welcome!', 'Welcome to Kapita — move money, make moves. Your checking account has been created with a $1,000.00 bonus.', 'info');

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return user;
  });

  const user = register();
  const token = generateToken(user);

  res.status(201).json({ token, user: sanitizeUser(user) });
});

router.post('/login', authLimiter, loginValidation, (req, res) => {
  const { email, password } = req.body;

  if (isAccountLocked(email)) {
    const entry = accountAttempts.get(email.toLowerCase());
    const retryAfterSeconds = Math.max(1, Math.ceil(
      (entry.firstAt + ACCOUNT_WINDOW_MS - Date.now()) / 1000
    ));
    return respondRateLimited(req, res, {
      message: 'Too many failed sign-in attempts for this account. Please wait before trying again.',
      retryAfterSeconds,
      limit: ACCOUNT_MAX_FAILS,
      used: entry.count
    });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    recordFailedLogin(email);
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  if (!user.is_active) {
    return res.status(403).json({ error: 'Account has been deactivated' });
  }

  clearFailedLogins(email);
  const token = generateToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

router.post('/forgot-password', passwordResetLimiter, passwordResetRequestValidation, async (req, res) => {
  const { email } = req.body;

  try {
    // Validate SMTP configuration for every request so setup errors do not reveal
    // whether an email address belongs to an account.
    validatePasswordResetEmailConfig();
  } catch (error) {
    console.error('Password reset email is not configured:', error.message);
    return res.status(503).json({ error: 'Password reset is temporarily unavailable. Please try again later.' });
  }

  const user = db.prepare('SELECT id FROM users WHERE email = ? AND is_active = 1').get(email);
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    db.transaction(() => {
      db.prepare("DELETE FROM password_reset_tokens WHERE julianday(expires_at) <= julianday('now')").run();
      db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(user.id);
      db.prepare(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)'
      ).run(user.id, tokenHash, expiresAt);
    })();

    setImmediate(() => {
      sendPasswordResetEmail(email, token).catch((error) => {
        db.prepare('DELETE FROM password_reset_tokens WHERE token_hash = ?').run(tokenHash);
        console.error('Could not send password reset email:', error.message);
      });
    });
  }

  res.json({ message: 'If an account exists for that email, a password reset link will be sent.' });
});

router.post('/reset-password', passwordResetLimiter, passwordResetValidation, (req, res) => {
  const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex');
  const passwordHash = bcrypt.hashSync(req.body.password, 12);

  const resetPassword = db.transaction(() => {
    const reset = db.prepare(`
      SELECT user_id FROM password_reset_tokens
      WHERE token_hash = ? AND used_at IS NULL AND julianday(expires_at) > julianday('now')
    `).get(tokenHash);
    if (!reset) return false;

    db.prepare('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?')
      .run(passwordHash, reset.user_id);
    db.prepare('UPDATE password_reset_tokens SET used_at = datetime(\'now\') WHERE user_id = ? AND used_at IS NULL')
      .run(reset.user_id);
    return true;
  });

  if (!resetPassword()) {
    return res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
  }

  res.json({ message: 'Password updated. You can now sign in with your new password.' });
});

router.get('/me', authenticate, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  res.json({ user: sanitizeUser(user) });
});

module.exports = router;
