import { z } from 'zod';

import { type ToolRepository } from '../tool-gateway/repository.js';

const MAX_DEPLOYMENTS = 3;
const MAX_COMMITS = 10;
const MAX_FILES = 5;
const MAX_MESSAGE_CHARS = 500;
const MAX_PATCH_CHARS = 1200;
const MAX_CACHED = 200;

const compareResponse = z.object({
  html_url: z.url({ protocol: /^https$/ }),
  commits: z.array(
    z.object({
      sha: z.string(),
      commit: z.object({ message: z.string(), author: z.object({ name: z.string() }).nullish() }),
    }),
  ),
  files: z
    .array(
      z.object({
        filename: z.string(),
        additions: z.number(),
        deletions: z.number(),
        patch: z.string().optional(),
      }),
    )
    .default([]),
});

export interface CodeChange {
  version: string;
  previousVersion: string;
  deployedAt: Date;
  /** The comparison on GitHub, so a person can check it. */
  url: string;
  commits: { sha: string; message: string; author: string | null }[];
  files: { path: string; additions: number; deletions: number; patch: string | null }[];
}

export interface CodeSource {
  getChanges: (organizationId: string, service: string, since: Date) => Promise<CodeChange[]>;
  /** Repositories this organization has connected; empty if none. */
  repositories: (organizationId: string) => Promise<string[]>;
  /** Resolves if every connected repository can be read right now. */
  check: (organizationId: string) => Promise<void>;
}

export interface GitHubOptions {
  /** `organization/service` → `owner/repository`. */
  repositories: ReadonlyMap<string, string>;
  repository: Pick<ToolRepository, 'getDeployments' | 'getOrganizationSlug'>;
  /** Optional: public repositories can be read without one, 60 requests an hour. */
  token?: string | undefined;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/**
 * Reads what changed between two deployed versions from GitHub (ADR-012).
 *
 * OpsPilot's deployment history says when each version went live; GitHub says
 * what is in it. Only GET requests are made, so a read-only token is enough.
 */
export function createGitHubCodeSource(options: GitHubOptions): CodeSource {
  const request = options.fetch ?? fetch;
  // Two commits always compare the same way, so an answer never goes stale.
  const comparisons = new Map<string, z.infer<typeof compareResponse>>();

  const get = async (path: string): Promise<unknown> => {
    const response = await request(`https://api.github.com${path}`, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'opspilot',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
    });
    if (!response.ok) {
      throw new Error(`GitHub answered ${String(response.status)}`);
    }
    return response.json();
  };

  const compare = async (repo: string, base: string, head: string) => {
    const path = `/repos/${repo}/compare/${base}...${head}`;
    const cached = comparisons.get(path);
    if (cached) return cached;
    const comparison = compareResponse.parse(await get(path));
    if (comparisons.size >= MAX_CACHED) comparisons.clear();
    comparisons.set(path, comparison);
    return comparison;
  };

  const repositories = async (organizationId: string): Promise<string[]> => {
    const slug = await options.repository.getOrganizationSlug(organizationId);
    return [...options.repositories]
      .filter(([key]) => slug !== undefined && key.startsWith(`${slug}/`))
      .map(([, repo]) => repo);
  };

  return {
    repositories,

    getChanges: async (organizationId, service, since) => {
      const slug = await options.repository.getOrganizationSlug(organizationId);
      const repo = options.repositories.get(`${slug ?? ''}/${service}`);
      if (!repo) return [];

      // Reaches back past the window: the first change inside it still needs
      // the version it replaced.
      const history = await options.repository.getDeployments(
        organizationId,
        service,
        new Date(0),
        50,
      );
      const pairs = history.flatMap((deployment, index) => {
        const previous = history.slice(index + 1).find((older) => older.status === 'SUCCEEDED');
        return deployment.startedAt >= since && deployment.commitSha && previous?.commitSha
          ? [{ deployment, previous, base: previous.commitSha, head: deployment.commitSha }]
          : [];
      });

      return Promise.all(
        pairs.slice(0, MAX_DEPLOYMENTS).map(async ({ deployment, previous, base, head }) => {
          const comparison = await compare(repo, base, head);
          return {
            version: deployment.version,
            previousVersion: previous.version,
            deployedAt: deployment.startedAt,
            url: comparison.html_url,
            commits: comparison.commits.slice(-MAX_COMMITS).map(({ sha, commit }) => ({
              sha: sha.slice(0, 7),
              message: commit.message.slice(0, MAX_MESSAGE_CHARS),
              author: commit.author?.name ?? null,
            })),
            files: comparison.files.slice(0, MAX_FILES).map((file) => ({
              path: file.filename,
              additions: file.additions,
              deletions: file.deletions,
              patch: file.patch?.slice(0, MAX_PATCH_CHARS) ?? null,
            })),
          };
        }),
      );
    },

    check: async (organizationId) => {
      await Promise.all((await repositories(organizationId)).map((repo) => get(`/repos/${repo}`)));
    },
  };
}
