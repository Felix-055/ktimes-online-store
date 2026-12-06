'use strict';

const AirQualitySubmission = require('../models/AirQualitySubmission');
const { REPORT_PRICES, CURRENCY } = require('../config/prices');
const { verifyTransaction } = require('./paystack');
const { sendSubmissionEmails } = require('./email');

/**
 * Shared by POST /api/submit-air-quality and the Paystack webhook:
 * verify with Paystack → check amount/currency/email → persist
 * idempotently → send emails exactly once.
 * Throws an Error with `.statusCode` for expected failures.
 */
async function processVerifiedSubmission(data) {
  const { email, reference, amount, currency, reportType } = data;
  const expected = REPORT_PRICES[reportType];
  if (!expected) {
    const err = new Error('Invalid report type.');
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

  // 2) Amount + currency must match the price for the chosen report type.
  if (Number(tx.amount) !== expected.amount || Number(amount) !== expected.amount) {
    const err = new Error('Payment amount does not match the price for the selected report type.');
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

  // 4) Persist idempotently (unique `reference` index).
  let submission = await AirQualitySubmission.findOne({ reference });
  if (!submission) {
    submission = await AirQualitySubmission.create({
      reporterName: data.reporterName,
      email,
      location: data.location,
      date: data.date,
      pm25: data.pm25,
      pm10: data.pm10,
      notes: data.notes || '',
      reportType,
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

  // 5) Send emails once; record failure without failing the payment.
  if (submission.emailStatus !== 'sent') {
    const sent = await sendSubmissionEmails(submission);
    submission.emailStatus = sent ? 'sent' : 'failed';
    submission.emailError = sent ? '' : 'Email delivery failed; see server logs.';
    await submission.save();
  }

  return submission;
}

module.exports = { processVerifiedSubmission };
