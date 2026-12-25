'use client';

import { Dot } from '@/components/badges';
import { useAuditLog, useMe } from '@/hooks/api';
import { useNow } from '@/hooks/use-now';
import { AUDIT_LABELS } from '@/lib/labels';
import { timeAgo } from '@/lib/time';
import { useSessionStore } from '@/stores/session';

const ACTORS: Record<string, string> = { USER: 'A person', AI: 'The AI', SYSTEM: 'The system' };

export default function AuditPage() {
  const organizationId = useSessionStore((state) => state.organizationId);
  const me = useMe();
  const audit = useAuditLog(organizationId);
  const now = useNow();

  const role = me.data?.memberships.find(
    (membership) => membership.organizationId === organizationId,
  )?.role;
  const allowed = role === 'OWNER' || role === 'ADMIN';

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="text-4xl sm:text-5xl">Who did what.</h1>
        <p className="mt-3 max-w-2xl text-ink-muted">
          Every important action is written here, by people and by the AI. The database refuses to
          edit or delete these entries, so the record can be trusted.
        </p>
      </header>

      {!allowed ? (
        <p>Only owners and admins can read this page.</p>
      ) : audit.isPending ? (
        <p className="text-ink-muted">Loading…</p>
      ) : audit.isError ? (
        <p className="text-sev1">The log could not be loaded. Reload to try again.</p>
      ) : audit.data.data.length === 0 ? (
        <p className="text-ink-muted">Nothing recorded yet. Start an investigation to see it.</p>
      ) : (
        <ul className="border-t border-ink">
          {audit.data.data.map((entry) => (
            <li
              key={entry.id}
              className="grid gap-x-4 border-b border-panel py-3 sm:grid-cols-[8rem_1fr_8rem] sm:items-baseline"
            >
              <span className="inline-flex items-center gap-2 text-sm">
                <Dot className={entry.actorType === 'AI' ? 'bg-accent-strong' : 'bg-ink'} />
                {ACTORS[entry.actorType] ?? entry.actorType}
              </span>
              <span>
                {AUDIT_LABELS[entry.action] ?? entry.action}
                <span className="block font-mono text-xs text-ink-muted">
                  {entry.action}
                  {entry.resourceId ? ` · ${entry.resourceId.slice(0, 8)}` : ''}
                </span>
              </span>
              <time
                dateTime={entry.createdAt}
                title={new Date(entry.createdAt).toLocaleString()}
                className="text-sm text-ink-muted sm:text-right"
              >
                {timeAgo(entry.createdAt, now)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
