// Art 8(2) of Regulation 2024/1772: recurring incidents as one major incident.
// Pure: `now` is always passed in.
import { DateTime } from 'luxon';
import { RECURRING_MIN_COUNT, RECURRING_WINDOW_MONTHS } from './dora';
import { decideMajor, type BoolFact, type Facts, type NumFact } from './facts';
import { classifyIncident, factsFromIncident, parseISO } from './incident';
import type { Classification, ISO, Profile, Regime, Verdict } from './types';

export interface Member {
  key: string; // issue key, e.g. "IS-12"
  classification: Classification;
}

/** De-duplicated figures a person can enter instead of the sums (SPEC 7.3(4)). */
export interface GroupOverrides {
  clientsAffected?: number;
  counterpartiesAffected?: number;
  transactionsAffected?: number;
  transactionValueAffectedEUR?: number;
}

export type RecurringStatus = 'meets_8_2' | 'not_major' | 'insufficient' | 'not_recurring' | 'not_applicable';

export interface RecurringResult {
  /** Missing = DORA Art. 8(2); 'nis2' = Regulation 2024/2690 Art. 4. */
  regime?: Regime;
  rootCause: string;
  status: RecurringStatus;
  reason: string;
  /** Members tested together (the newest qualifying window), oldest first. */
  window: { from?: ISO; to?: ISO; members: string[] };
  /** Members left out, with the reason (major on its own, other root cause, no date). */
  excluded: { key: string; reason: string }[];
  /** Members outside the 6-month window, reported as dropped (SPEC 7.3). */
  dropped: { key: string; occurredAt: ISO }[];
  /** Members whose own classification is incomplete (READING R-06). */
  incompleteMembers: string[];
  memberVerdicts: Record<string, Verdict>;
  collective?: Verdict;
  readings: string[];
}

export const NOT_APPLICABLE_TEXT = 'DORA Art. 8(2) does not apply to your entity type.';

/** Art 8(2) last subparagraph (dora.ts RECURRING_EXCLUSION): not for microenterprises or Art 16(1) entities. */
export const recurringRuleApplies = (p: Profile): boolean =>
  p.regime === 'nis2' || !(p.isMicroenterprise || p.isArt16_1Entity); // the exclusion is DORA's; NIS2 Art. 4 has none

// ---------- aggregation ("How Cairn adds these up", READING R-04) ----------

const prefix = (key: string, missing: string[]) => missing.map((m) => `${key}: ${m}`);

const sumNum = (parts: { key: string; fact: NumFact }[]): NumFact => {
  const known = parts.filter((p) => p.fact.value !== undefined);
  return {
    value: known.length ? known.reduce((a, p) => a + (p.fact.value as number), 0) : undefined,
    complete: parts.every((p) => p.fact.complete),
    estimate: parts.some((p) => p.fact.estimate),
    missing: parts.flatMap((p) => prefix(p.key, p.fact.missing)),
  };
};

/** Denominators: the largest among members (READING R-04). */
const maxNum = (parts: { key: string; fact: NumFact }[]): NumFact => {
  const known = parts.filter((p) => p.fact.value !== undefined);
  return {
    value: known.length ? Math.max(...known.map((p) => p.fact.value as number)) : undefined,
    complete: parts.every((p) => p.fact.complete),
    estimate: parts.some((p) => p.fact.estimate),
    missing: parts.flatMap((p) => prefix(p.key, p.fact.missing)),
  };
};

/** Yes/no inputs: true if true for any member (READING R-04). */
const anyBool = (parts: { key: string; fact: BoolFact }[]): BoolFact => {
  if (parts.some((p) => p.fact.value === true)) return { value: true, missing: [], estimate: parts.some((p) => p.fact.estimate) };
  const unanswered = parts.filter((p) => p.fact.value === undefined);
  if (unanswered.length) {
    return { value: undefined, missing: unanswered.flatMap((p) => prefix(p.key, p.fact.missing)), estimate: false };
  }
  return { value: false, missing: [], estimate: false };
};

const overrideNum = (value: number | undefined, computed: NumFact): NumFact =>
  value === undefined ? computed : { value, complete: true, estimate: false, missing: [] };

export function factsFromGroup(members: Member[], now: ISO, overrides: GroupOverrides = {}): Facts {
  const each = members.map((m) => ({ key: m.key, f: factsFromIncident(m.classification, now) }));
  const pickN = (sel: (f: Facts) => NumFact) => each.map((e) => ({ key: e.key, fact: sel(e.f) }));
  const pickB = (sel: (f: Facts) => BoolFact) => each.map((e) => ({ key: e.key, fact: sel(e.f) }));
  return {
    critical: anyBool(pickB((f) => f.critical)),
    clients: overrideNum(overrides.clientsAffected, sumNum(pickN((f) => f.clients))),
    clientsTotal: maxNum(pickN((f) => f.clientsTotal)),
    counterparties: overrideNum(overrides.counterpartiesAffected, sumNum(pickN((f) => f.counterparties))),
    counterpartiesTotal: maxNum(pickN((f) => f.counterpartiesTotal)),
    transactions: overrideNum(overrides.transactionsAffected, sumNum(pickN((f) => f.transactions))),
    transactionsDailyAvg: maxNum(pickN((f) => f.transactionsDailyAvg)),
    transactionValue: overrideNum(overrides.transactionValueAffectedEUR, sumNum(pickN((f) => f.transactionValue))),
    transactionValueDailyAvg: maxNum(pickN((f) => f.transactionValueDailyAvg)),
    relevantClients: anyBool(pickB((f) => f.relevantClients)),
    reputational: {
      media: anyBool(pickB((f) => f.reputational.media)),
      complaints: anyBool(pickB((f) => f.reputational.complaints)),
      regulatory: anyBool(pickB((f) => f.reputational.regulatory)),
      clientLoss: anyBool(pickB((f) => f.reputational.clientLoss)),
    },
    durationMs: sumNum(pickN((f) => f.durationMs)),
    downtimeCriticalMs: sumNum(pickN((f) => f.downtimeCriticalMs)),
    memberStates: {
      states: [...new Set(each.flatMap((e) => e.f.memberStates.states))],
      complete: each.every((e) => e.f.memberStates.complete),
      missing: each.flatMap((e) => prefix(e.key, e.f.memberStates.missing)),
    },
    dataLossCIA: anyBool(pickB((f) => f.dataLossCIA)),
    maliciousAccess: anyBool(pickB((f) => f.maliciousAccess)),
    economicEUR: sumNum(pickN((f) => f.economicEUR)),
  };
}

// ---------- the Art 8(2) test ----------

/**
 * Assess one group of incidents that a person linked to the same Problem.
 * READING: R-03 (same apparent root cause = linked to the same Problem; a person decides).
 */
export function assessRecurringGroup(
  rootCause: string, members: Member[], profile: Profile, now: ISO, overrides: GroupOverrides = {},
): RecurringResult {
  const base: RecurringResult = {
    rootCause, status: 'not_recurring', reason: '', window: { members: [] }, excluded: [], dropped: [],
    incompleteMembers: [], memberVerdicts: {}, readings: ['R-02', 'R-03', 'R-05'],
  };

  // Art 8(2), last subparagraph.
  if (!recurringRuleApplies(profile)) {
    return { ...base, status: 'not_applicable', reason: NOT_APPLICABLE_TEXT, readings: [] };
  }

  const candidates: { key: string; at: DateTime; c: Classification }[] = [];
  for (const m of members) {
    if (m.classification.rootCause !== rootCause) {
      base.excluded.push({ key: m.key, reason: 'Linked to a different root cause (Art. 8(2)(b)).' });
      continue;
    }
    const verdict = classifyIncident(m.classification, now);
    base.memberVerdicts[m.key] = verdict;
    // Art 8(2): only incidents that individually are not major.
    if (verdict.verdict === 'major') {
      base.excluded.push({ key: m.key, reason: 'Major on its own under Art. 8(1); reported by itself, not as a recurring incident.' });
      continue;
    }
    // READING: R-06 (a member whose own classification is incomplete stays in the group, flagged).
    if (verdict.verdict === 'insufficient') base.incompleteMembers.push(m.key);
    // READING: R-05 (occurrence date = occurredAt, else detectedAt, mirroring Art 3(1)).
    const at = parseISO(m.classification.occurredAt) ?? parseISO(m.classification.detectedAt);
    if (!at) {
      base.excluded.push({ key: m.key, reason: 'No occurrence or detection date, so it cannot be placed in the 6-month window.' });
      continue;
    }
    candidates.push({ key: m.key, at: at.setZone(profile.timeZone), c: m.classification });
  }
  if (base.incompleteMembers.length) base.readings.push('R-06');

  // Art 8(2)(a): at least twice within 6 months.
  // READING: R-02 (earliest and latest occurrence at most 6 calendar months apart, in the entity's time zone,
  // end-of-month clamped; when the span is longer, test the newest qualifying window and report who dropped out).
  candidates.sort((a, b) => a.at.toMillis() - b.at.toMillis());
  const latest = candidates[candidates.length - 1];
  const inWindow = latest
    ? candidates.filter((x) => x.at.plus({ months: RECURRING_WINDOW_MONTHS.value }).toMillis() >= latest.at.toMillis())
    : [];
  base.dropped = candidates.filter((x) => !inWindow.includes(x)).map((x) => ({ key: x.key, occurredAt: x.at.toISO()! }));
  base.window = {
    from: inWindow[0]?.at.toISO() ?? undefined,
    to: latest?.at.toISO() ?? undefined,
    members: inWindow.map((x) => x.key),
  };

  if (inWindow.length < RECURRING_MIN_COUNT.value) {
    return { ...base, status: 'not_recurring',
      reason: `Fewer than ${RECURRING_MIN_COUNT.value} qualifying incidents within ${RECURRING_WINDOW_MONTHS.value} months (Art. 8(2)(a)).` };
  }

  // Art 8(2)(c): collectively fulfil Art 8(1).
  const collective = decideMajor(
    factsFromGroup(inWindow.map((x) => ({ key: x.key, classification: x.c })), now, overrides),
    ['R-04'],
  );
  const readings = [...new Set([...base.readings, ...collective.readings])];
  const n = inWindow.length;
  if (collective.verdict === 'major') {
    return { ...base, collective, readings, status: 'meets_8_2',
      reason: `${n} incidents with the same root cause within 6 months collectively meet Art. 8(1), so together they count as one major incident (Art. 8(2)).` };
  }
  if (collective.verdict === 'not_major') {
    return { ...base, collective, readings, status: 'not_major',
      reason: `${n} incidents with the same root cause within 6 months, but together they do not meet Art. 8(1): ${collective.reason}` };
  }
  return { ...base, collective, readings, status: 'insufficient',
    reason: `Not enough data to decide whether these ${n} incidents together meet Art. 8(1). ${collective.reason}` };
}

/** Group incidents by root cause and assess each group with two or more members. */
export function findRecurringGroups(incidents: Member[], profile: Profile, now: ISO): RecurringResult[] {
  const byRoot = new Map<string, Member[]>();
  for (const m of incidents) {
    const rc = m.classification.rootCause;
    if (!rc) continue;
    byRoot.set(rc, [...(byRoot.get(rc) ?? []), m]);
  }
  return [...byRoot.entries()]
    .filter(([, ms]) => ms.length >= RECURRING_MIN_COUNT.value)
    .map(([rc, ms]) => assessRecurringGroup(rc, ms, profile, now));
}
