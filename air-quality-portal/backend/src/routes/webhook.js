'use strict';

const express = require('express');
const { verifyWebhookSignature } = require('../services/paystack');
const { processVerifiedSubmission } = require('../services/submissionService');
const AirQualitySubmission = require('../models/AirQualitySubmission');

const router = express.Router();

/**
 * POST /webhook/paystack — Paystack server-to-server safety net.
 * Mounted BEFORE the global JSON parser; uses express.raw() so the HMAC
 * signature is checked against the exact bytes Paystack sent.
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

  // Acknowledge quickly so Paystack stops retrying.
  res.status(200).json({ success: true, received: true });

  try {
    if (event.event !== 'charge.success') {
      console.log(`ℹ️  [webhook] Ignoring event "${event.event}".`);
      return;
    }

    const data = event.data || {};
    const reference = data.reference;
    if (!reference) return;

    const existing = await AirQualitySubmission.findOne({ reference });
    if (existing && existing.status === 'paid') {
      console.log(`ℹ️  [webhook] Reference ${reference} already processed — skipping.`);
      return;
    }
    if (!existing) {
      console.warn(
        `⚠️  [webhook] Paid reference ${reference} has no air quality submission yet ` +
          `(email: ${data.customer?.email || 'unknown'}, amount: ${data.amount}). ` +
          'The reporter may need to resubmit the form with this reference.'
      );
      return;
    }

    await processVerifiedSubmission({
      reporterName: existing.reporterName,
      email: existing.email,
      location: existing.location,
      date: existing.date.toISOString().slice(0, 10),
      pm25: existing.pm25,
      pm10: existing.pm10,
      notes: existing.notes,
      reportType: existing.reportType,
      reference,
      amount: data.amount ?? existing.amount,
      currency: data.currency || existing.currency,
    });
    console.log(`✅ [webhook] Reference ${reference} reconciled via webhook.`);
  } catch (err) {
    console.error(`❌ [webhook] Failed to process event: ${err.message}`);
  }
});

module.exports = router;
