/** A seeded log line, addressed the way Loki addresses it. */
export interface SeedLog {
  service: string;
  ts: Date;
  level: string;
  message: string;
  attributes: Record<string, string>;
}

export interface PushLogsOptions {
  url: string;
  organizationId: string;
  logs: SeedLog[];
  /** Loki needs a few seconds after its container starts. */
  attempts?: number;
  retryDelayMs?: number;
  fetch?: typeof fetch;
}

/**
 * Sends the sample logs to Loki under the organization's own tenant id.
 *
 * Loki drops a line it already holds with the same time, labels and text, so
 * sending the same logs on every start does not multiply them.
 */
export async function pushLogsToLoki({
  url,
  organizationId,
  logs,
  attempts = 20,
  retryDelayMs = 1500,
  fetch: request = fetch,
}: PushLogsOptions): Promise<void> {
  const streams = new Map<string, { stream: Record<string, string>; values: unknown[] }>();
  for (const log of logs.toSorted((a, b) => a.ts.getTime() - b.ts.getTime())) {
    const key = `${log.service}/${log.level}`;
    const stream = streams.get(key) ?? {
      stream: { service: log.service, level: log.level },
      values: [],
    };
    // Loki timestamps are nanoseconds. Only service and level are labels:
    // every distinct label set is a separate stream, so ids stay out of them.
    stream.values.push([`${String(log.ts.getTime())}000000`, log.message, log.attributes]);
    streams.set(key, stream);
  }

  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await request(`${url.replace(/\/$/, '')}/loki/api/v1/push`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-scope-orgid': organizationId },
        body: JSON.stringify({ streams: [...streams.values()] }),
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return;
      throw new Error(`Loki answered ${String(response.status)}: ${await response.text()}`);
    } catch (err) {
      if (attempt >= attempts) throw err;
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
  }
}
