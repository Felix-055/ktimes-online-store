/**
 * Frontend config — all values come from Vite env vars (see .env.example).
 * Service prices mirror `backend/src/config/prices.js` for display only;
 * the backend is the source of truth and rejects mismatched amounts.
 */
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');
export const PAYSTACK_PUBLIC_KEY = import.meta.env.VITE_PAYSTACK_PUBLIC_KEY || '';
export const CURRENCY = import.meta.env.VITE_CURRENCY || 'GHS';

export const SERVICES = [
  { value: 'general-enquiry', label: 'General Enquiry', description: 'Send us a message or question.', amount: 5000 },
  { value: 'consultation', label: 'Consultation', description: 'A one-on-one consultation session.', amount: 15000 },
  { value: 'business-registration', label: 'Business Registration', description: 'Register your business with our help.', amount: 20000 },
  { value: 'premium-support', label: 'Premium Support', description: 'Priority support and follow-up.', amount: 30000 },
];

export function formatGhs(pesewas) {
  return `GH₵${(Number(pesewas) / 100).toFixed(2)}`;
}

export function getService(value) {
  return SERVICES.find((s) => s.value === value) || null;
}

/** Unique, Paystack-safe payment reference, e.g. KTIMES-1733…-A1B2C3 */
export function generateReference() {
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `KTIMES-${Date.now()}-${random}`;
}
