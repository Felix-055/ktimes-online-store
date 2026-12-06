'use strict';

/**
 * Unit tests — run with `npm test` (node --test).
 * These cover the pure, offline parts: webhook HMAC verification and
 * form validation. Live Paystack/Mongo flows are tested manually with
 * Paystack test keys (see DEPLOYMENT.md → Testing checklist).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

// ── Webhook signature ─────────────────────────────────────────────────────
// Set a fake secret before requiring the service (env is read at load time).
process.env.PAYSTACK_SECRET_KEY = 'sk_test_testsecret';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.ADMIN_EMAIL = 'admin@example.com';
process.env.SMTP_HOST = 'smtp.example.com';
process.env.SMTP_USER = 'u';
process.env.SMTP_PASS = 'p';
process.env.MONGODB_URI = 'mongodb://localhost:27017/test';

const { verifyWebhookSignature } = require('../src/services/paystack');
const { validateSubmitForm } = require('../src/utils/validate');

function sign(body) {
  return crypto.createHmac('sha512', 'sk_test_testsecret').update(body).digest('hex');
}

test('webhook: accepts a correctly signed payload', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'r1' } }));
  assert.equal(verifyWebhookSignature(body, sign(body)), true);
});

test('webhook: rejects a tampered payload', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success' }));
  const sig = sign(Buffer.from('different body'));
  assert.equal(verifyWebhookSignature(body, sig), false);
});

test('webhook: rejects missing signature / body', () => {
  assert.equal(verifyWebhookSignature(Buffer.from('{}'), ''), false);
  assert.equal(verifyWebhookSignature(null, 'abc'), false);
});

// ── Form validation ───────────────────────────────────────────────────────
const validPayload = {
  fullName: 'Ama Serwaa',
  email: 'ama@example.com',
  phone: '+233241234567',
  serviceType: 'consultation',
  message: 'Hello',
  reference: 'KTIMES-123456-ABCDEF',
  amount: 15000,
  currency: 'GHS',
};

test('validate: accepts a valid submission', () => {
  const { ok, data } = validateSubmitForm(validPayload);
  assert.equal(ok, true);
  assert.equal(data.email, 'ama@example.com');
});

test('validate: rejects bad email, unknown service, and missing reference', () => {
  const { ok, errors } = validateSubmitForm({
    ...validPayload,
    email: 'not-an-email',
    serviceType: 'unknown-service',
    reference: '',
  });
  assert.equal(ok, false);
  assert.ok(errors.email);
  assert.ok(errors.serviceType);
  assert.ok(errors.reference);
});

test('validate: rejects non-positive amount', () => {
  const { ok, errors } = validateSubmitForm({ ...validPayload, amount: 0 });
  assert.equal(ok, false);
  assert.ok(errors.amount);
});
