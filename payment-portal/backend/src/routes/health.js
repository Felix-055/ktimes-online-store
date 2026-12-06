'use strict';

const express = require('express');
const { isDbConnected } = require('../config/db');
const env = require('../config/env');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    env: env.nodeEnv,
    db: isDbConnected() ? 'connected' : 'disconnected',
    paystackConfigured: Boolean(env.paystackSecretKey),
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
