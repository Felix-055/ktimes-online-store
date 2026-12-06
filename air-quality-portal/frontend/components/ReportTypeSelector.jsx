import { REPORT_TYPES, formatGhs } from '../lib/config.js';

export function ReportTypeSelector({ value, onChange, error }) {
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Report type">
        {REPORT_TYPES.map((report) => {
          const selected = value === report.value;
          return (
            <button
              key={report.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(report.value)}
              className={[
                'rounded-xl border-2 p-4 text-left transition',
                selected
                  ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white hover:border-emerald-100 hover:bg-slate-50',
              ].join(' ')}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-900">{report.label}</span>
                <span
                  className={[
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-xs',
                    selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 text-transparent',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  ✓
                </span>
              </span>
              <span className="mt-1 block text-sm text-slate-500">{report.description}</span>
              <span className="mt-2 block font-semibold text-emerald-700">{formatGhs(report.amount)}</span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
