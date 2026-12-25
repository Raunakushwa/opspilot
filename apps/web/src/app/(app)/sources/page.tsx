'use client';

import { Dot } from '@/components/badges';
import { useDataSources } from '@/hooks/api';
import { type DataSource } from '@/lib/types';
import { useSessionStore } from '@/stores/session';

const KINDS: Record<DataSource['kind'], { title: string; question: string }> = {
  logs: { title: 'Logs', question: 'Which errors started, and when?' },
  code: { title: 'Code changes', question: 'Which lines were different in the new version?' },
  deployments: { title: 'Deployments', question: 'Which version went live, and when?' },
  metrics: { title: 'Metrics', question: 'When did the numbers start moving?' },
};

const PROVIDERS: Record<DataSource['provider'], string> = {
  loki: 'Grafana Loki',
  github: 'GitHub',
  sample: 'OpsPilot database',
};

const STATUSES: Record<DataSource['status'], { label: string; dot: string }> = {
  connected: { label: 'Connected', dot: 'bg-ok' },
  unreachable: { label: 'Cannot be reached', dot: 'bg-sev1' },
  not_connected: { label: 'Not connected', dot: 'bg-panel-edge' },
  sample: { label: 'Sample data', dot: 'bg-panel-edge' },
};

export default function DataSourcesPage() {
  const organizationId = useSessionStore((state) => state.organizationId);
  const sources = useDataSources(organizationId);

  return (
    <div className="grid gap-8">
      <header>
        <h1 className="text-4xl sm:text-5xl">Where the evidence comes from.</h1>
        <p className="mt-3 max-w-2xl text-ink-muted">
          The AI reads these to investigate. It cannot change any of them. If one cannot be reached,
          the answer says it was not checked.
        </p>
      </header>

      {sources.isPending ? (
        <p className="text-ink-muted">Checking the connections…</p>
      ) : sources.isError ? (
        <p className="text-sev1">The data sources could not be loaded. Reload to try again.</p>
      ) : (
        <ul className="border-t border-ink">
          {sources.data.data.map((source) => (
            <li
              key={source.kind}
              className="grid gap-x-4 gap-y-1 border-b border-panel py-4 sm:grid-cols-[1fr_1fr_10rem] sm:items-baseline"
            >
              <span>
                <span className="font-display text-xl">{KINDS[source.kind].title}</span>
                <span className="block text-sm text-ink-muted">{KINDS[source.kind].question}</span>
              </span>
              <span>
                {PROVIDERS[source.provider]}
                {source.detail ? (
                  <span className="block break-words text-sm text-ink-muted">{source.detail}</span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-2 text-sm">
                <Dot className={STATUSES[source.status].dot} />
                {STATUSES[source.status].label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
