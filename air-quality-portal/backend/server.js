'use strict';

/**
 * Annual Air Quality Recording & Reporting Portal — API server
 * Express · Paystack verification · MongoDB (Mongoose) · nodemailer
 *
 * Start: npm start   (Render runs this via Procfile / startCommand)
 * Dev:   npm run dev
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const env = require('./src/config/env');
const { connectDb } = require('./src/config/db');
const healthRoutes = require('./src/routes/health');
const submitAirQualityRoutes = require('./src/routes/submitAirQuality');
const webhookRoutes = require('./src/routes/webhook');
const { notFound, errorHandler } = require('./src/middleware/errorHandler');

const app = express();

app.use(helmet());

// CORS: strictly allow ONLY the configured frontend origin(s).
// FRONTEND_URL e.g. https://www.yourdomain.com (comma-separated list supported).
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // curl / health / server-to-server
      if (env.frontendOrigins.includes(origin)) return callback(null, true);
      const err = new Error(`Origin "${origin}" is not allowed by CORS.`);
      err.statusCode = 403;
      return callback(err);
    },
    credentials: false,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Webhook BEFORE the JSON parser (needs the raw body for HMAC).
app.use(webhookRoutes);

app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true, limit: '256kb' }));

app.use(healthRoutes);
app.use(submitAirQualityRoutes);

app.use(notFound);
app.use(errorHandler);

async function start() {
  await connectDb();
  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`🚀 Air Quality API listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
    console.log(`   CORS allowed origins: ${env.frontendOrigins.join(', ')}`);
  });

  const shutdown = (signal) => {
    console.log(`\n${signal} received — shutting down gracefully…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  start().catch((err) => {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = app;
