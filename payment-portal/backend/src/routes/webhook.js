'use strict';

const express = require('express');
const { verifyWebhookSignature } = require('../services/paystack');
const { processVerifiedSubmission } = require('../services/submissionService');
const Submission = require('../models/Submission');
const { SERVICE_PRICES } = require('../config/prices');

const router = express.Router();

/**
 * POST /webhook/paystack
 *
 * Paystack calls this server-to-server after a payment settles. It is a
 * safety net: if the browser closed before POST /api/submit-form ran, the
 * webhook still records the paid submission.
 *
 * IMPORTANT: this route is mounted BEFORE the global JSON parser and uses
 * express.raw() so the HMAC signature can be checked against the exact
 * bytes Paystack sent. Never parse the body first.
 */
router.post('/webhook/paystack', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  const signature = req.headers['x-paystack-signature'];

  if (!verifyWebhookSignature(req.body, signature)) {
    console.warn('⚠️  [webhook] Invalid Paystack signature — rejecting.');
    return res.status(401).json({ success: false, message: 'Invalid webhook signature.' });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid JSON payload.' });
  }

  // Always acknowledge quickly so Paystack stops retrying.
  res.status(200).json({ success: true, received: true });

  try {
    if (event.event !== 'charge.success') {
      console.log(`ℹ️  [webhook] Ignoring event "${event.event}".`);
      return;
    }

    const data = event.data || {};
    const reference = data.reference;
    if (!reference) return;

    // If the API route already processed this payment, do nothing.
    const existing = await Submission.findOne({ reference });
    if (existing && existing.status === 'paid') {
      console.log(`ℹ️  [webhook] Reference ${reference} already processed — skipping.`);
      return;
    }

    // We only have Paystack's metadata here. If the original form data was
    // never submitted, we cannot invent it — log it for manual follow-up
    // using the verified customer email/amount from the event.
    if (!existing) {
      console.warn(
        `⚠️  [webhook] Paid reference ${reference} has no form submission yet ` +
          `(email: ${data.customer?.email || 'unknown'}, amount: ${data.amount}). ` +
          'The customer may need to resubmit the form with this reference.'
      );
      return;
    }

    // Re-run the full verification pipeline (idempotent) to send emails etc.
    await processVerifiedSubmission({
      fullName: existing.fullName,
      email: existing.email,
      phone: existing.phone,
      serviceType: existing.serviceType,
      message: existing.message,
      reference,
      amount: data.amount ?? existing.amount,
      currency: data.currency || existing.currency,
    });
    console.log(`✅ [webhook] Reference ${reference} reconciled via webhook.`);
  } catch (err) {
    // Response already sent; log for investigation. Paystack will retry
    // delivery if we had returned a non-2xx, which is why reconciliation
    // is idempotent.
    console.error(`❌ [webhook] Failed to process event: ${err.message}`);
  }
});

module.exports = router;
