import { Dot } from '@/components/badges';
import { ACTION_LABELS, EVENT_LABELS, SEVERITY_LABELS, STATUS_LABELS } from '@/lib/labels';
import { timeAgo } from '@/lib/time';
import { type TimelineEvent } from '@/lib/types';

/** Payloads are jsonb from the database: use only what is really a string. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function change(payload: Record<string, unknown>, labels: Record<string, string>): string {
  const from = text(payload.from);
  const to = text(payload.to);
  return `${labels[from] ?? from} → ${labels[to] ?? to}`;
}

function describe({ type, payload }: TimelineEvent): string {
  switch (type) {
    case 'incident.status.changed':
      return change(payload, STATUS_LABELS);
    case 'incident.severity.changed':
      return change(payload, SEVERITY_LABELS);
    case 'ai.recommendation.generated': {
      const confidence = typeof payload.confidence === 'number' ? payload.confidence : 0;
      return `${String(Math.round(confidence * 100))}% confident`;
    }
    case 'ai.action.executed': {
      const action = text(payload.actionType);
      return ACTION_LABELS[action]?.title ?? action;
    }
    default:
      return '';
  }
}

export function Timeline({ events, now }: { events: TimelineEvent[]; now: number }) {
  if (events.length === 0) {
    return <p className="text-sm text-ink-muted">Nothing has happened yet.</p>;
  }

  return (
    <ol className="ml-1 border-l border-panel-edge">
      {events.toReversed().map((event) => {
        const isAi = event.actorType === 'AI';
        const details = [
          describe(event),
          // The API records who asked; the AI is who answered.
          isAi ? 'by the AI' : event.actorName ? `by ${event.actorName}` : '',
        ].filter(Boolean);
        return (
          <li key={event.id} className="animate-rise relative pb-5 pl-5 last:pb-0">
            <span className="absolute -left-[4.5px] top-0">
              <Dot className={isAi ? 'bg-accent-strong' : 'bg-ink'} />
            </span>
            <p className="text-sm">{EVENT_LABELS[event.type] ?? event.type}</p>
            <p className="text-xs text-ink-muted">
              {details.length > 0 ? `${details.join(', ')} · ` : ''}
              <time dateTime={event.createdAt} title={new Date(event.createdAt).toLocaleString()}>
                {timeAgo(event.createdAt, now)}
              </time>
            </p>
          </li>
        );
      })}
    </ol>
  );
}
