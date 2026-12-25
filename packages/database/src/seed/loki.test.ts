import { describe, expect, it, vi } from 'vitest';

import { pushLogsToLoki } from './loki.js';

const logs = [2, 1].map((minute) => ({
  service: 'payment-service',
  level: 'ERROR',
  ts: new Date(Date.UTC(2026, 0, 1, 12, minute)),
  message: `line ${String(minute)}`,
  attributes: { trace_id: `t${String(minute)}` },
}));

describe('pushLogsToLoki', () => {
  it('retries while Loki starts, then sends one ordered stream per service and level', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('connection refused'))
      .mockResolvedValueOnce(new Response('not ready', { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await pushLogsToLoki({
      url: 'http://loki:3100',
      organizationId: 'org-1',
      logs,
      retryDelayMs: 0,
      fetch: request,
    });

    const init = request.mock.lastCall?.[1];
    expect(request).toHaveBeenCalledTimes(3);
    expect(new Headers(init?.headers).get('x-scope-orgid')).toBe('org-1');
    expect(JSON.parse(init?.body as string)).toEqual({
      streams: [
        {
          stream: { service: 'payment-service', level: 'ERROR' },
          values: [
            [`${String(Date.UTC(2026, 0, 1, 12, 1))}000000`, 'line 1', { trace_id: 't1' }],
            [`${String(Date.UTC(2026, 0, 1, 12, 2))}000000`, 'line 2', { trace_id: 't2' }],
          ],
        },
      ],
    });
  });

  it('gives up in the end, so a missing Loki cannot block startup', async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('connection refused'));

    await expect(
      pushLogsToLoki({
        url: 'http://loki:3100',
        organizationId: 'org-1',
        logs,
        attempts: 2,
        retryDelayMs: 0,
        fetch: request,
      }),
    ).rejects.toThrow('refused');
  });
});
