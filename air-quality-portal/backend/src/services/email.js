'use strict';

const nodemailer = require('nodemailer');
const env = require('../config/env');
const { REPORT_PRICES, formatGhs } = require('../config/prices');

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

function reportLabel(submission) {
  return REPORT_PRICES[submission.reportType]?.label || submission.reportType;
}

function readingDate(submission) {
  const d = new Date(submission.date);
  return Number.isNaN(d.getTime()) ? String(submission.date) : d.toISOString().slice(0, 10);
}

function buildUserEmail(submission) {
  const amount = formatGhs(submission.amount);
  const text = [
    `Hello ${submission.reporterName},`,
    '',
    `Thank you — your air quality submission for ${submission.location} (${readingDate(submission)}) was received and your payment of ${amount} was confirmed.`,
    `PM2.5: ${submission.pm25} µg/m³ | PM10: ${submission.pm10} µg/m³`,
    `Report type: ${reportLabel(submission)}`,
    `Payment reference: ${submission.reference}`,
    '',
    'Your data has been recorded for the Annual Air Quality Report.',
    '',
    '— Air Quality Portal',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111">
      <h2>Air quality submission received ✅</h2>
      <p>Hello ${escapeHtml(submission.reporterName)},</p>
      <p>Thank you — your submission for <strong>${escapeHtml(submission.location)}</strong>
      on <strong>${escapeHtml(readingDate(submission))}</strong> was received and your payment of
      <strong>${escapeHtml(amount)}</strong> (${escapeHtml(reportLabel(submission))}) was confirmed.</p>
      <table style="border-collapse:collapse;width:100%">
        <tr><td style="padding:6px 10px;border:1px solid #ddd"><strong>PM2.5</strong></td><td style="padding:6px 10px;border:1px solid #ddd">${escapeHtml(submission.pm25)} µg/m³</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #ddd"><strong>PM10</strong></td><td style="padding:6px 10px;border:1px solid #ddd">${escapeHtml(submission.pm10)} µg/m³</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #ddd"><strong>Reference</strong></td><td style="padding:6px 10px;border:1px solid #ddd"><code>${escapeHtml(submission.reference)}</code></td></tr>
      </table>
      <p>Your data has been recorded for the Annual Air Quality Report.</p>
      <hr />
      <p style="color:#666;font-size:12px">Air Quality Portal — please keep your payment reference for any enquiry.</p>
    </div>`;
  return { text, html };
}

function buildAdminEmail(submission) {
  const amount = formatGhs(submission.amount);
  const rows = [
    ['Reporter', submission.reporterName],
    ['Email', submission.email],
    ['Location/City', submission.location],
    ['Date', readingDate(submission)],
    ['PM2.5', `${submission.pm25} µg/m³`],
    ['PM10', `${submission.pm10} µg/m³`],
    ['Notes', submission.notes || '—'],
    ['Report type', reportLabel(submission)],
    ['Amount', `${amount} (${submission.currency})`],
    ['Reference', submission.reference],
  ];
  const text = ['New paid air quality submission', '--------------------------------', ...rows.map(([k, v]) => `${k}: ${v}`)].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111">
      <h2>New paid air quality submission</h2>
      <table style="border-collapse:collapse;width:100%">
        ${rows.map(([k, v]) => `<tr><td style="padding:6px 10px;border:1px solid #ddd"><strong>${escapeHtml(k)}</strong></td><td style="padding:6px 10px;border:1px solid #ddd">${escapeHtml(v)}</td></tr>`).join('')}
      </table>
    </div>`;
  return { text, html };
}

/**
 * Send user confirmation + admin alert. Never throws — a payment must not
 * be reported as failed just because email is down; the caller records
 * `emailStatus` instead. Returns true only if both sends succeeded.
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
      subject: `Air quality submission confirmed — ${submission.reference}`,
      text: userMail.text,
      html: userMail.html,
    });

    if (env.adminEmail) {
      const adminMail = buildAdminEmail(submission);
      await tx.sendMail({
        from: env.smtp.from,
        to: env.adminEmail,
        replyTo: submission.email,
        subject: `New air quality submission: ${submission.location} — ${submission.reference}`,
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
