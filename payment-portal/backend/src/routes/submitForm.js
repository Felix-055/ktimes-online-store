'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { validateSubmitForm } = require('../utils/validate');
const { processVerifiedSubmission } = require('../services/submissionService');
const { isDbConnected } = require('../config/db');

const router = express.Router();

const submitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many submissions. Please wait a few minutes and try again.' },
});

/**
 * POST /api/submit-form
 * Body: { fullName, email, phone, serviceType, message, reference, amount, currency }
 * The frontend calls this AFTER a successful Paystack popup payment.
 * The backend re-verifies the transaction with Paystack before saving.
 */
router.post('/api/submit-form', submitLimiter, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({ success: false, message: 'Database is not available. Please try again shortly.' });
    }

    const { ok, data, errors } = validateSubmitForm(req.body || {});
    if (!ok) {
      return res.status(400).json({ success: false, message: 'Please fix the highlighted fields.', errors });
    }

    const submission = await processVerifiedSubmission(data);

    return res.status(201).json({
      success: true,
      message: 'Payment verified and form submitted successfully.',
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
