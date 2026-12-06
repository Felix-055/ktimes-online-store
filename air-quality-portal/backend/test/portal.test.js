'use strict';

/**
 * Offline unit tests — `npm test` (node --test).
 * Covers webhook HMAC verification and air-quality form validation.
 * Live Paystack/Mongo flows are tested manually with test keys
 * (see ../DEPLOYMENT.md → Testing checklist).
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

process.env.PAYSTACK_SECRET_KEY = 'sk_test_testsecret';
process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_testsecret';
process.env.DATABASE_URL = 'mongodb://localhost:27017/test';
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.ADMIN_EMAIL = 'admin@example.com';
process.env.SMTP_HOST = 'smtp.example.com';
process.env.SMTP_USER = 'u';
process.env.SMTP_PASS = 'p';

const { verifyWebhookSignature } = require('../src/services/paystack');
const { validateSubmitAirQuality } = require('../src/utils/validate');

function sign(body) {
  return crypto.createHmac('sha512', 'whsec_testsecret').update(body).digest('hex');
}

test('webhook: accepts a correctly signed payload', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'r1' } }));
  assert.equal(verifyWebhookSignature(body, sign(body)), true);
});

test('webhook: rejects a tampered payload', () => {
  const body = Buffer.from(JSON.stringify({ event: 'charge.success' }));
  assert.equal(verifyWebhookSignature(body, sign(Buffer.from('other'))), false);
});

test('webhook: rejects missing signature / body', () => {
  assert.equal(verifyWebhookSignature(Buffer.from('{}'), ''), false);
  assert.equal(verifyWebhookSignature(null, 'abc'), false);
});

const validPayload = {
  reporterName: 'Kwame Mensah',
  email: 'kwame@example.com',
  location: 'Accra',
  date: '2026-12-01',
  pm25: 42.5,
  pm10: 88,
  notes: 'Morning reading near Kaneshie market.',
  reportType: 'standard-submission',
  reference: 'AQ-123456-ABCDEF',
  amount: 5000,
  currency: 'GHS',
};

test('validate: accepts a valid air quality submission', () => {
  const { ok, data } = validateSubmitAirQuality(validPayload);
  assert.equal(ok, true);
  assert.equal(data.pm25, 42.5);
  assert.equal(data.location, 'Accra');
});

test('validate: rejects bad email, unknown report type, negative PM, future date', () => {
  const { ok, errors } = validateSubmitAirQuality({
    ...validPayload,
    email: 'not-an-email',
    reportType: 'unknown',
    pm25: -5,
    date: '2999-01-01',
  });
  assert.equal(ok, false);
  assert.ok(errors.email);
  assert.ok(errors.reportType);
  assert.ok(errors.pm25);
  assert.ok(errors.date);
});

test('validate: rejects missing location and reference', () => {
  const { ok, errors } = validateSubmitAirQuality({ ...validPayload, location: '', reference: '' });
  assert.equal(ok, false);
  assert.ok(errors.location);
  assert.ok(errors.reference);
});
