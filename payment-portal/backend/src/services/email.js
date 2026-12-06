'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');
const { SERVICE_PRICES, formatGhs } = require('../config/prices');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) return null;
  transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  return transporter;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serviceLabel(submission) {
  return SERVICE_PRICES[submission.serviceType]?.label || submission.serviceType;
}

function buildUserEmail(submission) {
  const amount = formatGhs(submission.amount);
  const text = [
    `Hello ${submission.fullName},`,
    '',
    `Thank you — your payment of ${amount} for "${serviceLabel(submission)}" was received successfully.`,
    `Payment reference: ${submission.reference}`,
    '',
    'We have received your form submission and will follow up shortly.',
    '',
    '— KTIMES Portal',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111">
      <h2>Payment received ✅</h2>
      <p>Hello ${escapeHtml(submission.fullName)},</p>
      <p>Thank you — your payment of <strong>${escapeHtml(amount)}</strong> for
      <strong>${escapeHtml(serviceLabel(submission))}</strong> was received successfully.</p>
      <p>Payment reference: <code>${escapeHtml(submission.reference)}</code></p>
      <p>We have received your form submission and will follow up shortly.</p>
      <hr />
      <p style="color:#666;font-size:12px">KTIMES Portal — please keep your payment reference for any enquiry.</p>
    </div>`;

  return { text, html };
}

function buildAdminEmail(submission) {
  const amount = formatGhs(submission.amount);
  const lines = [
    'New paid form submission',
    '--------------------------',
    `Name: ${submission.fullName}`,
    `Email: ${submission.email}`,
    `Phone: ${submission.phone}`,
    `Service: ${serviceLabel(submission)}`,
    `Amount: ${amount} (${submission.currency})`,
    `Reference: ${submission.reference}`,
    `Message: ${submission.message || '—'}`,
  ];
  const text = lines.join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111">
      <h2>New paid form submission</h2>
      <table style="border-collapse:collapse;width:100%">
        ${[
          ['Name', submission.fullName],
          ['Email', submission.email],
          ['Phone', submission.phone],
          ['Service', serviceLabel(submission)],
          ['Amount', `${amount} (${escapeHtml(submission.currency)})`],
          ['Reference', submission.reference],
          ['Message', submission.message || '—'],
        ]
          .map(([k, v]) => `<tr><td style="padding:6px 10px;border:1px solid #ddd"><strong>${escapeHtml(k)}</strong></td><td style="padding:6px 10px;border:1px solid #ddd">${escapeHtml(v)}</td></tr>`)
          .join('')}
      </table>
    </div>`;
  return { text, html };
}

/**
 * Send the user confirmation + admin notification.
 * Returns true if both were sent, false if SMTP is not configured or a send
 * failed. Never throws — a payment must not be reported as failed just
 * because email is down; the caller records `emailStatus` instead.
 */
async function sendSubmissionEmails(submission) {
  const tx = getTransporter();
  if (!tx) {
    console.warn('⚠️  [email] SMTP not configured — skipping emails.');
    return false;
  }
  try {
    const userMail = buildUserEmail(submission);
    await tx.sendMail({
      from: env.smtp.from,
      to: submission.email,
      subject: `Payment confirmed — ${submission.reference}`,
      text: userMail.text,
      html: userMail.html,
    });

    if (env.adminEmail) {
      const adminMail = buildAdminEmail(submission);
      await tx.sendMail({
        from: env.smtp.from,
        to: env.adminEmail,
        replyTo: submission.email,
        subject: `New paid submission: ${serviceLabel(submission)} — ${submission.reference}`,
        text: adminMail.text,
        html: adminMail.html,
      });
    }
    console.log(`✅ [email] Confirmation sent for reference ${submission.reference}`);
    return true;
  } catch (err) {
    console.error(`❌ [email] Failed to send emails for ${submission.reference}: ${err.message}`);
    return false;
  }
}

module.exports = { sendSubmissionEmails, escapeHtml };
