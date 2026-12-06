export function Field({ label, error, children, htmlFor }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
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
    'w-full rounded-lg border px-3.5 py-2.5 text-gray-900 placeholder-gray-400',
    'focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500',
    hasError ? 'border-red-400 bg-red-50' : 'border-gray-300 bg-white',
  ].join(' ');
