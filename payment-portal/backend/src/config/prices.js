'use strict';

/**
 * Single source of truth for service prices (amounts in pesewas, GHS).
 * The frontend mirrors these values for display, but the BACKEND decides
 * what a valid payment is — a client cannot pay less by editing its code.
 * Keep this map in sync with `frontend/src/config.js`.
 */
const SERVICE_PRICES = {
  'general-enquiry': { label: 'General Enquiry', amount: 5000 }, // GH₵50.00
  consultation: { label: 'Consultation', amount: 15000 }, // GH₵150.00
  'business-registration': { label: 'Business Registration', amount: 20000 }, // GH₵200.00
  'premium-support': { label: 'Premium Support', amount: 30000 }, // GH₵300.00
};

const CURRENCY = 'GHS';

function formatGhs(pesewas) {
  return `GH₵${(Number(pesewas) / 100).toFixed(2)}`;
}

module.exports = { SERVICE_PRICES, CURRENCY, formatGhs };
