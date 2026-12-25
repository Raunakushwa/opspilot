'use client';

import Link from 'next/link';

import { Dot, SeverityBadge, StatusBadge } from '@/components/badges';
import { useIncidents } from '@/hooks/api';
import { useNow } from '@/hooks/use-now';
import { isOpen } from '@/lib/labels';
import { timeAgo } from '@/lib/time';
import { useSessionStore } from '@/stores/session';

export default function IncidentsPage() {
  const organizationId = useSessionStore((state) => state.organizationId);
  const incidents = useIncidents(organizationId);
  const now = useNow();

  if (incidents.isPending) return <p className="text-ink-muted">Loading…</p>;
  if (incidents.isError) {
    return <p className="text-sev1">Incidents could not be loaded. Reload to try again.</p>;
  }

  const all = incidents.data.data;
  const open = all.filter((incident) => isOpen(incident.status));
  const past = all.filter((incident) => !isOpen(incident.status));

  return (
    <div className="grid gap-12">
      <section>
        <h1 className="text-4xl sm:text-5xl">
          {open.length === 0
            ? 'Everything is working.'
            : open.length === 1
              ? '1 problem needs attention.'
              : `${String(open.length)} problems need attention.`}
        </h1>
        <p className="mt-3 text-ink-muted">
          {open.length === 0
            ? 'When something breaks, it will show up here.'
            : 'Open one to see why it happened and what to do about it.'}
        </p>

        <ul className="mt-8 grid gap-4">
          {open.map((incident) => (
            <li key={incident.id} className="animate-rise">
              <Link
                href={`/incidents/${incident.id}`}
                className="group grid gap-4 border border-ink p-5 transition-colors hover:bg-ink hover:text-paper sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className="inline-flex items-center gap-2">
                      <Dot className="bg-sev1" live />
                      Happening now
                    </span>
                    <SeverityBadge severity={incident.severity} />
                    <span>Started {timeAgo(incident.createdAt, now)}</span>
                  </span>
                  <span className="mt-2 block font-display text-2xl leading-tight">
                    {incident.title}
                  </span>
                </span>
                <span className="whitespace-nowrap">
                  See why{' '}
                  <span
                    aria-hidden
                    className="inline-block transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {past.length > 0 ? (
        <section>
          <h2 className="text-2xl">Past problems</h2>
          <p className="mt-2 text-sm text-ink-muted">
            The AI searches these to check whether something has happened before.
          </p>
          <ul className="mt-4 border-t border-ink">
            {past.map((incident) => (
              <li key={incident.id} className="border-b border-panel">
                <Link
                  href={`/incidents/${incident.id}`}
                  className="grid gap-x-4 gap-y-1 py-3 transition-colors hover:bg-panel/50 sm:grid-cols-[1fr_6rem_6rem_7rem] sm:items-center"
                >
                  <span>{incident.title}</span>
                  <SeverityBadge severity={incident.severity} />
                  <span>
                    <StatusBadge status={incident.status} />
                  </span>
                  <time
                    dateTime={incident.createdAt}
                    className="text-sm text-ink-muted sm:text-right"
                  >
                    {timeAgo(incident.createdAt, now)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
