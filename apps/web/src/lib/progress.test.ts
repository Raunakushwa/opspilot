import { describe, expect, it } from 'vitest';

import { type ProgressEvent } from '@/hooks/use-run-stream';
import { progressRows } from '@/lib/progress';
import { timeAgo } from '@/lib/time';

let id = 0;
const event = (name: string, payload: Record<string, unknown>): ProgressEvent => ({
  id: String(id++),
  event: name,
  label: typeof payload.label === 'string' ? payload.label : undefined,
  payload,
});
const started = (step: string) => event('step.started', { step, label: step });

const planning = [
  started('understand'),
  started('plan'),
  event('plan.created', { steps: [{ tool: 'get_logs' }, { tool: 'get_metrics' }] }),
];

describe('progressRows', () => {
  it('finishes a sequential step when the next one starts', () => {
    expect(progressRows(planning, false).map((row) => row.state)).toEqual(['done', 'running']);
  });

  it('keeps parallel tools running until each reports back', () => {
    const rows = progressRows(
      [
        ...planning,
        started('get_logs'),
        started('get_metrics'),
        event('tool.completed', { tool: 'get_metrics', ok: true }),
      ],
      false,
    );
    expect(rows.find((row) => row.step === 'get_logs')?.state).toBe('running');
    expect(rows.find((row) => row.step === 'get_metrics')?.state).toBe('done');
  });

  it('shows a source that could not be read as failed, even at the end', () => {
    const rows = progressRows(
      [...planning, started('get_logs'), event('tool.completed', { tool: 'get_logs', ok: false })],
      true,
    );
    expect(rows.map((row) => row.state)).toEqual(['done', 'done', 'failed']);
  });
});

describe('timeAgo', () => {
  const now = Date.parse('2026-01-02T12:00:00Z');
  it.each([
    ['2026-01-02T11:59:40Z', 'just now'],
    ['2026-01-02T11:15:00Z', '45 minutes ago'],
    ['2026-01-02T09:30:00Z', '2 hours ago'],
    ['2026-01-01T11:00:00Z', 'yesterday'],
  ])('%s is %s', (iso, expected) => {
    expect(timeAgo(iso, now)).toBe(expected);
  });
});
