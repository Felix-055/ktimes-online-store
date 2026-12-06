export function StatusMessage({ type, title, message, reference, onRetry, onReset }) {
  const isSuccess = type === 'success';
  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={[
        'rounded-xl border p-6 text-center',
        isSuccess ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50',
      ].join(' ')}
    >
      <div
        className={[
          'mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full text-2xl text-white',
          isSuccess ? 'bg-green-500' : 'bg-red-500',
        ].join(' ')}
        aria-hidden="true"
      >
        {isSuccess ? '✓' : '!'}
      </div>
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-slate-600">{message}</p>
      {reference && (
        <p className="mt-4 text-sm text-slate-500">
          Payment reference:{' '}
          <code className="rounded bg-white px-2 py-1 font-mono text-slate-800 ring-1 ring-slate-200">{reference}</code>
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-emerald-700 px-5 py-2.5 font-semibold text-white hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          >
            Retry submission
          </button>
        )}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
          >
            {isSuccess ? 'Submit another reading' : 'Start over'}
          </button>
        )}
      </div>
    </div>
  );
}
