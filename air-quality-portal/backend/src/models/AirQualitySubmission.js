'use strict';

const mongoose = require('mongoose');
const { REPORT_PRICES } = require('../config/prices');

const airQualitySubmissionSchema = new mongoose.Schema(
  {
    reporterName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    date: { type: Date, required: true },
    pm25: { type: Number, required: true, min: 0, max: 1000 },
    pm10: { type: Number, required: true, min: 0, max: 1000 },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    reportType: { type: String, required: true, enum: Object.keys(REPORT_PRICES) },

    reference: { type: String, required: true, unique: true, index: true, trim: true },
    amount: { type: Number, required: true, min: 0 }, // pesewas
    currency: { type: String, required: true, uppercase: true, default: 'GHS' },
    paystackStatus: { type: String, default: '' },
    paystackCustomerEmail: { type: String, default: '' },

    status: { type: String, enum: ['pending', 'paid', 'failed', 'flagged'], default: 'pending', index: true },
    emailStatus: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
    emailError: { type: String, default: '' },
  },
  { timestamps: true }
);

airQualitySubmissionSchema.index({ location: 1, date: -1 });
airQualitySubmissionSchema.index({ email: 1, createdAt: -1 });

module.exports =
  mongoose.models.AirQualitySubmission ||
  mongoose.model('AirQualitySubmission', airQualitySubmissionSchema);
