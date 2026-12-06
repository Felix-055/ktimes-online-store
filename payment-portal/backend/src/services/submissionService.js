'use strict';

const Submission = require('../models/Submission');
const { SERVICE_PRICES, CURRENCY } = require('../config/prices');
const { verifyTransaction } = require('./paystack');
const { sendSubmissionEmails } = require('./email');

/**
 * Core business logic shared by POST /api/submit-form and the Paystack
 * webhook: verify the payment with Paystack, check amount/currency/email,
 * persist the submission idempotently, and send emails exactly once.
 *
 * Throws an Error with `.statusCode` for expected failures (bad reference,
 * unpaid transaction, amount mismatch, …).
 */
async function processVerifiedSubmission({ fullName, email, phone, serviceType, message, reference, amount, currency }) {
  const expected = SERVICE_PRICES[serviceType];
  if (!expected) {
    const err = new Error('Invalid service type.');
    err.statusCode = 400;
    throw err;
  }

  // 1) Verify with Paystack — the only trusted source.
  const tx = await verifyTransaction(reference);

  if (tx.status !== 'success') {
    const err = new Error(`Payment status is "${tx.status || 'unknown'}", not "success".`);
    err.statusCode = 400;
    throw err;
  }

  // 2) Amount + currency must match the price for the chosen service.
  if (Number(tx.amount) !== expected.amount || Number(amount) !== expected.amount) {
    const err = new Error('Payment amount does not match the price for the selected service.');
    err.statusCode = 400;
    throw err;
  }
  if (String(tx.currency || '').toUpperCase() !== CURRENCY || String(currency || CURRENCY).toUpperCase() !== CURRENCY) {
    const err = new Error(`Payment currency must be ${CURRENCY}.`);
    err.statusCode = 400;
    throw err;
  }

  // 3) The email that paid must match the email on the form.
  const paidEmail = String(tx.customer?.email || '').toLowerCase();
  if (paidEmail && paidEmail !== String(email).toLowerCase()) {
    const err = new Error('The email used for payment does not match the email on the form.');
    err.statusCode = 400;
    throw err;
  }

  // 4) Persist idempotently — `reference` has a unique index, so a retry,
  //    a double-click, or a webhook arriving after the API call all land
  //    on the same document instead of creating duplicates.
  let submission = await Submission.findOne({ reference });
  if (!submission) {
    submission = await Submission.create({
      fullName,
      email,
      phone,
      serviceType,
      message: message || '',
      reference,
      amount: expected.amount,
      currency: CURRENCY,
      paystackStatus: tx.status,
      paystackCustomerEmail: paidEmail,
      status: 'paid',
    });
  } else if (submission.status !== 'paid') {
    submission.status = 'paid';
    submission.paystackStatus = tx.status;
    submission.paystackCustomerEmail = paidEmail;
    await submission.save();
  }

  // 5) Send emails once. If they fail, record it — the payment is still paid.
  if (submission.emailStatus !== 'sent') {
    const sent = await sendSubmissionEmails(submission);
    submission.emailStatus = sent ? 'sent' : 'failed';
    submission.emailError = sent ? '' : 'Email delivery failed; see server logs.';
    await submission.save();
  }

  return submission;
}

module.exports = { processVerifiedSubmission };
