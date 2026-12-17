// Recurring-incident groups (SPEC 6.3, 7.3): the stored record, what the screens show, and the monthly log.
// Pure: no Forge imports, no clock reads. Group membership is decided by a person linking incidents to one
// Problem (READING R-03); the engine in src/rules decides whether the group meets Art. 8(2).
import { DateTime } from 'luxon';
import { NOT_APPLICABLE_TEXT, type ISO, type RecurringResult, type RecurringStatus, type Regime, type VerdictKind } from '../rules';
import { confirmVerdict, type ActionResult, type Decision, type Override } from './incidentActions';
import { formatInZone, verdictView, type DecisionView, type ThresholdView } from './panelView';
import { textFor } from './regimeText';
import { readingNotes, type ReadingNote } from './readings';

export type ScoredBy = 'scheduled_check' | 'person';

/**
 * KVS `groups:{rootCause}` (SPEC 6.3). The Decision fields (confirmation, override, sent times) are set only
 * by a person on the group card, with the same rules as a single incident.
 */
export interface GroupRecord extends Decision {
  rootCause: string; // the Problem's key
  projectKey?: string;
  members: string[]; // every incident linked to the Problem, as last scored
  status: RecurringStatus;
  reason: string;
  windowMembers: string[];
  lastScoredAt: ISO;
  lastScoredBy: ScoredBy;
  /** READING R-07: the first time a check found the group meeting Art. 8(2). Never moves once set. */
  awareAt?: ISO;
  awareBy?: ScoredBy;
  /** Written by "Load demo scenario" (its awareness time is the scenario's, SPEC 12). */
  demo?: boolean;
}

const DECISION_FIELDS = [
  'verdict', 'cairnVerdict', 'overrideReason', 'classifiedAt', 'classifiedBy', 'initialSubmittedAt', 'intermediateSubmittedAt',
  'finalSubmittedAt', 'initialMarkedAt', 'intermediateMarkedAt', 'finalMarkedAt', 'regime',
] as const satisfies readonly (keyof Decision)[];

/** Cairn's verdict for the group as one incident, or undefined when there is nothing to confirm. */
export function groupKind(status: RecurringStatus): VerdictKind | undefined {
  if (status === 'meets_8_2') return 'major';
  if (status === 'not_major') return 'not_major';
  if (status === 'insufficient') return 'insufficient';
  return undefined;
}

/**
 * Confirm a group's verdict (same rules as one incident). A person who confirms "major" against Cairn's reading
 * becomes aware of the major incident then, if no check had found it before (READING R-07).
 */
export function confirmGroup(
  record: GroupRecord, status: RecurringStatus, expected: VerdictKind, accountId: string, now: ISO, override?: Override,
  regime?: Regime,
): ActionResult<GroupRecord> {
  const kind = groupKind(status);
  if (!kind) {
    return { ok: false, error: status === 'not_applicable' ? NOT_APPLICABLE_TEXT : `There is nothing to confirm: fewer than 2 qualifying incidents within 6 months (${textFor(regime).groupRule}(a)).` };
  }
  const chosen = override?.verdict ?? expected;
  const withAware: GroupRecord = chosen === 'major' && !record.awareAt ? { ...record, awareAt: now, awareBy: 'person' } : record;
  return confirmVerdict(withAware, { verdict: kind, regime }, expected, accountId, now, override);
}

export const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/;

export function scoreGroupRecord(
  previous: GroupRecord | undefined, result: RecurringResult, members: string[], projectKey: string | undefined,
  now: ISO, by: ScoredBy,
): GroupRecord {
  // A person's decision survives re-scoring; only the scoring fields change.
  const decision: Decision = {};
  for (const k of DECISION_FIELDS) if (previous?.[k] !== undefined) (decision as Record<string, unknown>)[k] = previous[k];
  const record: GroupRecord = {
    ...decision,
    rootCause: result.rootCause,
    projectKey: projectKey ?? previous?.projectKey,
    members: [...members].sort(),
    status: result.status,
    reason: result.reason,
    windowMembers: result.window.members,
    lastScoredAt: now,
    lastScoredBy: by,
  };
  // READING: R-07 (awareness for a group = the first check, scheduled or by a person, that found it meeting Art. 8(2)).
  if (previous?.demo) record.demo = true;
  if (previous?.awareAt) {
    record.awareAt = previous.awareAt;
    record.awareBy = previous.awareBy;
  } else if (result.status === 'meets_8_2') {
    record.awareAt = now;
    record.awareBy = by;
  }
  return record;
}

/** True when this scoring is the first to find the group meeting Art. 8(2) ("newly meets"). */
export const newlyMeets = (previous: GroupRecord | undefined, next: GroupRecord) => !previous?.awareAt && !!next.awareAt;

// ------------------------------------------------------------------ what the screens show

export const GROUP_HEADLINES: Record<RecurringStatus, string> = {
  meets_8_2: 'Group meets DORA Art. 8(2)',
  not_major: 'Group does not meet Art. 8(2)',
  insufficient: 'Not enough data for the group',
  not_recurring: 'Not a recurring incident yet',
  not_applicable: 'Art. 8(2) does not apply',
};

/** The line under an incident's own verdict (SPEC 11: "Not major on its own. Part of a group that meets DORA Art. 8(2)."). */
export const GROUP_LINES: Record<RecurringStatus, string> = {
  meets_8_2: 'Part of a group that meets DORA Art. 8(2).',
  not_major: 'Part of a group that does not meet Art. 8(2).',
  insufficient: 'Part of a group that needs more data before Cairn can check Art. 8(2).',
  not_recurring: 'Linked to a Problem, but fewer than 2 qualifying incidents within 6 months.',
  not_applicable: NOT_APPLICABLE_TEXT,
};

/** NIS2: recurring incidents under Implementing Regulation 2024/2690 Art. 4 (there is no "does not apply" case). */
export const NIS2_GROUP_HEADLINES: Record<RecurringStatus, string> = {
  meets_8_2: 'Group meets NIS2 Art. 4 (2024/2690)',
  not_major: 'Group does not meet Art. 4',
  insufficient: 'Not enough data for the group',
  not_recurring: 'Not a recurring incident yet',
  not_applicable: 'Art. 4 does not apply',
};

export const NIS2_GROUP_LINES: Record<RecurringStatus, string> = {
  meets_8_2: 'Part of a group that meets NIS2 Art. 4: together they count as one significant incident.',
  not_major: 'Part of a group that does not meet Art. 4.',
  insufficient: 'Part of a group that needs more data before Cairn can check Art. 4.',
  not_recurring: 'Linked to a Problem, but fewer than 2 qualifying incidents within 6 months.',
  not_applicable: 'Art. 4 does not apply.',
};

export const groupHeadline = (s: RecurringStatus, regime?: Regime) => (regime === 'nis2' ? NIS2_GROUP_HEADLINES : GROUP_HEADLINES)[s];
export const groupLine = (s: RecurringStatus, regime?: Regime) => (regime === 'nis2' ? NIS2_GROUP_LINES : GROUP_LINES)[s];

export interface GroupMemberInfo {
  key: string;
  summary: string;
}

export interface GroupMemberView {
  key: string;
  summary: string;
  occurredLabel?: string;
  verdict?: string; // its own verdict headline
  inWindow: boolean;
  incomplete: boolean;
  note?: string; // why it is left out, if it is
}

export interface GroupView {
  regime: Regime;
  rootCause: string;
  status: RecurringStatus;
  headline: string;
  line: string;
  reason: string;
  windowLabel?: string;
  members: GroupMemberView[];
  thresholds: ThresholdView[];
  criticalServices?: 'met' | 'not_met' | 'unknown';
  collectiveHeadline?: string;
  awareLabel?: string;
  awareBy?: ScoredBy;
  demo: boolean;
  lastScoredLabel?: string;
  readings: ReadingNote[];
  /** The group's confirmation and clocks (managed on the project page group card). */
  decision?: DecisionView;
  projectKey?: string;
}

export function groupView(
  result: RecurringResult, info: GroupMemberInfo[], occurred: Record<string, ISO | undefined>, zone: string,
  record?: GroupRecord, decision?: DecisionView,
): GroupView {
  const summaryOf = (k: string) => info.find((i) => i.key === k)?.summary ?? '';
  const t = textFor(result.regime);
  const day = (iso?: ISO) => (iso ? DateTime.fromISO(iso, { setZone: true }).setZone(zone).toFormat('d LLL yyyy', { locale: 'en-GB' }) : undefined);
  const excluded = new Map(result.excluded.map((e) => [e.key, e.reason]));
  const dropped = new Set(result.dropped.map((d) => d.key));
  const keys = [...new Set([...result.window.members, ...result.dropped.map((d) => d.key), ...result.excluded.map((e) => e.key), ...info.map((i) => i.key)])];
  const members: GroupMemberView[] = keys.map((key) => ({
    key,
    summary: summaryOf(key),
    occurredLabel: day(occurred[key]),
    verdict: result.memberVerdicts[key] ? t.verdicts[result.memberVerdicts[key].verdict] : undefined,
    inWindow: result.window.members.includes(key),
    incomplete: result.incompleteMembers.includes(key),
    note: excluded.get(key) ?? (dropped.has(key) ? `More than 6 months before the latest incident, so outside the window (${t.groupRule}(a)).` : undefined),
  })).sort((a, b) => (occurred[a.key] ?? '').localeCompare(occurred[b.key] ?? ''));
  const collective = result.collective ? verdictView(result.collective) : undefined;
  return {
    regime: t.regime,
    rootCause: result.rootCause,
    status: result.status,
    headline: groupHeadline(result.status, result.regime),
    line: groupLine(result.status, result.regime),
    reason: result.reason,
    windowLabel: result.window.from && result.window.to ? `${day(result.window.from)} to ${day(result.window.to)}` : undefined,
    members,
    thresholds: collective?.thresholds ?? [],
    criticalServices: collective?.criticalServices,
    collectiveHeadline: collective?.headline,
    awareLabel: formatInZone(record?.awareAt, zone),
    awareBy: record?.awareBy,
    demo: !!record?.demo,
    lastScoredLabel: formatInZone(record?.lastScoredAt, zone),
    readings: readingNotes(new Set([...result.readings, ...(record?.awareAt ? ['R-07'] : []), ...(decision?.readings ?? [])])),
    decision,
    projectKey: record?.projectKey,
  };
}

// ------------------------------------------------------------------ monthly log (SPEC 4: "Assessed on ...")

/** KVS `assessments:{yyyy-mm}`. */
export interface MonthlyAssessment {
  month: string; // yyyy-mm in the entity's zone
  at: ISO;
  by: ScoredBy;
  groupsReviewed: number;
  meeting: string[]; // root causes that meet Art. 8(2)
  newlyMeeting: string[];
  notMajor: string[];
  insufficient: string[];
  /** Written by "Load demo scenario", not by a real check. */
  demo?: boolean;
}

export const monthKey = (now: ISO, zone: string) => DateTime.fromISO(now, { setZone: true }).setZone(zone).toFormat('yyyy-MM');

export function monthlyAssessment(
  scored: { record: GroupRecord; newly: boolean }[], now: ISO, zone: string, by: ScoredBy,
): MonthlyAssessment {
  const pick = (s: RecurringStatus) => scored.filter((x) => x.record.status === s).map((x) => x.record.rootCause).sort();
  return {
    month: monthKey(now, zone),
    at: now,
    by,
    groupsReviewed: scored.length,
    meeting: pick('meets_8_2'),
    newlyMeeting: scored.filter((x) => x.newly).map((x) => x.record.rootCause).sort(),
    notMajor: pick('not_major'),
    insufficient: pick('insufficient'),
  };
}

/** "Assessed on 1 Dec 2026 by the scheduled check: 2 groups reviewed, 1 meets Art. 8(2)." */
export function assessmentText(a: MonthlyAssessment, zone: string, regime?: Regime): string {
  const day = DateTime.fromISO(a.at, { setZone: true }).setZone(zone).toFormat('d LLL yyyy', { locale: 'en-GB' });
  const who = a.by === 'scheduled_check' ? 'the scheduled check' : 'a person';
  const n = a.groupsReviewed;
  const m = a.meeting.length;
  return `Assessed on ${day} by ${who}: ${n} group${n === 1 ? '' : 's'} reviewed, ${m} meet${m === 1 ? 's' : ''} ${textFor(regime).groupRule}.${a.demo ? ' (Demo data.)' : ''}`;
}
