import { describe, expect, it, vi } from 'vitest';

import { createGitHubCodeSource } from './github.js';

const ORG = 'org-1';
const deployment = (version: string, commitSha: string, day: number, status = 'SUCCEEDED') => ({
  id: version,
  version,
  commitSha,
  status,
  changeSummary: null,
  deployedBy: null,
  startedAt: new Date(Date.UTC(2026, 0, day)),
  service: 'payment-service',
});
// Newest first, as the repository returns them.
const HISTORY = [
  deployment('v4', 'dddd', 4),
  deployment('v3', 'cccc', 3, 'ROLLED_BACK'),
  deployment('v2', 'bbbb', 2),
  deployment('v1', 'aaaa', 1),
];
const COMPARISON = {
  html_url: 'https://github.com/acme/payments/compare/bbbb...dddd',
  commits: [{ sha: 'dddd1234567', commit: { message: 'Shrink pool', author: { name: 'Grace' } } }],
  files: [{ filename: 'src/pool.js', additions: 1, deletions: 1, patch: '-max: 40\n+max: 8' }],
};

function github({
  slug = 'acme',
  status = 200,
  token,
}: { slug?: string; status?: number; token?: string } = {}) {
  const request = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(COMPARISON), { status })),
  );
  const source = createGitHubCodeSource({
    repositories: new Map([['acme/payment-service', 'acme/payments']]),
    repository: {
      getDeployments: () => Promise.resolve(HISTORY),
      getOrganizationSlug: () => Promise.resolve(slug),
    },
    token,
    fetch: request,
  });
  return { request, source };
}

describe('createGitHubCodeSource', () => {
  it('compares a release with the last version that worked', async () => {
    const { request, source } = github();

    const changes = await source.getChanges(ORG, 'payment-service', new Date(Date.UTC(2026, 0, 4)));

    // v3 was rolled back, so v4 replaced v2.
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      'https://api.github.com/repos/acme/payments/compare/bbbb...dddd',
    ]);
    expect(changes).toMatchObject([
      {
        version: 'v4',
        previousVersion: 'v2',
        url: COMPARISON.html_url,
        commits: [{ sha: 'dddd123', message: 'Shrink pool', author: 'Grace' }],
        files: [{ path: 'src/pool.js', patch: '-max: 40\n+max: 8' }],
      },
    ]);
  });

  it('asks GitHub once per comparison, because two commits never change', async () => {
    const { request, source } = github();
    const since = new Date(Date.UTC(2026, 0, 4));

    await source.getChanges(ORG, 'payment-service', since);
    await source.getChanges(ORG, 'payment-service', since);

    expect(request).toHaveBeenCalledTimes(1);
  });

  it("never reads another organization's repository", async () => {
    const { request, source } = github({ slug: 'other' });

    expect(await source.getChanges(ORG, 'payment-service', new Date(0))).toEqual([]);
    expect(await source.repositories(ORG)).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it('fails when GitHub does, so the answer can say it was not checked', async () => {
    const { source } = github({ status: 403 });

    await expect(source.getChanges(ORG, 'payment-service', new Date(0))).rejects.toThrow('403');
  });

  it('sends a token only when there is one', async () => {
    const anonymous = github();
    const signedIn = github({ token: 'read-only' });
    await anonymous.source.check(ORG);
    await signedIn.source.check(ORG);

    const sent = ({ request }: typeof anonymous) =>
      new Headers(request.mock.calls[0]?.[1]?.headers).get('authorization');
    expect(sent(anonymous)).toBeNull();
    expect(sent(signedIn)).toBe('Bearer read-only');
  });
});
