import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRateLimitRetryDelay,
  getRetryAfterMs,
  isRetryableRateLimitedRequest
} from './rateLimitPolicy.js';
import { sharePendingRequest } from './requestDeduper.js';

test('only retries safe methods and stops after the configured retry count', () => {
  assert.equal(isRetryableRateLimitedRequest('GET', 0), true);
  assert.equal(isRetryableRateLimitedRequest('HEAD', 1), true);
  assert.equal(isRetryableRateLimitedRequest('POST', 0), false);
  assert.equal(isRetryableRateLimitedRequest('PUT', 0), false);
  assert.equal(isRetryableRateLimitedRequest('GET', 2), false);
});

test('parses Retry-After seconds and dates', () => {
  assert.equal(getRetryAfterMs({ response: { headers: { 'retry-after': '3' } } }), 3000);
  assert.ok(getRetryAfterMs({
    response: { headers: { 'retry-after': new Date(Date.now() + 5000).toUTCString() } }
  }) > 0);
});

test('backoff never retries earlier than Retry-After', () => {
  assert.equal(getRateLimitRetryDelay(0, 4000, 0), 4000);
  assert.equal(getRateLimitRetryDelay(1, 0, 0), 2000);
});

test('simultaneous identical reads share a request and clear it after completion', async () => {
  const pendingRequests = new Map();
  let requestCount = 0;
  let resolveRequest;
  const createRequest = () => {
    requestCount += 1;
    return new Promise(resolve => { resolveRequest = resolve; });
  };

  const first = sharePendingRequest(pendingRequests, 'accounts:token', createRequest);
  const second = sharePendingRequest(pendingRequests, 'accounts:token', createRequest);
  assert.equal(first, second);
  assert.equal(requestCount, 1);

  resolveRequest({ data: [] });
  await first;
  assert.equal(pendingRequests.size, 0);
});
