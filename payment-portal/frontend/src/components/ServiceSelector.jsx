import { SERVICES, formatGhs } from '../config.js';

export function ServiceSelector({ value, onChange, error }) {
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Service type">
        {SERVICES.map((service) => {
          const selected = value === service.value;
          return (
            <button
              key={service.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(service.value)}
              className={[
                'rounded-xl border-2 p-4 text-left transition',
                selected
                  ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                  : 'border-gray-200 bg-white hover:border-brand-100 hover:bg-gray-50',
              ].join(' ')}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="font-semibold text-gray-900">{service.label}</span>
                <span
                  className={[
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
                    selected ? 'border-brand-500 bg-brand-500 text-white' : 'border-gray-300 text-transparent',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  ✓
                </span>
              </span>
              <span className="mt-1 block text-sm text-gray-500">{service.description}</span>
              <span className="mt-2 block font-semibold text-brand-700">{formatGhs(service.amount)}</span>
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
