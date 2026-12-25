import { type ToolRepository } from '../tool-gateway/repository.js';

export interface LogQuery {
  since: Date;
  levels: string[];
  query?: string | undefined;
  limit: number;
}

export interface LogLine {
  ts: Date;
  level: string;
  message: string;
  attributes: unknown;
  service: string;
}

export interface LogPattern {
  message: string;
  level: string;
  occurrences: number;
  firstSeen: Date;
  lastSeen: Date;
}

/**
 * Where the agent's log tools read from (ADR-012).
 *
 * Every method takes the organization id, so an implementation cannot be
 * written without deciding how it keeps tenants apart.
 */
export interface LogSource {
  readonly name: 'loki' | 'database';
  getLogs: (organizationId: string, service: string, query: LogQuery) => Promise<LogLine[]>;
  getLogPatterns: (
    organizationId: string,
    service: string,
    since: Date,
    limit: number,
  ) => Promise<LogPattern[]>;
  /** Resolves if the source can be read right now. */
  check: (organizationId: string) => Promise<void>;
}

/** The seeded sample logs, held in PostgreSQL behind row-level security. */
export function createDatabaseLogSource(repository: ToolRepository): LogSource {
  return {
    name: 'database',
    getLogs: repository.getLogs,
    getLogPatterns: repository.getLogPatterns,
    // Same database the API itself needs; /readyz already reports on it.
    check: () => Promise.resolve(),
  };
}
