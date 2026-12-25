import { type Severity, type Status } from '@/lib/types';

/**
 * Plain-language names for everything the API identifies by a code.
 *
 * The codes are right for logs and URLs; a person reading the screen should
 * never have to translate `ROLLBACK_DEPLOYMENT` in their head.
 */

export const SEVERITY_LABELS: Record<Severity, string> = {
  SEV1: 'Critical',
  SEV2: 'High',
  SEV3: 'Medium',
  SEV4: 'Low',
};

export const STATUS_LABELS: Record<Status, string> = {
  INVESTIGATING: 'Investigating',
  IDENTIFIED: 'Cause found',
  MITIGATING: 'Fixing',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export const STATUS_MEANINGS: Record<Status, string> = {
  INVESTIGATING: 'The team has not confirmed the cause yet.',
  IDENTIFIED: 'The team confirmed the cause. The fix has not started.',
  MITIGATING: 'A fix is in progress.',
  RESOLVED: 'The problem is over.',
  CLOSED: 'Finished. A closed incident cannot be reopened.',
};

export function isOpen(status: Status): boolean {
  return status !== 'RESOLVED' && status !== 'CLOSED';
}

export const ACTION_LABELS: Record<string, { title: string; approve: string }> = {
  ROLLBACK_DEPLOYMENT: {
    title: 'Go back to the previous version',
    approve: 'Approve rollback',
  },
  RESTART_SERVICE: { title: 'Restart the service', approve: 'Approve restart' },
  ASSIGN_ENGINEER: { title: 'Assign an engineer', approve: 'Approve assignment' },
  CHANGE_SEVERITY: { title: 'Change how serious this is', approve: 'Approve change' },
};

export const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  PROPOSED: 'Waiting for a decision',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  EXECUTED: 'Approved and recorded',
  FAILED: 'Approved, but it failed',
  EXPIRED: 'Expired',
};

export const SOURCE_LABELS: Record<string, string> = {
  document: 'Team docs',
  incident: 'Past incident',
  deployment: 'Deployment',
  code: 'Code change',
  log: 'Logs',
  metric: 'Metrics',
  service: 'Service',
};

/** Why each step of an investigation happens, keyed by the step the API sends. */
export const STEP_REASONS: Record<string, string> = {
  understand: 'What is broken, and since when?',
  plan: 'Which sources are worth checking?',
  get_deployments: 'Did something change just before it broke?',
  get_code_changes: 'Which lines of code were different?',
  get_log_patterns: 'Which errors keep repeating?',
  get_logs: 'What exactly do the errors say?',
  get_metrics: 'When did the numbers start moving?',
  search_documents: 'Do our own docs describe this?',
  search_incidents: 'Has this happened before?',
  get_previous_postmortems: 'What did we learn last time?',
  get_service: 'What does this service do?',
  get_incident: 'What do we already know?',
  synthesize: 'What do the findings say together?',
  review: 'Is every claim backed by something it read?',
};

const TOOL_NAMES: Record<string, string> = {
  get_deployments: 'Deployments',
  get_code_changes: 'Code changes on GitHub',
  get_log_patterns: 'Error logs',
  get_logs: 'Logs',
  get_metrics: 'Metrics',
  search_documents: 'Team docs',
  search_incidents: 'Past incidents',
  get_previous_postmortems: 'Past postmortems',
  get_service: 'Service details',
  get_incident: 'The incident',
};

/** The agent reports unread sources by tool name: "get_logs (failed)". */
export function notInspectedInWords(items: string[]): string {
  const words = items.map((item) =>
    item
      .replace(/^[a-z_]+/, (tool) => TOOL_NAMES[tool] ?? tool)
      .replace('(failed)', '(could not be reached)')
      .replace('(no results)', '(nothing found)'),
  );
  return [...new Set(words)].join(', ');
}

export const EVENT_LABELS: Record<string, string> = {
  'incident.created': 'Incident opened',
  'incident.status.changed': 'Status changed',
  'incident.severity.changed': 'Severity changed',
  'incident.assignee.changed': 'Assigned to someone new',
  'incident.updated': 'Details edited',
  'ai.investigation.started': 'AI investigation started',
  'ai.recommendation.generated': 'AI answer ready',
  'ai.action.executed': 'Approved action recorded',
};

export const AUDIT_LABELS: Record<string, string> = {
  INCIDENT_CREATED: 'Opened an incident',
  INCIDENT_STATUS_CHANGED: 'Changed an incident status',
  INCIDENT_SEVERITY_CHANGED: 'Changed an incident severity',
  INCIDENT_ASSIGNED: 'Assigned an incident',
  INCIDENT_UPDATED: 'Edited an incident',
  AI_INVESTIGATION_STARTED: 'Asked the AI to investigate',
  AI_INVESTIGATION_COMPLETED: 'Finished an investigation',
  AI_ACTION_APPROVED: 'Approved an AI suggestion',
  AI_ACTION_REJECTED: 'Rejected an AI suggestion',
  AI_ACTION_EXECUTED: 'Approved action was recorded',
  AI_ACTION_FAILED: 'Approved action failed',
};

export function confidenceInWords(value: number): string {
  if (value >= 0.7) return 'Fairly sure';
  if (value >= 0.4) return 'Not certain';
  return 'Mostly guessing';
}
