import { useCallback, useRef } from 'react';
import PaystackPop from '@paystack/inline-js';
import { PAYSTACK_PUBLIC_KEY, CURRENCY } from '../config.js';

/**
 * Thin wrapper around Paystack's official Inline JS (@paystack/inline-js,
 * the `PaystackPop` class — see its README: `new PaystackPop()` then
 * `.newTransaction({...})`).
 *
 * Usage:
 *   const { initializePayment, isReady } = usePaystack();
 *   initializePayment({ email, amount, reference, onSuccess, onClose, onError });
 *
 * `amount` is in pesewas. `onSuccess` receives the Paystack transaction
 * ({ reference, ... }) — the caller must then POST to the backend, which
 * re-verifies the payment server-side before confirming anything.
 * Paystack's "customer closed/cancelled" callback is `onCancel`; we expose
 * it as `onClose` for readability.
 */
export function usePaystack() {
  const popRef = useRef(null);

  const initializePayment = useCallback(({ email, amount, reference, onSuccess, onClose, onError }) => {
    if (!PAYSTACK_PUBLIC_KEY) {
      throw new Error(
        'Paystack public key is not configured. Set VITE_PAYSTACK_PUBLIC_KEY in your environment.'
      );
    }
    if (!popRef.current) popRef.current = new PaystackPop();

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
