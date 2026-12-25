import { type FastifyBaseLogger, type FastifyInstance } from 'fastify';

import { orgContext, requirePermission } from '../platform/org-context.js';
import { type CodeSource } from './github.js';
import { type LogSource } from './log-source.js';

export interface DataSource {
  kind: 'logs' | 'code' | 'deployments' | 'metrics';
  provider: 'loki' | 'github' | 'sample';
  status: 'connected' | 'unreachable' | 'not_connected' | 'sample';
  /** What exactly is connected, e.g. a repository name. */
  detail: string | null;
}

export interface DataSourcesOptions {
  logs: LogSource;
  code: CodeSource;
}

/** How long a GitHub check is trusted; its anonymous quota is 60 an hour. */
const CODE_CHECK_TTL_MS = 5 * 60_000;

/** Tells people which evidence is real and which is sample data. */
export function registerDataSourceRoutes(app: FastifyInstance, options: DataSourcesOptions): void {
  const codeChecks = new Map<string, { at: number; status: DataSource['status'] }>();

  const statusOf = async (
    check: () => Promise<void>,
    log: FastifyBaseLogger,
  ): Promise<DataSource['status']> => {
    try {
      await check();
      return 'connected';
    } catch (err) {
      log.warn({ err }, 'data source unreachable');
      return 'unreachable';
    }
  };

  const logSource = async (id: string, log: FastifyBaseLogger): Promise<DataSource> =>
    options.logs.name === 'loki'
      ? {
          kind: 'logs',
          provider: 'loki',
          status: await statusOf(() => options.logs.check(id), log),
          detail: null,
        }
      : { kind: 'logs', provider: 'sample', status: 'sample', detail: null };

  const codeSource = async (id: string, log: FastifyBaseLogger): Promise<DataSource> => {
    const repositories = await options.code.repositories(id);
    if (repositories.length === 0) {
      return { kind: 'code', provider: 'github', status: 'not_connected', detail: null };
    }
    let known = codeChecks.get(id);
    if (!known || Date.now() - known.at > CODE_CHECK_TTL_MS) {
      known = { at: Date.now(), status: await statusOf(() => options.code.check(id), log) };
      // A failure is not remembered, so a fixed connection shows up at once.
      if (known.status === 'connected') codeChecks.set(id, known);
    }
    return {
      kind: 'code',
      provider: 'github',
      status: known.status,
      detail: repositories.join(', '),
    };
  };

  app.get('/api/orgs/:orgId/data-sources', async (request, reply) => {
    const { id } = orgContext(request);
    requirePermission(request, 'service:read');
    const data: DataSource[] = [
      ...(await Promise.all([logSource(id, request.log), codeSource(id, request.log)])),
      { kind: 'deployments', provider: 'sample', status: 'sample', detail: null },
      { kind: 'metrics', provider: 'sample', status: 'sample', detail: null },
    ];
    return reply.send({ data });
  });
}
