# ADR-012: Logs from Loki, code changes from GitHub

- **Status**: Accepted
- **Date**: 2026-12-26

## Context

ADR-010 made logs, metrics and deployments seeded rows, "behind adapters" that
were never written: the queries lived directly in the tool repository. Nothing
the agent read came from a system an engineering team would actually run.

## Decision

Two sources are now real, each behind an interface in `apps/api/src/sources`:

- **`LogSource`**: `loki.ts` reads Grafana Loki, `log-source.ts` reads the seeded
  rows. `LOG_SOURCE` chooses. The agent's `get_logs` and `get_log_patterns`
  tools do not know which one answered.
- **`CodeSource`**: `github.ts` compares the commits of two consecutive
  deployments. It backs a new read-only tool, `get_code_changes`.

Tenants stay separate in both. Loki runs with authentication on, and every query
carries the organization id as `X-Scope-OrgID`. `GITHUB_REPOS` names the
organization as well as the service, so a repository is only read for its owner.

A source that cannot be reached fails its tool call. The answer then lists it as
not checked, because an empty result would read as "there were no errors".

## Alternatives considered

- **Reading deployment times from GitHub too.** GitHub fixes a deployment's
  timestamp when it is created, while the demo incident is always recent on a
  fresh database. OpsPilot keeps _when_ a version went live; GitHub supplies
  _what_ was in it.
- **Folding code changes into `get_deployments`.** One tool fewer, but a GitHub
  outage would have taken the deployment history with it, or been hidden in it.
- **Datadog or CloudWatch first.** They need an account, and Datadog a paid plan
  after its trial. Loki runs in the same Compose file as everything else.

## Consequences

- Loki holds the _sample_ logs. The connection is real; the payment service that
  would write them is not. The same goes for the demo repository's commits.
- Metrics and deployment times are still seeded, and rollbacks still simulated.
  The Data sources page says which is which.
- `X-Scope-OrgID` separates tenants but does not authenticate the caller, so
  Loki's port is not published. A shared Loki would need a gateway in front.
- Without a token GitHub allows 60 requests an hour. Comparisons are cached in
  memory, since two commits always compare the same way.
- Code from the compared commits is sent to the configured LLM provider.
