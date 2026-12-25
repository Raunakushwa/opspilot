import { describe, expect, it, vi } from 'vitest';

import { buildLogQl, createLokiLogSource } from './loki.js';

const ORG = '01a0c000-0000-7000-8000-0000000000aa';
const at = (minute: number): string =>
  `${String(Date.parse('2026-01-01T12:00:00Z') + minute * 60_000)}000000`;

function lokiAnswering(result: unknown[], status = 200) {
  const request = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify({ data: { result } }), { status })),
  );
  return { request, source: createLokiLogSource({ url: 'http://loki:3100/', fetch: request }) };
}

describe('buildLogQl', () => {
  it('selects by service and level, and needs every search word', () => {
    expect(buildLogQl('payment-service', ['ERROR', 'WARN'], 'pool timeout')).toBe(
      '{service="payment-service", level=~"ERROR|WARN"} |~ "(?i)pool" |~ "(?i)timeout"',
    );
  });

  it('keeps text written by a model inside its quotes', () => {
    // A quote or brace must be searched for, never end the string early.
    expect(buildLogQl('a"} or {service="b', [])).toBe('{service="a\\"} or {service=\\"b"}');
    expect(buildLogQl('a', [], 'x"|=.*')).toBe('{service="a"} |~ "(?i)x\\"\\\\|=\\\\.\\\\*"');
  });
});

describe('createLokiLogSource', () => {
  it('asks as the organization, so Loki keeps tenants apart', async () => {
    const { request, source } = lokiAnswering([]);

    await source.getLogs(ORG, 'payment-service', { since: new Date(0), levels: [], limit: 5 });

    expect(new Headers(request.mock.calls[0]?.[1]?.headers).get('x-scope-orgid')).toBe(ORG);
  });

  it('merges streams newest first', async () => {
    const { source } = lokiAnswering([
      { stream: { service: 's', level: 'ERROR', trace_id: 't1' }, values: [[at(1), 'older']] },
      { stream: { service: 's', level: 'WARN' }, values: [[at(2), 'newer']] },
    ]);

    const lines = await source.getLogs(ORG, 's', { since: new Date(0), levels: [], limit: 5 });

    expect(lines.map((line) => line.message)).toEqual(['newer', 'older']);
    expect(lines[1]).toMatchObject({
      ts: new Date('2026-01-01T12:01:00Z'),
      level: 'ERROR',
      attributes: { trace_id: 't1' },
    });
  });

  it('groups repeated messages with a count and first and last time', async () => {
    const { source } = lokiAnswering([
      {
        stream: { service: 's', level: 'ERROR' },
        values: [
          [at(3), 'timeout'],
          [at(2), 'other'],
          [at(1), 'timeout'],
        ],
      },
    ]);

    const [top] = await source.getLogPatterns(ORG, 's', new Date(0), 5);

    expect(top).toEqual({
      message: 'timeout',
      level: 'ERROR',
      occurrences: 2,
      firstSeen: new Date('2026-01-01T12:01:00Z'),
      lastSeen: new Date('2026-01-01T12:03:00Z'),
    });
  });

  it('fails rather than returning no logs when Loki has a problem', async () => {
    // An empty answer would read as "there were no errors".
    const { source } = lokiAnswering([], 500);

    await expect(source.getLogPatterns(ORG, 's', new Date(0), 5)).rejects.toThrow('500');
  });
});
