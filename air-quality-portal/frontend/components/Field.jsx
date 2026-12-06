export function Field({ label, error, children, htmlFor, hint }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-slate-400">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClass = (hasError) =>
  [
    'w-full rounded-lg border px-3.5 py-2.5 text-slate-900 placeholder-slate-400',
    'focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600',
    hasError ? 'border-red-400 bg-red-50' : 'border-slate-300 bg-white',
  ].join(' ');
