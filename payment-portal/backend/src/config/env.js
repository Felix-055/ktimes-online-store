'use strict';

/**
 * Centralised environment config.
 * - In production, missing required variables fail fast at boot so a
 *   misconfigured deploy is obvious instead of silently broken.
 * - In development, missing values only warn, so `/health` still works
 *   locally before you have wired up MongoDB / Paystack / SMTP.
 */

require('dotenv').config();

const REQUIRED_IN_PRODUCTION = [
  'MONGODB_URI',
  'PAYSTACK_SECRET_KEY',
  'FRONTEND_URL',
  'ADMIN_EMAIL',
  'SMTP_HOST',
  'SMTP_USER',
  'SMTP_PASS',
];

function parseOrigins(raw) {
  return String(raw || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || '',
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY || '',
  paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
  frontendOrigins: parseOrigins(process.env.FRONTEND_URL),
  adminEmail: process.env.ADMIN_EMAIL || '',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || process.env.SMTP_USER || '',
  },
};

const missing = REQUIRED_IN_PRODUCTION.filter((key) => !process.env[key]);
if (missing.length > 0) {
  const message = `Missing required environment variable(s): ${missing.join(', ')}`;
  if (env.nodeEnv === 'production') {
    throw new Error(`${message}. Set them in Render → Environment before deploying.`);
  }
  console.warn(`⚠️  [env] ${message} — running in ${env.nodeEnv} mode; related features will return 503.`);
}

module.exports = env;
