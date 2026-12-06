'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { validateSubmitAirQuality } = require('../utils/validate');
const { processVerifiedSubmission } = require('../services/submissionService');
const { isDbConnected } = require('../config/db');

const router = express.Router();

const submitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many submissions. Please wait a few minutes and try again.' },
});

/**
 * POST /api/submit-air-quality
 * Body: { reporterName, email, location, date, pm25, pm10, notes,
 *         reportType, reference, amount, currency }
 * Called by the frontend AFTER a successful Paystack popup payment.
 * The backend re-verifies the transaction before saving anything.
 */
router.post('/api/submit-air-quality', submitLimiter, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database is not available. Please try again shortly.' });
    }

    const { ok, data, errors } = validateSubmitAirQuality(req.body || {});
    if (!ok) {
      return res.status(400).json({ success: false, message: 'Please fix the highlighted fields.', errors });
    }

    const submission = await processVerifiedSubmission(data);

    return res.status(201).json({
      success: true,
      message: 'Payment verified and air quality data submitted successfully.',
      data: {
        id: submission._id,
        reference: submission.reference,
        status: submission.status,
        amount: submission.amount,
        currency: submission.currency,
        emailStatus: submission.emailStatus,
        createdAt: submission.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
