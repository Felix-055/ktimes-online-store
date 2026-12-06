'use strict';

const { z } = require('zod');
const { SERVICE_PRICES } = require('../config/prices');

/**
 * Validation for POST /api/submit-form.
 * The frontend validates too, but the backend never trusts the client.
 */
const submitFormSchema = z.object({
  fullName: z
    .string({ required_error: 'Full name is required.' })
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(120),
  email: z
    .string({ required_error: 'Email is required.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(254),
  phone: z
    .string({ required_error: 'Phone number is required.' })
    .trim()
    .min(7, 'Please enter a valid phone number.')
    .max(32)
    .regex(/^[+\d][\d\s()-]*$/, 'Please enter a valid phone number.'),
  serviceType: z.enum(Object.keys(SERVICE_PRICES), {
    errorMap: () => ({ message: 'Please choose a valid service type.' }),
  }),
  message: z.string().trim().max(2000).optional().default(''),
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

function validateSubmitForm(body) {
  const result = submitFormSchema.safeParse(body);
  if (result.success) return { ok: true, data: result.data };
  const errors = {};
  for (const issue of result.error.issues) {
    const field = issue.path.join('.') || 'form';
    if (!errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}

module.exports = { validateSubmitForm, submitFormSchema };
