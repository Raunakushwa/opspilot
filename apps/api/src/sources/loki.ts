import { z } from 'zod';

import { type LogLine, type LogPattern, type LogSource } from './log-source.js';

/** Loki's own default ceiling for one query. */
const MAX_LINES = 5000;

const queryResponse = z.object({
  data: z.object({
    result: z.array(
      z.object({
        stream: z.record(z.string(), z.string()),
        // [nanosecond timestamp, line]
        values: z.array(z.tuple([z.string(), z.string()]).rest(z.unknown())),
      }),
    ),
  }),
});

export interface LokiOptions {
  url: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** LogQL string literals are Go strings, whose escapes JSON's are a subset of. */
const literal = (value: string): string => JSON.stringify(value);

const escapeRegex = (value: string): string => value.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

export function buildLogQl(service: string, levels: string[], query?: string): string {
  const selectors = [`service=${literal(service)}`];
  if (levels.length > 0) {
    selectors.push(`level=~${literal(levels.map(escapeRegex).join('|'))}`);
  }
  // Every word must appear, in any order and any case, like the database search.
  const words = (query ?? '').split(/\s+/).filter((word) => word.length > 0);
  const filters = words.map((word) => ` |~ ${literal(`(?i)${escapeRegex(word)}`)}`);
  return `{${selectors.join(', ')}}${filters.join('')}`;
}

/**
 * Reads logs from Grafana Loki.
 *
 * Loki runs with authentication on, which makes `X-Scope-OrgID` a hard tenant
 * boundary: a query can only see streams written under the same organization id.
 */
export function createLokiLogSource(options: LokiOptions): LogSource {
  const request = options.fetch ?? fetch;
  const baseUrl = options.url.replace(/\/$/, '');

  const get = async (
    organizationId: string,
    path: string,
    params: Record<string, string>,
  ): Promise<unknown> => {
    const response = await request(`${baseUrl}${path}?${new URLSearchParams(params).toString()}`, {
      headers: { 'x-scope-orgid': organizationId },
      signal: AbortSignal.timeout(options.timeoutMs ?? 5000),
    });
    if (!response.ok) {
      throw new Error(`Loki answered ${String(response.status)}`);
    }
    return response.json();
  };

  const read = async (
    organizationId: string,
    logQl: string,
    since: Date,
    limit: number,
    service: string,
  ): Promise<LogLine[]> => {
    const body = queryResponse.parse(
      await get(organizationId, '/loki/api/v1/query_range', {
        query: logQl,
        start: `${String(since.getTime())}000000`,
        end: `${String(Date.now())}000000`,
        limit: String(limit),
        direction: 'backward',
      }),
    );
    return (
      body.data.result
        .flatMap(({ stream, values }) => {
          const { level = 'INFO', service: _service, ...attributes } = stream;
          return values.map(([nanoseconds, message]) => ({
            ts: new Date(Number(nanoseconds.slice(0, -6))),
            level,
            message,
            attributes,
            service,
          }));
        })
        // Loki orders lines within a stream, not across streams.
        .sort((a, b) => b.ts.getTime() - a.ts.getTime())
        .slice(0, limit)
    );
  };

  return {
    name: 'loki',

    getLogs: (organizationId, service, query) =>
      read(
        organizationId,
        buildLogQl(service, query.levels, query.query),
        query.since,
        query.limit,
        service,
      ),

    getLogPatterns: async (organizationId, service, since, limit) => {
      const lines = await read(
        organizationId,
        buildLogQl(service, ['ERROR', 'WARN']),
        since,
        MAX_LINES,
        service,
      );
      const patterns = new Map<string, LogPattern>();
      // Newest first, so the first sighting of a pattern is its last occurrence.
      for (const line of lines) {
        const key = `${line.level}\n${line.message}`;
        const known = patterns.get(key);
        if (known) {
          known.occurrences += 1;
          known.firstSeen = line.ts;
        } else {
          patterns.set(key, {
            message: line.message,
            level: line.level,
            occurrences: 1,
            firstSeen: line.ts,
            lastSeen: line.ts,
          });
        }
      }
      return [...patterns.values()].sort((a, b) => b.occurrences - a.occurrences).slice(0, limit);
    },

    check: async (organizationId) => {
      await get(organizationId, '/loki/api/v1/labels', {});
    },
  };
}
