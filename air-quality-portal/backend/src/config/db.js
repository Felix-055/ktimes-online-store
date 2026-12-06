'use strict';

const mongoose = require('mongoose');
const env = require('./env');

/** Connect to MongoDB (DATABASE_URL) with startup retries. */
async function connectDb(retries = 3) {
  if (!env.databaseUrl) {
    console.warn('⚠️  [db] DATABASE_URL not set — skipping database connection.');
    return false;
  }
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await mongoose.connect(env.databaseUrl, { serverSelectionTimeoutMS: 8000 });
      console.log('✅ [db] Connected to MongoDB');
      return true;
    } catch (err) {
      console.error(`❌ [db] Connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt === retries) {
        if (env.nodeEnv === 'production') throw err;
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
  return false;
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDb, isDbConnected };
