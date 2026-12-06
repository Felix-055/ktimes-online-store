import { useMemo, useState } from 'react';
import { CURRENCY, formatGhs, generateReference, getService } from './config.js';
import { submitForm } from './lib/api.js';
import { usePaystack } from './hooks/usePaystack.js';
import { Field, inputClass } from './components/Field.jsx';
import { StepIndicator } from './components/StepIndicator.jsx';
import { ServiceSelector } from './components/ServiceSelector.jsx';
import { StatusMessage } from './components/StatusMessage.jsx';

const INITIAL_FORM = { fullName: '', email: '', phone: '', serviceType: '', message: '' };

function validateStep(step, form) {
  const errors = {};
  if (step === 1) {
    if (form.fullName.trim().length < 2) errors.fullName = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Please enter a valid email address.';
    if (form.phone.trim().length < 7) errors.phone = 'Please enter a valid phone number.';
  }
  if (step === 2 && !getService(form.serviceType)) {
    errors.serviceType = 'Please choose a service type.';
  }
  return errors;
}

export default function App() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [reference, setReference] = useState(() => generateReference());
  const [phase, setPhase] = useState('form'); // form | submitting | success | error
  const [errorMessage, setErrorMessage] = useState('');
  const [paidReference, setPaidReference] = useState('');

  const { initializePayment, isReady } = usePaystack();
  const service = useMemo(() => getService(form.serviceType), [form.serviceType]);

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const next = () => {
    const errs = validateStep(step, form);
    if (Object.keys(errs).length > 0) return setErrors(errs);
    setErrors({});
    setStep((s) => Math.min(s + 1, 3));
  };

  const back = () => setStep((s) => Math.max(s - 1, 1));

  /** POST the (already paid) form to the backend for verification. */
  async function sendToBackend(ref) {
    setPhase('submitting');
    setErrorMessage('');
    try {
      await submitForm({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        serviceType: form.serviceType,
        message: form.message.trim(),
        reference: ref,
        amount: service.amount,
        currency: CURRENCY,
      });
      setPaidReference(ref);
      setPhase('success');
    } catch (err) {
      // Payment may have succeeded but the backend call failed (offline,
      // server down, validation mismatch). Keep the reference so the user
      // can retry the submission WITHOUT paying again — the backend is
      // idempotent on `reference`.
      setPaidReference(ref);
      setErrorMessage(err.message || 'Submission failed. Please try again.');
      setPhase('error');
    }
  }

  /** Open the Paystack popup. Only a backend-confirmed success shows ✓. */
  function handlePay() {
    if (!service) return;
    try {
      initializePayment({
        email: form.email.trim(),
        amount: service.amount,
        reference,
        onSuccess: (transaction) => sendToBackend(transaction.reference || reference),
        onClose: () => {
          setErrorMessage('Payment window closed before completion. No charge was made — you can try again.');
          setPhase('error');
          setPaidReference('');
        },
        onError: (error) => {
          setErrorMessage(error?.message || 'Paystack could not start the payment. Please try again.');
          setPhase('error');
          setPaidReference('');
        },
      });
    } catch (err) {
      setErrorMessage(err.message);
      setPhase('error');
    }
  }

  function resetAll() {
    setForm(INITIAL_FORM);
    setErrors({});
    setStep(1);
    setReference(generateReference());
    setPaidReference('');
    setErrorMessage('');
    setPhase('form');
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-brand-700 text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
          <div>
            <p className="text-lg font-bold tracking-tight">KTIMES</p>
            <p className="text-sm text-brand-100">Form Submission &amp; Payment Portal</p>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">Secure payment via Paystack</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:p-8">
          {phase === 'success' && (
            <StatusMessage
              type="success"
              title="Payment confirmed 🎉"
              message="Thank you! Your payment was verified and your form has been submitted. A confirmation email is on its way to you."
              reference={paidReference}
              onReset={resetAll}
            />
          )}

          {phase === 'error' && (
            <StatusMessage
              type="error"
              title="Something went wrong"
              message={errorMessage}
              reference={paidReference || undefined}
              onRetry={paidReference ? () => sendToBackend(paidReference) : undefined}
              onReset={resetAll}
            />
          )}

          {(phase === 'form' || phase === 'submitting') && (
            <>
              <StepIndicator step={step} />

              {step === 1 && (
                <form
                  className="mt-8 space-y-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    next();
                  }}
                  noValidate
                >
                  <h1 className="text-2xl font-bold text-gray-900">Your details</h1>
                  <Field label="Full name" htmlFor="fullName" error={errors.fullName}>
                    <input
                      id="fullName"
                      name="fullName"
                      autoComplete="name"
                      placeholder="e.g. Ama Serwaa"
                      value={form.fullName}
                      onChange={(e) => setField('fullName', e.target.value)}
                      className={inputClass(errors.fullName)}
                    />
                  </Field>
                  <Field label="Email address" htmlFor="email" error={errors.email}>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={(e) => setField('email', e.target.value)}
                      className={inputClass(errors.email)}
                    />
                  </Field>
                  <Field label="Phone number" htmlFor="phone" error={errors.phone}>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+233 24 123 4567"
                      value={form.phone}
                      onChange={(e) => setField('phone', e.target.value)}
                      className={inputClass(errors.phone)}
                    />
                  </Field>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-brand-600 px-5 py-3 font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 sm:w-auto"
                  >
                    Continue →
                  </button>
                </form>
              )}

              {step === 2 && (
                <form
                  className="mt-8 space-y-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    next();
                  }}
                  noValidate
                >
                  <h1 className="text-2xl font-bold text-gray-900">Choose a service</h1>
                  <ServiceSelector value={form.serviceType} onChange={(v) => setField('serviceType', v)} error={errors.serviceType} />
                  <Field label="Message (optional)" htmlFor="message">
                    <textarea
                      id="message"
                      name="message"
                      rows={4}
                      placeholder="Tell us a little more about what you need…"
                      value={form.message}
                      onChange={(e) => setField('message', e.target.value)}
                      className={inputClass(false)}
                    />
                  </Field>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={back}
                      className="rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-brand-600 px-5 py-3 font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 sm:flex-none"
                    >
                      Review &amp; pay →
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && service && (
                <div className="mt-8 space-y-6">
                  <h1 className="text-2xl font-bold text-gray-900">Review &amp; pay</h1>
                  <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                    {[
                      ['Name', form.fullName],
                      ['Email', form.email],
                      ['Phone', form.phone],
                      ['Service', service.label],
                      ['Message', form.message || '—'],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
                        <dt className="font-medium text-gray-500">{k}</dt>
                        <dd className="text-right text-gray-900">{v}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-4 px-4 py-3 text-base">
                      <dt className="font-semibold text-gray-900">Total to pay</dt>
                      <dd className="font-bold text-brand-700">{formatGhs(service.amount)}</dd>
                    </div>
                  </dl>

                  {!isReady && (
                    <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
                      Payments are not configured yet — set <code>VITE_PAYSTACK_PUBLIC_KEY</code> in the environment (see DEPLOYMENT.md).
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={back}
                      disabled={phase === 'submitting'}
                      className="rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handlePay}
                      disabled={!isReady || phase === 'submitting'}
                      className="flex-1 rounded-lg bg-brand-600 px-5 py-3 font-semibold text-white hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none sm:px-8"
                    >
                      {phase === 'submitting' ? 'Verifying payment…' : `Pay ${formatGhs(service.amount)} with Paystack`}
                    </button>
                  </div>
                  <p className="text-xs text-gray-400">
                    You will be redirected to Paystack to complete payment. Your form is only submitted after the payment is verified by our server.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          Payments are processed securely by Paystack. Never share your card details with anyone — only pay on the Paystack popup.
        </p>
      </main>
    </div>
  );
}
