'use strict';

const { z } = require('zod');
const { REPORT_PRICES } = require('../config/prices');

/** Validation for POST /api/submit-air-quality. Backend never trusts the client. */
const submitAirQualitySchema = z.object({
  reporterName: z
    .string({ required_error: 'Reporter name is required.' })
    .trim()
    .min(2, 'Reporter name must be at least 2 characters.')
    .max(120),
  email: z
    .string({ required_error: 'Email is required.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254),
  location: z
    .string({ required_error: 'Location/City is required.' })
    .trim()
    .min(2, 'Location must be at least 2 characters.')
    .max(200),
  date: z
    .string({ required_error: 'Date is required.' })
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Please enter a valid date.')
    .refine((v) => {
      const d = new Date(v);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      return d <= endOfToday;
    }, 'Date cannot be in the future.'),
  pm25: z
    .number({ required_error: 'PM2.5 reading is required.' })
    .min(0, 'PM2.5 cannot be negative.')
    .max(1000, 'PM2.5 reading looks too high (max 1000 µg/m³).'),
  pm10: z
    .number({ required_error: 'PM10 reading is required.' })
    .min(0, 'PM10 cannot be negative.')
    .max(1000, 'PM10 reading looks too high (max 1000 µg/m³).'),
  notes: z.string().trim().max(2000).optional().default(''),
  reportType: z.enum(Object.keys(REPORT_PRICES), {
    errorMap: () => ({ message: 'Please choose a valid report type.' }),
  }),
  reference: z
    .string({ required_error: 'Payment reference is required.' })
    .trim()
    .min(6, 'Payment reference is too short.')
    .max(128),
  amount: z
    .number({ required_error: 'Payment amount is required.' })
    .int('Amount must be a whole number of pesewas.')
    .positive('Amount must be greater than zero.'),
  currency: z.string().trim().toUpperCase().default('GHS'),
});

function validateSubmitAirQuality(body) {
  const result = submitAirQualitySchema.safeParse(body);
  if (result.success) return { ok: true, data: result.data };
  const errors = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'form';
    if (!errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}

module.exports = { validateSubmitAirQuality, submitAirQualitySchema };
