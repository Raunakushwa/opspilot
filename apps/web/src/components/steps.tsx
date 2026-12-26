export interface Step {
  label: string;
  hint: string;
  state: 'done' | 'current' | 'waiting';
}

/** Where this incident is, from problem to resolved. */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-5">
      {steps.map((step, index) => (
        <li key={step.label} aria-current={step.state === 'current' ? 'step' : undefined}>
          <span aria-hidden className="block h-1 bg-panel">
            {step.state === 'waiting' ? null : (
              <span
                key={step.state}
                className={`animate-grow block h-full ${
                  step.state === 'done' ? 'bg-ink' : 'bg-accent-strong'
                }`}
              />
            )}
          </span>
          <p className={`mt-2 text-sm ${step.state === 'waiting' ? 'text-ink-muted' : ''}`}>
            {index + 1}. {step.label}
            {step.state === 'done' ? <span aria-label="done"> ✓</span> : null}
          </p>
          <p className="text-xs text-ink-muted">{step.hint}</p>
        </li>
      ))}
    </ol>
  );
}
