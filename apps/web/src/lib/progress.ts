import { type ProgressEvent } from '@/hooks/use-run-stream';

export interface ProgressRow {
  step: string;
  label: string;
  state: 'running' | 'done' | 'failed';
}

/**
 * Turns the event stream into one row per step.
 *
 * Tool steps run at the same time and report their own completion. The other
 * steps run one after another and do not, so each is finished as soon as a
 * later step starts.
 */
export function progressRows(events: ProgressEvent[], finished: boolean): ProgressRow[] {
  const rows: ProgressRow[] = [];
  const planned = new Set<string>();

  for (const { event, payload, label } of events) {
    if (event === 'plan.created' && Array.isArray(payload.steps)) {
      for (const step of payload.steps as { tool?: unknown }[]) {
        if (typeof step.tool === 'string') planned.add(step.tool);
      }
    }
    if (event === 'step.started' && typeof payload.step === 'string') {
      for (const row of rows) {
        if (row.state === 'running' && !planned.has(row.step)) row.state = 'done';
      }
      rows.push({ step: payload.step, label: label ?? payload.step, state: 'running' });
    }
    if (event === 'tool.completed' && typeof payload.tool === 'string') {
      // The same tool can be planned twice: settle the oldest unsettled row.
      const row = rows.find((r) => r.step === payload.tool && r.state === 'running');
      if (row) row.state = payload.ok === false ? 'failed' : 'done';
    }
  }

  if (finished) {
    for (const row of rows) if (row.state === 'running') row.state = 'done';
  }
  return rows;
}
