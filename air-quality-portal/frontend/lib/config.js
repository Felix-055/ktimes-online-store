/**
 * Frontend config — all values come from NEXT_PUBLIC_* env vars
 * (see .env.example). Prices mirror `backend/src/config/prices.js`
 * for display only; the backend is the source of truth.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');
export const PAYSTACK_PUBLIC_KEY = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '';
export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || 'GHS';

export const REPORT_TYPES = [
  {
    value: 'standard-submission',
    label: 'Standard Submission',
    description: 'Submit your air quality readings for the annual report.',
    amount: 5000,
  },
  {
    value: 'premium-report',
    label: 'Premium Annual Report',
    description: 'Submit readings and receive the full premium annual report.',
    amount: 15000,
  },
];

export function formatGhs(pesewas) {
  return `GH₵${(Number(pesewas) / 100).toFixed(2)}`;
}

export function getReportType(value) {
  return REPORT_TYPES.find((r) => r.value === value) || null;
}

/** Unique, Paystack-safe reference, e.g. AQ-1733…-A1B2C3 */
export function generateReference() {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `AQ-${Date.now()}-${random}`;
}
