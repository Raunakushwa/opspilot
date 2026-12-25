import { createDatabase, createPool } from '../client.js';
import { seed } from '../seed/index.js';
import { pushLogsToLoki } from '../seed/loki.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  // eslint-disable-next-line no-console
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const pool = createPool({ connectionString, applicationName: 'opspilot-seed' });

seed(createDatabase(pool)).then(
  async (result) => {
    // eslint-disable-next-line no-console
    console.log('seeded Acme Engineering:', JSON.stringify(result.counts));
    // eslint-disable-next-line no-console
    console.log('demo incident:', result.demoIncidentId);
    await pool.end();

    const lokiUrl = process.env.LOKI_URL;
    if (lokiUrl) {
      try {
        await pushLogsToLoki({
          url: lokiUrl,
          organizationId: result.organizationId,
          logs: result.logs,
        });
        // eslint-disable-next-line no-console
        console.log('logs sent to Loki:', result.logs.length);
      } catch (err) {
        // Loki is one source among several: OpsPilot still starts without it,
        // and an investigation reports the logs as not checked.
        // eslint-disable-next-line no-console
        console.warn(
          'Loki not reachable, logs not sent:',
          err instanceof Error ? err.message : err,
        );
      }
    }
  },
  async (err: unknown) => {
    // eslint-disable-next-line no-console
    console.error('seed failed:', err instanceof Error ? err.message : err);
    await pool.end();
    process.exit(1);
  },
);
