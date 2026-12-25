import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import Fastify, { type FastifyInstance } from 'fastify';
import { Redis } from 'ioredis';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { streamKey, streamRunEvents } from './stream.js';

let container: StartedRedisContainer;
let redis: Redis;
let app: FastifyInstance;
let url: string;

beforeAll(async () => {
  container = await new RedisContainer('redis:7-alpine').start();
  // The same options as the API's shared client.
  redis = new Redis(container.getConnectionUrl(), {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  });
  await redis.connect();
  app = Fastify();
  app.get('/:runId', async (request, reply) => {
    const { runId } = request.params as { runId: string };
    await streamRunEvents({ redis, runId, reply });
    return reply;
  });
  url = await app.listen({ port: 0, host: '127.0.0.1' });
});

afterEach(async () => {
  await expect.poll(connections, { timeout: 2000 }).toBe(1);
});

afterAll(async () => {
  await app.close();
  redis.disconnect();
  await container.stop();
});

const connections = async (): Promise<number> =>
  String(await redis.client('LIST'))
    .trim()
    .split('\n').length;

/** Opens a stream for a run with no events, and always lets go of it. */
async function whileStreaming(check: () => Promise<void>): Promise<void> {
  const client = new AbortController();
  try {
    await fetch(`${url}/quiet-run`, { signal: client.signal });
    await expect.poll(connections).toBe(2);
    await check();
  } finally {
    client.abort();
  }
}

describe('streamRunEvents', () => {
  it('does not hold up other Redis commands while it waits', async () => {
    await whileStreaming(async () => {
      // Long enough for the stream to be inside its blocking read.
      await new Promise((resolve) => setTimeout(resolve, 200));

      const started = performance.now();
      await redis.ping();

      expect(performance.now() - started).toBeLessThan(500);
    });
  });

  it('closes its connection when the browser leaves', async () => {
    await whileStreaming(() => Promise.resolve());

    // Only the shared client is left, well before the 5 second read would end.
    await expect.poll(connections, { timeout: 2000 }).toBe(1);
  });

  it('replays what happened and ends with the run', async () => {
    await redis.xadd(streamKey('done'), '*', 'event', 'step.started', 'payload', '{"step":"plan"}');
    await redis.xadd(streamKey('done'), '*', 'event', 'run.completed', 'payload', '{}');

    const text = await (await fetch(`${url}/done`)).text();

    expect(text).toContain('event: step.started\ndata: {"step":"plan"}');
    expect(text).toContain('event: run.completed');
  });
});
