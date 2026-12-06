'use strict';

const mongoose = require('mongoose');
const { SERVICE_PRICES } = require('../config/prices');

const submissionSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 32 },
    serviceType: {
      type: String,
      required: true,
      enum: Object.keys(SERVICE_PRICES),
    },
    message: { type: String, trim: true, maxlength: 2000, default: '' },

    // Paystack payment details (verified server-side, never trusted blindly)
    reference: { type: String, required: true, unique: true, index: true, trim: true },
    amount: { type: Number, required: true, min: 0 }, // pesewas
    currency: { type: String, required: true, uppercase: true, default: 'GHS' },
    paystackStatus: { type: String, default: '' },
    paystackCustomerEmail: { type: String, default: '' },

    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'flagged'],
      default: 'pending',
      index: true,
    },
    emailStatus: {
      type: String,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending',
    },
    emailError: { type: String, default: '' },
  },
  { timestamps: true }
);

submissionSchema.index({ email: 1, createdAt: -1 });

module.exports = mongoose.models.Submission || mongoose.model('Submission', submissionSchema);
