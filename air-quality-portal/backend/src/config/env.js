'use strict';

/**
 * Centralised environment config.
 * Production: missing required vars fail fast at boot.
 * Development: missing vars only warn, so `/health` still works locally.
 */

require('dotenv').config();

const REQUIRED_IN_PRODUCTION = [
  'DATABASE_URL',
  'PAYSTACK_SECRET_KEY',
  'FRONTEND_URL',
  'ADMIN_EMAIL',
  'SMTP_HOST',
  'SMTP_USER',
  'SMTP_PASS',
];

function parseOrigins(raw) {
  return String(raw || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  databaseUrl: process.env.DATABASE_URL || '',
  paystackSecretKey: process.env.PAYSTACK_SECRET_KEY || '',
  paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || '',
  // Webhook HMAC secret; falls back to the secret key (Paystack's default).
  paystackWebhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY || '',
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
