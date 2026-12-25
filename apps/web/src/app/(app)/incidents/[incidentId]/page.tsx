'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AiPanel } from '@/components/ai-panel';
import { SeverityBadge } from '@/components/badges';
import { Timeline } from '@/components/timeline';
import { Window } from '@/components/window';
import { useIncident, useMe, useTimeline, useUpdateIncident } from '@/hooks/api';
import { useNow } from '@/hooks/use-now';
import { ApiError } from '@/lib/api';
import { STATUS_LABELS, STATUS_MEANINGS } from '@/lib/labels';
import { timeAgo } from '@/lib/time';
import { type Status } from '@/lib/types';
import { useSessionStore } from '@/stores/session';

const STATUSES = Object.keys(STATUS_LABELS) as Status[];

export default function IncidentPage() {
  const params = useParams<{ incidentId: string }>();
  const incidentId = params.incidentId;
  const organizationId = useSessionStore((state) => state.organizationId);
  const now = useNow();

  const me = useMe();
  const incident = useIncident(organizationId, incidentId);
  const timeline = useTimeline(organizationId, incidentId);
  const update = useUpdateIncident(organizationId, incidentId);

  const role = me.data?.memberships.find(
    (membership) => membership.organizationId === organizationId,
  )?.role;
  const canWrite = role === 'OWNER' || role === 'ADMIN' || role === 'ENGINEER';
  const canApproveOperational = role === 'OWNER' || role === 'ADMIN';

  if (incident.isPending) {
    return <p className="text-ink-muted">Loading…</p>;
  }
  if (incident.isError) {
    return <p className="text-sev1">This incident does not exist, or you cannot see it.</p>;
  }

  const data = incident.data;

  return (
    <div className="grid gap-8">
      <header>
        <Link href="/incidents" className="text-sm text-ink-muted hover:text-ink">
          ← All incidents
        </Link>
        <h1 className="mt-4 max-w-4xl text-3xl leading-tight sm:text-4xl">{data.title}</h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
          <SeverityBadge severity={data.severity} />
          <span>INC-{data.number}</span>
          {(data.services ?? []).length > 0 ? (
            <span>Affects {(data.services ?? []).map((service) => service.name).join(', ')}</span>
          ) : null}
          <span title={new Date(data.createdAt).toLocaleString()}>
            Started {timeAgo(data.createdAt, now)}
          </span>
        </p>
        {data.description ? <p className="mt-4 max-w-3xl">{data.description}</p> : null}
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_19rem]">
        <AiPanel
          organizationId={organizationId}
          incidentId={incidentId}
          canInvestigate={canWrite}
          canApproveOperational={canApproveOperational}
          now={now}
        />

        <aside className="grid content-start gap-6">
          <Window title="Status">
            {canWrite && data.status !== 'CLOSED' ? (
              <select
                aria-label="Incident status"
                value={data.status}
                disabled={update.isPending}
                onChange={(event) => {
                  // The version goes with the write: a stale edit is rejected
                  // rather than silently overwriting a colleague.
                  update.mutate({
                    version: data.version,
                    changes: { status: event.target.value },
                  });
                }}
                className="w-full border border-ink bg-paper p-2 disabled:opacity-40"
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            ) : (
              <p>{STATUS_LABELS[data.status]}</p>
            )}
            <p className="mt-2 text-sm text-ink-muted">{STATUS_MEANINGS[data.status]}</p>
            {update.isError ? (
              <p role="alert" className="mt-2 text-sm text-sev1">
                {update.error instanceof ApiError && update.error.problem.status === 412
                  ? 'Someone else changed this incident. Reload and try again.'
                  : 'The status could not be saved. Try again.'}
              </p>
            ) : null}
          </Window>

          <Window title="What happened so far">
            {timeline.isPending ? (
              <p className="text-sm text-ink-muted">Loading…</p>
            ) : (
              <Timeline events={timeline.data?.data ?? []} now={now} />
            )}
          </Window>
        </aside>
      </div>
    </div>
  );
}
