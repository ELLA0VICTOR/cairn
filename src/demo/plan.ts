// What "Load demo scenario" writes (SPEC 12), as pure functions over src/demo/scenario.ts.
// Pure: no Forge imports, no clock reads.
import type { StoredClassification } from '../app/model';
import { DEMO_GROUP_A_AWARE_AT, DEMO_LABEL, DEMO_ROOT_A, DEMO_ROOT_B, type DemoIncident } from './scenario';

/** KVS `demo:created`: exactly what "Remove demo data" deletes, and nothing else. */
export interface DemoCreated {
  projectKey: string;
  keys: string[]; // every work item the loader created (Problems and incidents)
  problems: { A?: string; B?: string };
  groupKeys: string[]; // KVS group records the loader wrote
  assessmentMonth?: string; // the demo monthly log entry, if the loader wrote it
  loadedAt: string;
  loadedBy: string;
}

export const DEMO_PROBLEMS = {
  A: 'Recurring: Payments API TLS handshake failures',
  B: 'Recurring: Statement export timeouts',
} as const;

const day = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'unknown';

const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

export function demoIncidentFields(d: DemoIncident, projectId: string, issueTypeId: string): Record<string, unknown> {
  return {
    project: { id: projectId },
    issuetype: { id: issueTypeId },
    summary: d.summary,
    labels: [DEMO_LABEL],
    description: {
      type: 'doc', version: 1,
      content: [
        paragraph(d.description),
        paragraph(`Cairn demo data. Jira's created date cannot be backdated, so this incident's dates live in Cairn's classification (occurred ${day(d.classification.occurredAt)}).`),
      ],
    },
  };
}

export function demoProblemFields(
  group: 'A' | 'B', projectId: string, issueTypeId: string, isTaskFallback: boolean,
): Record<string, unknown> {
  return {
    project: { id: projectId },
    issuetype: { id: issueTypeId },
    summary: DEMO_PROBLEMS[group],
    labels: isTaskFallback ? [DEMO_LABEL, 'cairn-problem'] : [DEMO_LABEL],
    description: { type: 'doc', version: 1, content: [paragraph('Cairn demo data: the Problem that groups incidents with the same apparent root cause.')] },
  };
}

/** The `cairn` property for a demo incident, with the placeholder root cause replaced by the real Problem key. */
export function demoClassification(d: DemoIncident, problems: { A?: string; B?: string }): StoredClassification {
  const { rootCause, ...rest } = d.classification;
  const real = rootCause === DEMO_ROOT_A ? problems.A : rootCause === DEMO_ROOT_B ? problems.B : undefined;
  return { version: 1, ...rest, ...(real ? { rootCause: real } : {}) };
}

/**
 * READING R-07 for the demo: Group A was first found meeting Art. 8(2) by the scheduled check of 1 Dec 2026.
 * Never later than the load time, so awareness is never in the future.
 */
export const demoGroupAwareAt = (now: string) =>
  Date.parse(DEMO_GROUP_A_AWARE_AT) <= Date.parse(now) ? DEMO_GROUP_A_AWARE_AT : now;
