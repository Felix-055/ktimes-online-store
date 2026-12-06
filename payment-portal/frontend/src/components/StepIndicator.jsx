const STEPS = ['Your details', 'Service', 'Review & pay'];

export function StepIndicator({ step }) {
  return (
    <ol className="flex items-center gap-2 sm:gap-3" aria-label="Progress">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const active = n === step;
        const done = n < step;
        return (
          <li key={label} className="flex items-center gap-2 sm:gap-3">
            <span
              className={[
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                done
                  ? 'bg-brand-500 text-white'
                  : active
                    ? 'bg-brand-600 text-white ring-4 ring-brand-100'
                    : 'bg-gray-100 text-gray-500',
              ].join(' ')}
              aria-current={active ? 'step' : undefined}
            >
              {done ? '✓' : n}
            </span>
            <span className={`hidden text-sm sm:block ${active ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
              {label}
            </span>
            {n < STEPS.length && <span className="mx-1 h-px w-6 bg-gray-200 sm:w-10" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}
