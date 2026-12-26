'use client';

import { type ReactNode, useEffect, useState } from 'react';

import { ConfidenceBar, Dot } from '@/components/badges';
import { type Step, Steps } from '@/components/steps';
import { Window } from '@/components/window';
import {
  useDecideProposal,
  useProposals,
  useRun,
  useRuns,
  useStartInvestigation,
} from '@/hooks/api';
import { useRunStream } from '@/hooks/use-run-stream';
import { ApiError } from '@/lib/api';
import {
  ACTION_LABELS,
  PROPOSAL_STATUS_LABELS,
  SOURCE_LABELS,
  STEP_REASONS,
  notInspectedInWords,
} from '@/lib/labels';
import { type ProgressRow, progressRows } from '@/lib/progress';
import { type InvestigationResult, type Proposal } from '@/lib/types';

interface AiPanelProps {
  organizationId: string | null;
  incidentId: string;
  canInvestigate: boolean;
  canApproveOperational: boolean;
  /** The incident is resolved or closed, so nothing is left to decide. */
  over: boolean;
  resolving: boolean;
  resolveError: string | null;
  onResolve: () => void;
  now: number;
}

const DEFAULT_QUESTION = 'Investigate this incident and explain the probable cause.';

/** Actions that change production need an administrator (ADR-007). */
const OPERATIONAL_ACTIONS = new Set(['ROLLBACK_DEPLOYMENT', 'RESTART_SERVICE']);

export function AiPanel({
  organizationId,
  incidentId,
  canInvestigate,
  canApproveOperational,
  over,
  resolving,
  resolveError,
  onResolve,
  now,
}: AiPanelProps) {
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const runs = useRuns(organizationId, incidentId);
  const runId = activeRunId ?? runs.data?.data[0]?.id ?? null;
  const run = useRun(organizationId, runId);
  const allProposals = useProposals(organizationId, incidentId);
  const start = useStartInvestigation(organizationId, incidentId);
  const decide = useDecideProposal(organizationId);

  // Derived from the stored run rather than remembered from the click, so a
  // reload or a second engineer opening the page joins a run in progress.
  const status = run.data?.status;
  const live = status === 'QUEUED' || status === 'RUNNING';
  const { events, finished } = useRunStream(
    live && organizationId && runId ? `/api/orgs/${organizationId}/ai/runs/${runId}/stream` : null,
  );
  const running = live || start.isPending;

  // The agent reports it is done just before the worker stores the answer, so
  // re-read the run until the stored copy, the source of truth, catches up.
  const awaitingAnswer = live && finished;
  const { refetch: refetchRun } = run;
  const { refetch: refetchProposals } = allProposals;
  useEffect(() => {
    if (!awaitingAnswer) return;
    const timer = setInterval(() => {
      void refetchRun();
    }, 1000);
    return () => {
      clearInterval(timer);
      void refetchProposals();
    };
  }, [awaitingAnswer, refetchRun, refetchProposals]);

  const result = running ? null : (run.data?.result ?? null);
  const proposals = allProposals.data?.data ?? [];
  const current = result ? proposals.filter((proposal) => proposal.runId === runId) : [];
  const undecided = current.some((proposal) => isWaiting(proposal, now));
  // Expired is not decided: nobody answered, so the page must still ask.
  const expired = !undecided && !over && current.some((proposal) => isExpired(proposal, now));
  const approved = current.some((proposal) => proposal.status === 'EXECUTED');

  const investigate = (question: string) => {
    start.mutate(question, {
      onSuccess: (response) => {
        setActiveRunId(response.runId);
      },
    });
  };

  const steps: Step[] = [
    { label: 'Problem', hint: 'Something broke', state: 'done' },
    {
      label: 'Investigation',
      hint: running ? 'The AI is looking now' : result ? 'The AI looked into it' : 'Start here',
      state: result ? 'done' : 'current',
    },
    {
      label: 'Answer',
      hint: result ? 'The likely cause' : 'Why it broke',
      state: result ? 'done' : 'waiting',
    },
    {
      label: 'Decision',
      hint: undecided
        ? 'Approve or reject'
        : expired
          ? 'The suggestion expired'
          : !result
            ? 'You approve any fix'
            : current.length > 0
              ? 'Nothing left to decide'
              : 'No action suggested',
      state: undecided || expired ? 'current' : result ? 'done' : 'waiting',
    },
    {
      label: 'Resolved',
      hint: over ? 'It is over' : 'Mark it when it is fixed',
      state: over ? 'done' : result && !undecided && !expired ? 'current' : 'waiting',
    },
  ];

  const ask = (
    <AskForm
      again={Boolean(result)}
      disabled={!canInvestigate || start.isPending}
      onAsk={investigate}
      error={
        start.error
          ? start.error instanceof ApiError
            ? start.error.problem.title
            : 'Could not start the investigation'
          : null
      }
    />
  );

  return (
    <div className="grid content-start gap-6">
      <Steps steps={steps} />

      {running ? (
        <Window title="The AI is investigating" meta="Usually under a minute">
          <Progress rows={progressRows(events, finished)} saving={awaitingAnswer} />
        </Window>
      ) : null}

      {!running && status === 'FAILED' ? (
        <Window title="The investigation did not finish">
          <p>Nothing was changed. You can try again.</p>
          <Details summary="Technical details">
            <p className="break-words font-mono text-xs">{run.data?.error ?? 'Unknown error'}</p>
          </Details>
          <div className="mt-5">{ask}</div>
        </Window>
      ) : null}

      {!running && !result && status !== 'FAILED' && !runs.isPending && !run.isLoading ? (
        <Window title="Find out why this happened">
          <p>
            The AI will read recent deployments, error logs, metrics and your team&rsquo;s own
            documents, then explain the likely cause. It can only read. It cannot change anything.
          </p>
          <div className="mt-5">
            {canInvestigate ? ask : <p className="text-ink-muted">Your role is view only.</p>}
          </div>
        </Window>
      ) : null}

      {result ? <Answer result={result} /> : null}

      {current.length > 0 ? (
        <Window title={undecided || expired ? 'Your decision' : 'What was decided'}>
          <ul className="grid gap-6">
            {current.map((proposal) => (
              <Decision
                key={proposal.id}
                proposal={proposal}
                waiting={isWaiting(proposal, now)}
                canDecide={
                  OPERATIONAL_ACTIONS.has(proposal.actionType)
                    ? canApproveOperational
                    : canInvestigate
                }
                pending={decide.isPending}
                onAskAgain={
                  canInvestigate && !over && !start.isPending
                    ? () => {
                        investigate(DEFAULT_QUESTION);
                      }
                    : null
                }
                onDecide={(decision) => {
                  decide.mutate({ id: proposal.id, decision });
                }}
              />
            ))}
          </ul>
          {decide.error ? (
            <p role="alert" className="mt-4 text-sm text-sev1">
              {decide.error instanceof ApiError
                ? decide.error.problem.title
                : 'Could not save your decision'}
            </p>
          ) : null}
          {approved && !over && canInvestigate ? (
            <div className="mt-5 border-t border-panel pt-5">
              <p className="mb-3">Is the problem gone? Close the loop for your team.</p>
              <button
                type="button"
                disabled={resolving}
                onClick={onResolve}
                className="border border-ink bg-ink px-5 py-2.5 text-paper transition-colors hover:bg-paper hover:text-ink disabled:opacity-40"
              >
                Mark as resolved
              </button>
              {resolveError ? (
                <p role="alert" className="mt-3 text-sm text-sev1">
                  {resolveError}
                </p>
              ) : null}
            </div>
          ) : null}
        </Window>
      ) : null}

      {result ? <Evidence result={result} /> : null}

      {result && canInvestigate ? <Details summary="Ask again">{ask}</Details> : null}
    </div>
  );
}

/** The server refuses a stale proposal; do not offer a button that must fail. */
function isWaiting(proposal: Proposal, now: number): boolean {
  return proposal.status === 'PROPOSED' && new Date(proposal.expiresAt).getTime() > now;
}

function isExpired(proposal: Proposal, now: number): boolean {
  return (
    proposal.status === 'EXPIRED' || (proposal.status === 'PROPOSED' && !isWaiting(proposal, now))
  );
}

function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="w-fit text-ink-muted underline underline-offset-4 hover:text-ink">
        {summary}
      </summary>
      <div className="animate-rise mt-3">{children}</div>
    </details>
  );
}

function AskForm({
  again,
  disabled,
  onAsk,
  error,
}: {
  again: boolean;
  disabled: boolean;
  onAsk: (question: string) => void;
  error: string | null;
}) {
  const [question, setQuestion] = useState(DEFAULT_QUESTION);
  return (
    <form
      className="grid justify-items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onAsk(question.trim());
      }}
    >
      <label className="grid w-full gap-1 text-sm">
        <span className="text-ink-muted">Your question</span>
        <input
          value={question}
          minLength={5}
          maxLength={1000}
          required
          disabled={disabled}
          onChange={(event) => {
            setQuestion(event.target.value);
          }}
          className="w-full border border-ink bg-paper p-2.5 disabled:opacity-60"
        />
      </label>
      <button
        type="submit"
        disabled={disabled}
        className="border border-ink bg-ink px-5 py-2.5 text-paper transition-colors hover:bg-paper hover:text-ink disabled:opacity-40"
      >
        {again ? 'Investigate again' : 'Investigate with AI'}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-sev1">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function Progress({ rows, saving }: { rows: ProgressRow[]; saving: boolean }) {
  return (
    <ol className="grid gap-4" aria-live="polite">
      {rows.length === 0 ? <ProgressItem label="Starting" state="running" /> : null}
      {rows.map((row, index) => (
        <ProgressItem
          key={`${row.step}-${String(index)}`}
          label={row.label}
          reason={STEP_REASONS[row.step]}
          state={row.state}
        />
      ))}
      {saving ? <ProgressItem label="Saving the answer" state="running" /> : null}
    </ol>
  );
}

function ProgressItem({
  label,
  reason,
  state,
}: {
  label: string;
  reason?: string | undefined;
  state: ProgressRow['state'];
}) {
  return (
    <li className="animate-rise grid grid-cols-[1.25rem_1fr] items-baseline">
      {state === 'running' ? (
        <Dot className="bg-accent-strong" live />
      ) : (
        <span aria-hidden className={state === 'done' ? 'text-ok' : 'text-sev1'}>
          {state === 'done' ? '✓' : '✕'}
        </span>
      )}
      <span>
        {label}
        <span className="block text-sm text-ink-muted">
          {state === 'failed' ? 'Could not read this. The answer will say so.' : reason}
        </span>
      </span>
    </li>
  );
}

const VISIBLE_EVIDENCE = 3;

function Answer({ result }: { result: InvestigationResult }) {
  // The first cause usually restates the summary; only others add anything.
  const otherCauses = result.probable_causes.slice(1);

  return (
    <Window title="What went wrong" className="animate-rise">
      <p className="text-lg leading-relaxed">{result.summary}</p>
      <div className="mt-4">
        <ConfidenceBar value={result.confidence} />
      </div>

      {otherCauses.length > 0 ? (
        <Section title="Other possible causes">
          <ul className="grid gap-2">
            {otherCauses.map((cause) => (
              <li key={cause.description}>
                {cause.description}{' '}
                <span className="text-sm text-ink-muted">
                  ({Math.round(cause.confidence * 100)}%)
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </Window>
  );
}

/** Kept below the decision, so a long list never buries the buttons. */
function Evidence({ result }: { result: InvestigationResult }) {
  const hidden = result.evidence.slice(VISIBLE_EVIDENCE);

  return (
    <Window title="How it knows">
      {result.evidence.length > 0 ? (
        <>
          <EvidenceList items={result.evidence.slice(0, VISIBLE_EVIDENCE)} />
          {hidden.length > 0 ? (
            <Details summary={`Show ${String(hidden.length)} more`}>
              <EvidenceList items={hidden} />
            </Details>
          ) : null}
        </>
      ) : null}

      {result.recommended_actions.length > 0 ? (
        <Section title="What to do next">
          <ul className="grid list-disc gap-2 pl-5">
            {result.recommended_actions.map((action) => (
              <li key={action.description}>{action.description}</li>
            ))}
          </ul>
        </Section>
      ) : null}

      {/* Stated plainly: the assistant never implies it looked at more than it did. */}
      {result.not_inspected.length > 0 ? (
        <Section title="What it did not check">
          <p className="text-ink-muted">{notInspectedInWords(result.not_inspected)}</p>
        </Section>
      ) : null}

      {result.citations.length > 0 ? (
        <Details summary={`Exact sources it read (${String(result.citations.length)})`}>
          <ul className="grid gap-1.5 break-words font-mono text-xs text-ink-muted">
            {result.citations.map((citation) => (
              <li key={citation.source_id}>
                {citation.label}
                {citation.url ? (
                  <>
                    {' '}
                    <a
                      href={citation.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ink underline underline-offset-4"
                    >
                      See it on GitHub
                    </a>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </Details>
      ) : null}
    </Window>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-panel pt-5">
      <h3 className="mb-3 text-lg">{title}</h3>
      {children}
    </section>
  );
}

function EvidenceList({ items }: { items: InvestigationResult['evidence'] }) {
  return (
    <ul className="grid gap-3">
      {items.map((item, index) => (
        <li
          key={`${item.source_id}-${String(index)}`}
          className="animate-rise grid gap-x-4 sm:grid-cols-[7rem_1fr]"
          style={{ animationDelay: `${String(index * 90)}ms` }}
        >
          <span className="text-sm text-ink-muted">
            {SOURCE_LABELS[item.source_type] ?? item.source_type}
          </span>
          <span>{item.explanation}</span>
        </li>
      ))}
    </ul>
  );
}

function Decision({
  proposal,
  waiting,
  canDecide,
  pending,
  onAskAgain,
  onDecide,
}: {
  proposal: Proposal;
  waiting: boolean;
  canDecide: boolean;
  pending: boolean;
  onAskAgain: (() => void) | null;
  onDecide: (decision: 'APPROVED' | 'REJECTED') => void;
}) {
  const action = ACTION_LABELS[proposal.actionType];
  const expired = proposal.status === 'EXPIRED' || (proposal.status === 'PROPOSED' && !waiting);
  const note = proposal.executionResult?.note;
  const args = Object.entries(proposal.arguments);

  return (
    <li>
      <h3 className="text-xl">{action?.title ?? proposal.actionType}</h3>
      <p className="mt-2">{proposal.rationale}</p>

      {waiting ? (
        <>
          <p className="mt-2 text-sm text-ink-muted">
            {canDecide
              ? 'The AI only suggests. Nothing happens unless you approve it.'
              : 'An owner or admin needs to decide this one.'}
          </p>
          {canDecide ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  onDecide('APPROVED');
                }}
                className="border border-ink bg-ink px-5 py-2.5 text-paper transition-colors hover:bg-paper hover:text-ink disabled:opacity-40"
              >
                {action?.approve ?? 'Approve'}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  onDecide('REJECTED');
                }}
                className="border border-ink px-5 py-2.5 transition-colors hover:bg-panel disabled:opacity-40"
              >
                Reject
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="animate-rise mt-3 border-l-2 border-ink pl-3 text-sm">
          {expired
            ? 'This suggestion expired after an hour because the system may have changed, so it can no longer be approved or rejected.'
            : (PROPOSAL_STATUS_LABELS[proposal.status] ?? proposal.status)}
          {typeof note === 'string' ? <span className="block text-ink-muted">{note}</span> : null}
        </p>
      )}

      {expired && onAskAgain ? (
        <button
          type="button"
          onClick={onAskAgain}
          className="mt-4 border border-ink bg-ink px-5 py-2.5 text-paper transition-colors hover:bg-paper hover:text-ink"
        >
          Get a fresh suggestion
        </button>
      ) : null}

      {args.length > 0 ? (
        <Details summary="Technical details">
          <p className="break-all font-mono text-xs text-ink-muted">
            {proposal.actionType} {args.map(([key, value]) => `${key}=${String(value)}`).join(' ')}
          </p>
        </Details>
      ) : null}
    </li>
  );
}
