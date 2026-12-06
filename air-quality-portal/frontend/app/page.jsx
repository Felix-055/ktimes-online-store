import { AirQualityForm } from '../components/AirQualityForm.jsx';

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <header className="bg-emerald-800 text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5">
          <div>
            <p className="text-lg font-bold tracking-tight">Air Quality Portal</p>
            <p className="text-sm text-emerald-100">Annual Recording &amp; Reporting</p>
          </div>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">Secure payment via Paystack</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">Air Quality Data Submission</h1>
          <p className="mt-2 text-slate-600">
            Field agents and reporters: record your PM2.5 and PM10 readings below, pay the submission fee or premium
            report fee via Paystack, and receive instant email confirmation.
          </p>
          <div className="mt-8">
            <AirQualityForm />
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Payments are processed securely by Paystack. Never share your card details with anyone — only pay on the Paystack popup.
        </p>
      </main>
    </div>
  );
}
