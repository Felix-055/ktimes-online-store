'use strict';

const crypto = require('crypto');
const env = require('../config/env');

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

/**
 * Verify a transaction: GET https://api.paystack.co/transaction/verify/{reference}
 * with the secret key. Returns Paystack's `data` object or throws an Error
 * with `.statusCode` for the route to translate.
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
    const err = new Error((payload && payload.message) || 'Paystack could not verify this payment reference.');
    err.statusCode = response.status === 404 ? 404 : 400;
    throw err;
  }
  return payload.data; // { status, reference, amount, currency, customer: { email }, ... }
}

/**
 * Verify a webhook signature: HMAC-SHA512 of the RAW body using
 * PAYSTACK_WEBHOOK_SECRET (falling back to PAYSTACK_SECRET_KEY), compared
 * timing-safely against the `x-paystack-signature` header.
 */
function verifyWebhookSignature(rawBody, signatureHeader) {
  const secret = env.paystackWebhookSecret;
  if (!rawBody || !signatureHeader || !secret) return false;
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const given = Buffer.from(String(signatureHeader));
  const want = Buffer.from(expected);
  if (given.length !== want.length) return false;
  return crypto.timingSafeEqual(given, want);
}

module.exports = { verifyTransaction, verifyWebhookSignature };
