'use client';

import { useCallback, useRef } from 'react';
import { PAYSTACK_PUBLIC_KEY, CURRENCY } from '../lib/config.js';

/**
 * Wrapper around Paystack's official Inline JS (@paystack/inline-js,
 * the `PaystackPop` class: `new PaystackPop()` → `.newTransaction({...})`).
 *
 * The library is loaded with a dynamic `import()` inside
 * `initializePayment` (not at module top level) because it touches
 * `window` — a static import would break Next.js server-side
 * prerendering with "window is not defined".
 *
 * initializePayment({ email, amount, reference, onSuccess, onClose, onError })
 * `amount` is in pesewas. `onSuccess` receives { reference, ... } — the
 * caller must then POST to the backend, which re-verifies server-side.
 */
export function usePaystack() {
  const popRef = useRef(null);

  const initializePayment = useCallback(async ({ email, amount, reference, onSuccess, onClose, onError }) => {
    if (!PAYSTACK_PUBLIC_KEY) {
      throw new Error(
        'Paystack public key is not configured. Set NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY in your environment.'
      );
    }
    if (!popRef.current) {
      const { default: PaystackPop } = await import('@paystack/inline-js');
      popRef.current = new PaystackPop();
    }

    popRef.current.newTransaction({
      key: PAYSTACK_PUBLIC_KEY,
      email,
      amount: Number(amount),
      currency: CURRENCY,
      ref: reference,
      onSuccess: (transaction) => onSuccess?.(transaction),
      onCancel: () => onClose?.(),
      onError: (error) => onError?.(error),
    });
  }, []);

  return { initializePayment, isReady: Boolean(PAYSTACK_PUBLIC_KEY) };
}
