const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createRateLimiter } = require('../middleware/rateLimit');
const { requestContext } = require('../middleware/requestContext');
const { authenticate } = require('../middleware/auth');

async function startTestServer(app, t) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test('rate limit responses identify the request and recover after the window', async (t) => {
  const app = express();
  app.use(requestContext);
  app.use('/api', createRateLimiter({
    windowMs: 300,
    max: 2,
    message: 'Test request limit reached.'
  }));
  app.get('/api/check', (_req, res) => res.json({ status: 'ok' }));
  const baseUrl = await startTestServer(app, t);
  const loggedEvents = [];
  const originalWarn = console.warn;
  console.warn = (line) => loggedEvents.push(JSON.parse(line));

  try {
    assert.equal((await fetch(`${baseUrl}/api/check`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/check`)).status, 200);
    const limited = await fetch(`${baseUrl}/api/check`);
    const body = await limited.json();
    assert.equal(limited.status, 429);
    assert.equal(body.code, 'RATE_LIMITED');
    assert.equal(body.error, 'Test request limit reached.');
    assert.ok(Number(limited.headers.get('retry-after')) >= 1);
    assert.match(limited.headers.get('ratelimit'), /^"2-in-/);
    assert.match(limited.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i);
    assert.equal(body.requestId, limited.headers.get('x-request-id'));
    assert.equal(loggedEvents[0].endpoint, '/api/check');
    assert.equal(loggedEvents[0].requestId, body.requestId);
    assert.equal(loggedEvents[0].limit, 2);
    assert.equal(loggedEvents[0].used, 3);
    assert.ok(Date.parse(loggedEvents[0].timestamp));
  } finally {
    console.warn = originalWarn;
  }

  await new Promise(resolve => setTimeout(resolve, 350));
  assert.equal((await fetch(`${baseUrl}/api/check`)).status, 200);
});

test('trusted proxy client addresses receive separate rate-limit buckets', async (t) => {
  const app = express();
  app.set('trust proxy', 1);
  app.use(requestContext);
  app.use('/api', createRateLimiter({ windowMs: 60_000, max: 1 }));
  app.get('/api/check', (_req, res) => res.json({ status: 'ok' }));
  const baseUrl = await startTestServer(app, t);

  const request = (ip) => fetch(`${baseUrl}/api/check`, {
    headers: { 'X-Forwarded-For': ip }
  });
  assert.equal((await request('203.0.113.10')).status, 200);
  assert.equal((await request('203.0.113.11')).status, 200);
  assert.equal((await request('203.0.113.10')).status, 429);
});

test('valid tokens reach the per-user limiter and expired tokens remain unauthorized', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'rate-limit-test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use(requestContext);
  app.get('/api/private', authenticate, (req, res) => res.json({ userId: req.user.id }));
  const baseUrl = await startTestServer(app, t);
  const validToken = jwt.sign({ id: 42, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const expiredToken = jwt.sign({ id: 42, role: 'user' }, process.env.JWT_SECRET, { expiresIn: -1 });

  const validResponse = await fetch(`${baseUrl}/api/private`, {
    headers: { Authorization: `Bearer ${validToken}` }
  });
  assert.equal(validResponse.status, 200);
  assert.equal((await validResponse.json()).userId, 42);

  const expiredResponse = await fetch(`${baseUrl}/api/private`, {
    headers: { Authorization: `Bearer ${expiredToken}` }
  });
  assert.equal(expiredResponse.status, 401);
});
