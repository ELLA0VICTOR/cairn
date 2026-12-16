// SPEC 10: what the Rovo agent "Cairn analyst" gets back from its actions. Pure.
// The agent explains and suggests; verdicts come only from the rules engine, quoted with ENGINE_LINE.
// No account IDs leave Cairn through the agent: confirmations say "a person".
import type { GroupView } from './groups';
import type { ClockView, ConfirmationView, PanelView, ThresholdView } from './panelView';
import type { ReadingNote } from './readings';

export const ENGINE_LINE = "Cairn's rules engine decided this.";
export const DRAFT_LABEL = 'Draft for your review. Cairn does not send anything to regulators.';
const SUGGESTION_LINE = 'These are suggestions. A person decides whether incidents share a root cause and links them under a Problem.';

const VERDICT_WORDS = { major: 'major incident', not_major: 'not major', insufficient: 'not enough data to decide' } as const;

const thresholds = (list: ThresholdView[]) => list.map((t) => ({
  threshold: t.title,
  article: t.article,
  result: t.result,
  ...(t.estimate ? { estimate: true } : {}),
  details: t.details,
  ...(t.missing.length ? { missing: t.missing } : {}),
}));

const confirmation = (c?: ConfirmationView) => (c ? {
  confirmedVerdict: VERDICT_WORDS[c.verdict],
  confirmedAt: c.atLabel,
  confirmedBy: 'a person in Jira (see the Cairn panel)',
  cairnVerdictAtConfirmation: VERDICT_WORDS[c.cairnVerdict],
  ...(c.against ? { againstCairn: true, reason: c.reason } : {}),
  ...(c.matchesCurrent ? {} : { note: "Cairn's verdict changed after this was confirmed; a person needs to confirm again." }),
} : { confirmedVerdict: null, note: 'Not confirmed by a person yet. No reporting clock runs until a person confirms.' });

const clocks = (list: ClockView[] | undefined, zone: string) => (list ?? []).map((c) => ({
  report: c.title,
  status: c.status.replace('_', ' '),
  ...(c.basis ? { basis: `Delegated Regulation 2025/301 ${c.basis}` } : {}),
  ...(c.dueLabel ? { due: `${c.dueLabel} (${zone})` } : {}),
  ...(c.rawDueLabel ? { movedFrom: c.rawDueLabel } : {}),
  ...(c.submittedLabel ? { markedAsSentByAPerson: `${c.submittedLabel}: a person in Jira recorded that they sent this report` } : {}),
  notes: c.notes,
}));

const readings = (notes: ReadingNote[]) => notes.map((r) => `${r.id}: ${r.text}`);

/** explain-verdict for one incident. */
export function explainIncident(view: PanelView) {
  const v = view.verdict;
  if (!v) {
    return { issueKey: view.issueKey, decidedBy: null, verdict: null, note: 'No classification inputs saved yet. Open the Cairn panel on this incident and use "Classify this incident".' };
  }
  return {
    issueKey: view.issueKey,
    decidedBy: ENGINE_LINE,
    law: 'Delegated Regulation 2024/1772, Art. 8 and 9',
    verdict: v.headline,
    reason: v.reason,
    criticalServicesAffected: v.criticalServices,
    ...(v.estimate ? { estimate: 'Some figures are estimates, so this may change.' } : {}),
    missingInputs: v.missing,
    thresholds: thresholds(v.thresholds),
    personDecision: confirmation(view.confirmation),
    reportingClocks: clocks(view.clocks, view.timeZone),
    ...(view.group ? { recurringGroup: { problem: view.group.rootCause, status: view.group.headline, line: view.group.line } } : {}),
    ourReadings: readings(view.readings),
  };
}

/** explain-verdict for a recurring group (groupId = the Problem's key). */
export function explainGroup(g: GroupView, zone: string) {
  return {
    group: g.rootCause,
    decidedBy: ENGINE_LINE,
    law: 'Delegated Regulation 2024/1772, Art. 8(2)',
    status: g.headline,
    reason: g.reason,
    ...(g.windowLabel ? { testedTogether: g.windowLabel } : {}),
    members: g.members.map((m) => ({
      key: m.key, summary: m.summary, occurred: m.occurredLabel, ownVerdict: m.verdict,
      counted: m.inWindow, ...(m.incomplete ? { missingData: true } : {}), ...(m.note ? { note: m.note } : {}),
    })),
    criticalServicesAffected: g.criticalServices,
    thresholds: thresholds(g.thresholds),
    ...(g.awareLabel ? { awareSince: `${g.awareLabel} (${zone})` } : {}),
    personDecision: confirmation(g.decision?.confirmation),
    reportingClocks: clocks(g.decision?.clocks, zone),
    ourReadings: readings(g.readings),
  };
}

export interface RepeatAnswerInput {
  current: { key: string; summary: string; services: string[] };
  candidates: { key: string; summary: string; occurredLabel?: string; services: string[]; reason: string; withinWindow: boolean; rootCause?: string }[];
  rootCause?: string;
}

/** find-likely-repeats. */
export function repeatsAnswer(r: RepeatAnswerInput) {
  return {
    issueKey: r.current.key,
    summary: r.current.summary,
    services: r.current.services,
    ...(r.rootCause ? { linkedUnderProblem: r.rootCause } : {}),
    likelyRepeats: r.candidates.map((c) => ({
      key: c.key, summary: c.summary, occurred: c.occurredLabel, services: c.services, why: c.reason,
      withinSixMonths: c.withinWindow, ...(c.rootCause ? { alreadyLinkedUnder: c.rootCause } : {}),
    })),
    note: r.candidates.length ? SUGGESTION_LINE : 'Cairn found no likely repeats in the last 12 months.',
    howToLink: 'Open the Cairn panel on the incident, section "Likely repeats", to link them under one Problem.',
  };
}

/** draft-initial-notification for a recurring group: a structured starting point a person edits. */
export function draftInitialNotification(g: GroupView, services: Record<string, string[]>, zone: string) {
  const counted = g.members.filter((m) => m.inWindow);
  const allServices = [...new Set(counted.flatMap((m) => services[m.key] ?? []))];
  const confirmed = g.decision?.confirmation;
  return {
    label: DRAFT_LABEL,
    group: g.rootCause,
    classification: {
      decidedBy: ENGINE_LINE,
      cairnReading: g.headline,
      reason: g.reason,
      personDecision: confirmation(confirmed),
    },
    whatHappened: {
      summary: `${counted.length} incident${counted.length === 1 ? '' : 's'} with the same root cause (Problem ${g.rootCause})${g.windowLabel ? ` between ${g.windowLabel}` : ''}.`,
      toComplete: 'Describe the root cause and the impact in your own words.',
    },
    servicesAffected: allServices.length ? allServices : ['To complete: no affected services recorded in Jira.'],
    incidents: counted.map((m) => ({ key: m.key, summary: m.summary, occurred: m.occurredLabel })),
    thresholdsMet: g.thresholds.filter((t) => t.result === 'met').map((t) => ({ threshold: t.title, article: t.article, details: t.details })),
    reportingClocks: clocks(g.decision?.clocks, zone),
    ...(confirmed?.verdict === 'major' ? {} : { warning: 'No person has confirmed this group as a major incident in Cairn yet.' }),
  };
}
