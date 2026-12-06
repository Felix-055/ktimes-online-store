'use strict';

/**
 * Single source of truth for report prices (pesewas, GHS).
 * The frontend mirrors these for display; the BACKEND decides what a
 * valid payment is. Keep in sync with `frontend/lib/config.js`.
 */
const REPORT_PRICES = {
  'standard-submission': { label: 'Standard Submission', amount: 5000 }, // GH₵50.00 submission fee
  'premium-report': { label: 'Premium Annual Report', amount: 15000 }, // GH₵150.00 report purchase
};

const CURRENCY = 'GHS';

function formatGhs(pesewas) {
  return `GH₵${(Number(pesewas) / 100).toFixed(2)}`;
}

module.exports = { REPORT_PRICES, CURRENCY, formatGhs };
