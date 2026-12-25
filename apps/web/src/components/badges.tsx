import { confidenceInWords, isOpen, SEVERITY_LABELS, STATUS_LABELS } from '@/lib/labels';
import { type Severity, type Status } from '@/lib/types';

/** Severity and status are the only places colour carries meaning. */
const SEVERITY_DOTS: Record<Severity, string> = {
  SEV1: 'bg-sev1',
  SEV2: 'bg-sev2',
  SEV3: 'bg-sev3',
  SEV4: 'bg-sev4',
};

/** A square that ripples while something is still happening. */
export function Dot({ className, live = false }: { className: string; live?: boolean }) {
  return (
    <span aria-hidden className="relative inline-block size-2 shrink-0">
      {live ? <span className={`animate-ripple absolute inset-0 ${className}`} /> : null}
      <span className={`absolute inset-0 ${className}`} />
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <Dot className={SEVERITY_DOTS[severity]} />
      {SEVERITY_LABELS[severity]}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`border px-2 py-0.5 text-xs ${
        isOpen(status) ? 'border-ink' : 'border-panel-edge text-ink-muted'
      }`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function ConfidenceBar({ value }: { value: number }) {
  const percent = Math.round(value * 100);
  // Low confidence is shown as low, not hidden: an honest number is the point.
  const tone = value >= 0.7 ? 'bg-ok' : value >= 0.4 ? 'bg-sev3' : 'bg-sev1';
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="h-2 w-32 border border-ink" aria-hidden>
        <span
          className={`animate-grow block h-full ${tone}`}
          style={{ width: `${String(percent)}%` }}
        />
      </span>
      <span>
        {confidenceInWords(value)} <span className="text-ink-muted">({percent}% confident)</span>
      </span>
    </span>
  );
}
