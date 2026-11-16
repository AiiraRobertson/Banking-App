const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { test } = require('node:test');

async function listenOnRandomPort(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

function createSmtpServer(messages) {
  return net.createServer((socket) => {
    let buffer = '';
    let messageLines = [];
    let receivingMessage = false;
    socket.write('220 localhost ESMTP\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\r\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (receivingMessage) {
          if (line === '.') {
            receivingMessage = false;
            messages.push(messageLines.join('\r\n'));
            messageLines = [];
            socket.write('250 Message accepted\r\n');
          } else {
            messageLines.push(line);
          }
          continue;
        }

        if (/^(EHLO|HELO)\s/i.test(line)) {
          socket.write('250-localhost\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 10485760\r\n');
        } else if (/^AUTH PLAIN\s+\S+/i.test(line)) {
          socket.write('235 Authentication successful\r\n');
        } else if (/^AUTH PLAIN$/i.test(line)) {
          socket.write('334 \r\n');
        } else if (/^AUTH LOGIN/i.test(line)) {
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (/^(MAIL FROM|RCPT TO):/i.test(line)) {
          socket.write('250 Accepted\r\n');
        } else if (/^DATA$/i.test(line)) {
          receivingMessage = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (/^QUIT$/i.test(line)) {
          socket.write('221 Bye\r\n');
          socket.end();
        } else if (/^[A-Za-z0-9+/]+=*$/.test(line)) {
          socket.write('235 Authentication successful\r\n');
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });
}

test('password reset emails a hashed, single-use token and changes the password', async (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kapita-password-reset-'));
  process.env.NODE_ENV = 'test';
  process.env.DB_PATH = path.join(tempDir, 'test.db');
  process.env.JWT_SECRET = 'test-only-password-reset-secret';
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_USER = 'test-user';
  process.env.SMTP_PASS = 'test-password';
  process.env.SMTP_FROM = 'no-reply@example.test';
  process.env.CLIENT_URL = 'http://localhost:5173';

  const smtpMessages = [];
  const smtpServer = createSmtpServer(smtpMessages);
  const smtpPort = await listenOnRandomPort(smtpServer);
  process.env.SMTP_PORT = String(smtpPort);

  const db = require('../db/database');
  const { initializeDatabase } = require('../db/schema');
  const { seedDatabase } = require('../db/seed');
  const express = require('express');
  initializeDatabase();
  seedDatabase();

  const app = express();
  app.use(express.json());
  app.use('/api/auth', require('../routes/auth'));
  const server = app.listen(0, '127.0.0.1');
  const appPort = await once(server, 'listening').then(() => server.address().port);

  t.after(async () => {
    const serverClosed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await serverClosed;
    await new Promise((resolve) => smtpServer.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${appPort}`;
  const requestReset = (email) => fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });

  const unknownAccount = await requestReset('not-registered@example.test');
  const unknownResponse = await unknownAccount.json();
  assert.equal(unknownAccount.status, 200);

  const resetRequest = await requestReset('john@example.com');
  const resetResponse = await resetRequest.json();
  assert.equal(resetRequest.status, 200);
  assert.deepEqual(resetResponse, unknownResponse);
  for (let attempt = 0; attempt < 50 && smtpMessages.length === 0; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(smtpMessages.length, 1);

  const decodedEmail = smtpMessages[0].replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
  const link = decodedEmail.match(/http:\/\/localhost:5173\/reset-password\?token=([a-f0-9]{64})/);
  assert.ok(link, 'The email should contain a reset URL with a 64-character token');
  const token = link[1];

  const storedToken = db.prepare('SELECT token_hash FROM password_reset_tokens').get();
  assert.equal(storedToken.token_hash, crypto.createHash('sha256').update(token).digest('hex'));
  assert.notEqual(storedToken.token_hash, token);

  const updatePassword = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password: 'NewPassword123!' }),
  });
  assert.equal(updatePassword.status, 200);

  const reusedToken = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password: 'AnotherPassword123!' }),
  });
  assert.equal(reusedToken.status, 400);

  const expiredToken = crypto.randomBytes(32).toString('hex');
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get('john@example.com');
  db.prepare(
    'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)'
  ).run(user.id, crypto.createHash('sha256').update(expiredToken).digest('hex'), '2000-01-01T00:00:00.000Z');

  const expiredReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: expiredToken, password: 'AnotherPassword123!' }),
  });
  assert.equal(expiredReset.status, 400);

  const oldPasswordLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'john@example.com', password: 'User1234!' }),
  });
  assert.equal(oldPasswordLogin.status, 401);

  const newPasswordLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'john@example.com', password: 'NewPassword123!' }),
  });
  assert.equal(newPasswordLogin.status, 200);
});
