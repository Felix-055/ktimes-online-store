'use client';

import { useMemo, useState } from 'react';
import { CURRENCY, formatGhs, generateReference, getReportType } from '../lib/config.js';
import { submitAirQuality } from '../lib/api.js';
import { usePaystack } from '../hooks/usePaystack.js';
import { Field, inputClass } from './Field.jsx';
import { ReportTypeSelector } from './ReportTypeSelector.jsx';
import { StatusMessage } from './StatusMessage.jsx';

const INITIAL_FORM = {
  reporterName: '',
  email: '',
  location: '',
  date: '',
  pm25: '',
  pm10: '',
  notes: '',
  reportType: '',
};

function validate(form) {
  const errors = {};
  if (form.reporterName.trim().length < 2) errors.reporterName = 'Please enter the reporter name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Please enter a valid email address.';
  if (form.location.trim().length < 2) errors.location = 'Please enter the location / city.';
  if (!form.date) errors.date = 'Please choose the measurement date.';
  else if (new Date(form.date) > new Date(new Date().toDateString())) errors.date = 'Date cannot be in the future.';
  const pm25 = Number(form.pm25);
  const pm10 = Number(form.pm10);
  if (form.pm25 === '' || Number.isNaN(pm25) || pm25 < 0 || pm25 > 1000)
    errors.pm25 = 'Enter a PM2.5 reading between 0 and 1000 µg/m³.';
  if (form.pm10 === '' || Number.isNaN(pm10) || pm10 < 0 || pm10 > 1000)
    errors.pm10 = 'Enter a PM10 reading between 0 and 1000 µg/m³.';
  if (!getReportType(form.reportType)) errors.reportType = 'Please choose a report type.';
  return errors;
}

export function AirQualityForm() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [reference, setReference] = useState(() => generateReference());
  const [phase, setPhase] = useState('form'); // form | submitting | success | error
  const [errorMessage, setErrorMessage] = useState('');
  const [paidReference, setPaidReference] = useState('');

  const { initializePayment, isReady } = usePaystack();
  const report = useMemo(() => getReportType(form.reportType), [form.reportType]);

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  async function sendToBackend(ref) {
    setPhase('submitting');
    setErrorMessage('');
    try {
      await submitAirQuality({
        reporterName: form.reporterName.trim(),
        email: form.email.trim(),
        location: form.location.trim(),
        date: form.date,
        pm25: Number(form.pm25),
        pm10: Number(form.pm10),
        notes: form.notes.trim(),
        reportType: form.reportType,
        reference: ref,
        amount: report.amount,
        currency: CURRENCY,
      });
      setPaidReference(ref);
      setPhase('success');
    } catch (err) {
      // Payment may have succeeded but the backend call failed — keep the
      // reference so the user can retry WITHOUT paying again (idempotent).
      setPaidReference(ref);
      setErrorMessage(err.message || 'Submission failed. Please try again.');
      setPhase('error');
    }
  }

  async function handlePay() {
    const errs = validate(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      document.getElementById(Object.keys(errs)[0])?.focus();
      return;
    }
    try {
      await initializePayment({
        email: form.email.trim(),
        amount: report.amount,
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
    setReference(generateReference());
    setPaidReference('');
    setErrorMessage('');
    setPhase('form');
  }

  if (phase === 'success') {
    return (
      <StatusMessage
        type="success"
        title="Submission confirmed 🎉"
        message="Thank you! Your payment was verified and your air quality data has been recorded. A confirmation email is on its way to you."
        reference={paidReference}
        onReset={resetAll}
      />
    );
  }

  if (phase === 'error') {
    return (
      <StatusMessage
        type="error"
        title="Something went wrong"
        message={errorMessage}
        reference={paidReference || undefined}
        onRetry={paidReference ? () => sendToBackend(paidReference) : undefined}
        onReset={resetAll}
      />
    );
  }

  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        handlePay();
      }}
      noValidate
    >
      {/* Reporter details */}
      <fieldset className="space-y-5">
        <legend className="text-lg font-bold text-slate-900">Reporter details</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Reporter Name" htmlFor="reporterName" error={errors.reporterName}>
            <input
              id="reporterName"
              autoComplete="name"
              placeholder="e.g. Kwame Mensah"
              value={form.reporterName}
              onChange={(e) => setField('reporterName', e.target.value)}
              className={inputClass(errors.reporterName)}
            />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              className={inputClass(errors.email)}
            />
          </Field>
        </div>
      </fieldset>

      {/* Measurement */}
      <fieldset className="space-y-5">
        <legend className="text-lg font-bold text-slate-900">Measurement</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Location / City" htmlFor="location" error={errors.location}>
            <input
              id="location"
              placeholder="e.g. Accra"
              value={form.location}
              onChange={(e) => setField('location', e.target.value)}
              className={inputClass(errors.location)}
            />
          </Field>
          <Field label="Date" htmlFor="date" error={errors.date}>
            <input
              id="date"
              type="date"
              value={form.date}
              onChange={(e) => setField('date', e.target.value)}
              className={inputClass(errors.date)}
            />
          </Field>
          <Field label="PM2.5 (µg/m³)" htmlFor="pm25" error={errors.pm25} hint="Fine particles ≤ 2.5 µm">
            <input
              id="pm25"
              type="number"
              inputMode="decimal"
              min="0"
              max="1000"
              step="0.1"
              placeholder="e.g. 42.5"
              value={form.pm25}
              onChange={(e) => setField('pm25', e.target.value)}
              className={inputClass(errors.pm25)}
            />
          </Field>
          <Field label="PM10 (µg/m³)" htmlFor="pm10" error={errors.pm10} hint="Particles ≤ 10 µm">
            <input
              id="pm10"
              type="number"
              inputMode="decimal"
              min="0"
              max="1000"
              step="0.1"
              placeholder="e.g. 88"
              value={form.pm10}
              onChange={(e) => setField('pm10', e.target.value)}
              className={inputClass(errors.pm10)}
            />
          </Field>
        </div>
        <Field label="Notes (optional)" htmlFor="notes">
          <textarea
            id="notes"
            rows={3}
            placeholder="Weather conditions, nearby sources, instrument used…"
            value={form.notes}
            onChange={(e) => setField('notes', e.target.value)}
            className={inputClass(false)}
          />
        </Field>
      </fieldset>

      {/* Report type + payment */}
      <fieldset className="space-y-5">
        <legend className="text-lg font-bold text-slate-900">Report type &amp; payment</legend>
        <ReportTypeSelector value={form.reportType} onChange={(v) => setField('reportType', v)} error={errors.reportType} />

        {!isReady && (
          <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
            Payments are not configured yet — set <code>NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY</code> in the environment (see DEPLOYMENT.md).
          </p>
        )}

        <button
          type="submit"
          disabled={!isReady || phase === 'submitting'}
          className="w-full rounded-lg bg-emerald-700 px-5 py-3.5 font-semibold text-white hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {phase === 'submitting'
            ? 'Verifying payment…'
            : report
              ? `Pay ${formatGhs(report.amount)} with Paystack & submit`
              : 'Pay with Paystack & submit'}
        </button>
        <p className="text-xs text-slate-400">
          You will be redirected to Paystack to complete payment. Your readings are only recorded after the payment is verified by our server.
        </p>
      </fieldset>
    </form>
  );
}
