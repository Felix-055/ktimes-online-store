'use strict';

const crypto = require('crypto');
const env = require('../config/env');

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

/**
 * Verify a transaction with Paystack's API using the secret key.
 * Returns the `data` object on success, or throws an Error with a
 * `statusCode` property the route can translate into an HTTP response.
 */
async function verifyTransaction(reference) {
  if (!env.paystackSecretKey) {
    const err = new Error('Paystack is not configured on the server.');
    err.statusCode = 503;
    throw err;
  }

  let response;
  try {
    response = await fetch(`${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: {
        Authorization: `Bearer ${env.paystackSecretKey}`,
        Accept: 'application/json',
      },
    });
  } catch (networkErr) {
    const err = new Error('Could not reach Paystack to verify the payment. Please try again.');
    err.statusCode = 502;
    err.cause = networkErr;
    throw err;
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok || !payload || payload.status !== true) {
    const err = new Error(
      (payload && payload.message) || 'Paystack could not verify this payment reference.'
    );
    err.statusCode = response.status === 404 ? 404 : 400;
    throw err;
  }

  return payload.data; // { status, reference, amount, currency, customer: { email }, ... }
}

/**
 * Verify a Paystack webhook signature.
 * Paystack signs the RAW request body with HMAC-SHA512 using the secret key
 * and sends it in the `x-paystack-signature` header. The webhook route must
 * therefore read the raw body BEFORE any JSON parser runs.
 */
function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!rawBody || !signatureHeader || !env.paystackSecretKey) return false;
  const expected = crypto
    .createHmac('sha512', env.paystackSecretKey)
    .update(rawBody)
    .digest('hex');
  const given = Buffer.from(String(signatureHeader));
  const want = Buffer.from(expected);
  if (given.length !== want.length) return false;
  return crypto.timingSafeEqual(given, want);
}

module.exports = { verifyTransaction, verifyWebhookSignature };
