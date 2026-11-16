const nodemailer = require('nodemailer');

function getClientUrl() {
  const configuredUrl = process.env.CLIENT_URL || process.env.CLIENT_ORIGIN?.split(',')[0]?.trim();
  const clientUrl = configuredUrl || (process.env.NODE_ENV !== 'production' ? 'http://localhost:5173' : '');
  if (!clientUrl) throw new Error('CLIENT_URL or CLIENT_ORIGIN must be configured for password reset emails');

  const parsedUrl = new URL(clientUrl);
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('CLIENT_URL must use HTTP or HTTPS');
  }
  if (process.env.NODE_ENV === 'production' && parsedUrl.protocol !== 'https:') {
    throw new Error('CLIENT_URL must use HTTPS in production');
  }

  return parsedUrl.origin;
}

function getSmtpOptions() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP_HOST, SMTP_USER, and SMTP_PASS must be configured');
  }

  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid port number');
  }

  return {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  };
}

function createTransporter() {
  return nodemailer.createTransport(getSmtpOptions());
}

function validatePasswordResetEmailConfig() {
  getSmtpOptions();
  getClientUrl();
}

async function sendPasswordResetEmail(email, token) {
  const transporter = createTransporter();
  try {
    const resetUrl = new URL('/reset-password', `${getClientUrl()}/`);
    resetUrl.searchParams.set('token', token);
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: email,
      subject: 'Reset your Kapita password',
      text: [
        'We received a request to reset your Kapita password.',
        `Use this link within 30 minutes: ${resetUrl}`,
        'If you did not request a password reset, you can ignore this email.',
      ].join('\n\n'),
      html: `<p>We received a request to reset your Kapita password.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 30 minutes. If you did not request a password reset, you can ignore this email.</p>`,
    });
  } finally {
    transporter.close();
  }
}

module.exports = {
  createTransporter,
  getClientUrl,
  sendPasswordResetEmail,
  validatePasswordResetEmailConfig,
};
