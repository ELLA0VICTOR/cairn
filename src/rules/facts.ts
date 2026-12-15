// Art 9 thresholds and the Art 8(1) decision, applied to a set of "facts".
// A single incident (incident.ts) and a recurring group (recurring.ts) both
// reduce to facts, so the same legal test runs for both.
//
// Pure: no Forge imports, no I/O, no clock reads.
import {
  CLIENTS_ABS, CLIENTS_PCT, COUNTERPARTIES_PCT, DOWNTIME_HOURS, DURATION_HOURS, ECONOMIC_EUR,
  MAJOR_OTHER_THRESHOLDS_MIN, MEMBER_STATES_MIN, TRANSACTION_VALUE_PCT, TRANSACTIONS_PCT,
} from './dora';
import type { ConditionResult, ThresholdId, ThresholdResult, TriState, Verdict } from './types';

const HOUR_MS = 3_600_000;

/**
 * A number that may be partly known. For a group, `value` is the sum of the
 * known parts and `complete` says whether every part was known.
 * READING: R-11 (a known partial sum is a lower bound; it can prove "met" but not "not met").
 */
export interface NumFact {
  value?: number;
  complete: boolean;
  estimate: boolean;
  missing: string[];
}

/** A yes/no input. undefined = not answered. */
export interface BoolFact {
  value?: boolean;
  missing: string[];
  estimate: boolean;
}

export interface Facts {
  critical: BoolFact; // Art 6 (a) or (b) or (c)
  clients: NumFact;
  clientsTotal: NumFact; // denominator: largest known (READING R-04)
  counterparties: NumFact;
  counterpartiesTotal: NumFact;
  transactions: NumFact;
  transactionsDailyAvg: NumFact;
  transactionValue: NumFact;
  transactionValueDailyAvg: NumFact;
  relevantClients: BoolFact;
  reputational: { media: BoolFact; complaints: BoolFact; regulatory: BoolFact; clientLoss: BoolFact };
  durationMs: NumFact;
  downtimeCriticalMs: NumFact; // downtime on services supporting critical or important functions
  memberStates: { states: string[]; complete: boolean; missing: string[] };
  dataLossCIA: BoolFact;
  maliciousAccess: BoolFact;
  economicEUR: NumFact;
}

export const OTHER_THRESHOLDS: ThresholdId[] = ['9(1)', '9(2)', '9(3)', '9(4)', '9(5)(a)', '9(6)'];

// ---------- helpers ----------

export const fmt = (n: number): string => {
  const rounded = Math.round(n * 100) / 100;
  const [int, dec] = String(Math.abs(rounded)).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${rounded < 0 ? '-' : ''}${grouped}${dec ? `.${dec}` : ''}`;
};

export const fmtDuration = (ms: number): string => {
  const totalMin = Math.round(ms / 60_000);
  return `${Math.floor(totalMin / 60)} h ${String(totalMin % 60).padStart(2, '0')} m`;
};

const combine = (results: TriState[]): TriState =>
  results.includes('met') ? 'met' : results.every((r) => r === 'not_met') ? 'not_met' : 'unknown';

const uniq = (xs: string[]): string[] => [...new Set(xs)];

/** Strictly greater than (CLAUDE.md: "higher than", "longer than", "exceeded" are >). */
const strictlyAbove = (fact: NumFact, limit: number): TriState => {
  if (fact.value !== undefined && fact.value > limit) return 'met';
  if (fact.value !== undefined && fact.complete) return 'not_met';
  return 'unknown';
};

/**
 * num > pct % of den, strict, in integer-safe form num*100 > den*pct.
 * The denominator must be complete: a partial maximum could understate it.
 */
const ratioAbove = (num: NumFact, den: NumFact, pct: number): TriState => {
  if (den.value === undefined || !den.complete || den.value <= 0) return 'unknown';
  if (num.value !== undefined && num.value * 100 > den.value * pct) return 'met';
  if (num.value !== undefined && num.complete) return 'not_met';
  return 'unknown';
};

const boolCond = (id: string, fact: BoolFact, label: string): ConditionResult => ({
  id,
  result: fact.value === true ? 'met' : fact.value === false ? 'not_met' : 'unknown',
  detail: fact.value === undefined ? `${label}: not answered.` : `${label}: ${fact.value ? 'yes' : 'no'}.`,
  missing: fact.value === undefined ? fact.missing : [],
});

const ratioDetail = (num: NumFact, den: NumFact, pct: number, what: string): string => {
  if (num.value === undefined || den.value === undefined || den.value <= 0) return `${what}: not enough data.`;
  const share = (num.value / den.value) * 100;
  return `${what}: ${fmt(num.value)} of ${fmt(den.value)} = ${fmt(share)} % (threshold: higher than ${pct} %)` +
    `${num.complete && den.complete ? '' : ', some inputs missing'}.`;
};

const threshold = (
  id: ThresholdId, article: string, title: string, conditions: ConditionResult[], estimate: boolean,
): ThresholdResult => {
  const result = combine(conditions.map((c) => c.result));
  return {
    id, article, title, result, conditions, estimate,
    missing: result === 'unknown' ? uniq(conditions.filter((c) => c.result === 'unknown').flatMap((c) => c.missing)) : [],
  };
};

// ---------- Art 9 ----------

export function evaluateThresholds(f: Facts): ThresholdResult[] {
  const t91 = threshold('9(1)', 'Art. 9(1)', 'Clients, financial counterparts and transactions', [
    {
      id: '9(1)(a)', result: ratioAbove(f.clients, f.clientsTotal, CLIENTS_PCT.value),
      detail: ratioDetail(f.clients, f.clientsTotal, CLIENTS_PCT.value, 'Affected clients'),
      missing: uniq([...f.clients.missing, ...f.clientsTotal.missing]),
    },
    {
      id: '9(1)(b)', result: strictlyAbove(f.clients, CLIENTS_ABS.value),
      detail: f.clients.value === undefined ? 'Affected clients: not entered.'
        : `Affected clients: ${fmt(f.clients.value)} (threshold: higher than ${fmt(CLIENTS_ABS.value)}).`,
      missing: f.clients.missing,
    },
    {
      id: '9(1)(c)', result: ratioAbove(f.counterparties, f.counterpartiesTotal, COUNTERPARTIES_PCT.value),
      detail: ratioDetail(f.counterparties, f.counterpartiesTotal, COUNTERPARTIES_PCT.value, 'Affected financial counterparts'),
      missing: uniq([...f.counterparties.missing, ...f.counterpartiesTotal.missing]),
    },
    {
      id: '9(1)(d)', result: ratioAbove(f.transactions, f.transactionsDailyAvg, TRANSACTIONS_PCT.value),
      detail: ratioDetail(f.transactions, f.transactionsDailyAvg, TRANSACTIONS_PCT.value, 'Affected transactions (number)'),
      missing: uniq([...f.transactions.missing, ...f.transactionsDailyAvg.missing]),
    },
    {
      id: '9(1)(e)', result: ratioAbove(f.transactionValue, f.transactionValueDailyAvg, TRANSACTION_VALUE_PCT.value),
      detail: ratioDetail(f.transactionValue, f.transactionValueDailyAvg, TRANSACTION_VALUE_PCT.value, 'Affected transactions (value, EUR)'),
      missing: uniq([...f.transactionValue.missing, ...f.transactionValueDailyAvg.missing]),
    },
    boolCond('9(1)(f)', f.relevantClients, 'Relevant clients or counterparts affected (Art. 1(3))'),
  ], [f.clients, f.clientsTotal, f.counterparties, f.counterpartiesTotal, f.transactions,
    f.transactionsDailyAvg, f.transactionValue, f.transactionValueDailyAvg].some((x) => x.estimate) || f.relevantClients.estimate);

  const r = f.reputational;
  const t92 = threshold('9(2)', 'Art. 9(2)', 'Reputational impact', [
    boolCond('2(1)(a)', r.media, 'Reflected in the media'),
    boolCond('2(1)(b)', r.complaints, 'Repetitive complaints from different clients or counterparts'),
    boolCond('2(1)(c)', r.regulatory, 'Likely unable to meet regulatory requirements'),
    boolCond('2(1)(d)', r.clientLoss, 'Likely to lose clients or counterparts with material impact'),
  ], [r.media, r.complaints, r.regulatory, r.clientLoss].some((x) => x.estimate));

  const durLimit = DURATION_HOURS.value * HOUR_MS;
  const downLimit = DOWNTIME_HOURS.value * HOUR_MS;
  const t93 = threshold('9(3)', 'Art. 9(3)', 'Duration and service downtime', [
    {
      id: '9(3)(a)', result: strictlyAbove(f.durationMs, durLimit),
      detail: f.durationMs.value === undefined ? 'Duration: start time missing.'
        : `Duration: ${fmtDuration(f.durationMs.value)} (threshold: longer than ${DURATION_HOURS.value} h)` +
          `${f.durationMs.estimate ? ', estimated' : ''}${f.durationMs.complete ? '' : ', some inputs missing'}.`,
      missing: f.durationMs.missing,
    },
    {
      id: '9(3)(b)', result: strictlyAbove(f.downtimeCriticalMs, downLimit),
      detail: f.downtimeCriticalMs.value === undefined ? 'Downtime on critical or important functions: not enough data.'
        : `Downtime on services supporting critical or important functions: ${fmtDuration(f.downtimeCriticalMs.value)}` +
          ` (threshold: longer than ${DOWNTIME_HOURS.value} h)${f.downtimeCriticalMs.estimate ? ', estimated' : ''}` +
          `${f.downtimeCriticalMs.complete ? '' : ', some inputs missing'}.`,
      missing: f.downtimeCriticalMs.missing,
    },
  ], f.durationMs.estimate || f.downtimeCriticalMs.estimate);

  const ms = f.memberStates;
  const msResult: TriState = ms.states.length >= MEMBER_STATES_MIN.value ? 'met' : ms.complete ? 'not_met' : 'unknown';
  const t94 = threshold('9(4)', 'Art. 9(4)', 'Geographical spread', [{
    id: '9(4)', result: msResult,
    detail: !ms.complete && ms.states.length === 0 ? 'Member States impacted: not entered.'
      : `Member States impacted: ${ms.states.length ? ms.states.join(', ') : 'none'} (threshold: two or more).`,
    missing: msResult === 'unknown' ? ms.missing : [],
  }], false);

  const t95a = threshold('9(5)(a)', 'Art. 9(5)(a)', 'Data losses: adverse impact on data', [
    boolCond('9(5)(a)', f.dataLossCIA, 'Adverse impact on availability, authenticity, integrity or confidentiality of data'),
  ], f.dataLossCIA.estimate);

  const t95b = threshold('9(5)(b)', 'Art. 9(5)(b)', 'Data losses: malicious unauthorised access', [
    boolCond('9(5)(b)', f.maliciousAccess, 'Successful, malicious and unauthorised access'),
  ], f.maliciousAccess.estimate);

  const t96 = threshold('9(6)', 'Art. 9(6)', 'Economic impact', [{
    id: '9(6)', result: strictlyAbove(f.economicEUR, ECONOMIC_EUR.value),
    detail: f.economicEUR.value === undefined ? 'Costs and losses: not entered.'
      : `Costs and losses (Art. 7 lines summed): EUR ${fmt(f.economicEUR.value)} (threshold: exceeding ${fmt(ECONOMIC_EUR.value)})` +
        `${f.economicEUR.estimate ? ', estimated' : ''}${f.economicEUR.complete ? '' : ', some inputs missing'}.`,
    missing: f.economicEUR.missing,
  }], f.economicEUR.estimate);

  return [t91, t92, t93, t94, t95a, t95b, t96];
}

// ---------- Art 8(1) ----------

/**
 * Art 8(1): major = critical services affected AND (9(5)(b) met OR two or more other thresholds met).
 * READING: R-01 (the "other" thresholds are counted per criterion: 9(1), 9(2), 9(3), 9(4), 9(5)(a), 9(6)).
 * READING: R-11 (never guess: if the known inputs cannot decide, the verdict is "insufficient").
 */
export function decideMajor(f: Facts, extraReadings: string[] = []): Verdict {
  const thresholds = evaluateThresholds(f);
  const byId = Object.fromEntries(thresholds.map((t) => [t.id, t])) as Record<ThresholdId, ThresholdResult>;
  const critical: TriState = f.critical.value === true ? 'met' : f.critical.value === false ? 'not_met' : 'unknown';
  const t95b = byId['9(5)(b)'].result;
  const otherMet = OTHER_THRESHOLDS.filter((id) => byId[id].result === 'met');
  const otherUnknown = OTHER_THRESHOLDS.filter((id) => byId[id].result === 'unknown');
  const need = MAJOR_OTHER_THRESHOLDS_MIN.value;

  const limbMet = t95b === 'met' || otherMet.length >= need; // 8(1)(a) or (b) proven
  const limbPossible = limbMet || t95b === 'unknown' || otherMet.length + otherUnknown.length >= need;
  const estimate = thresholds.some((t) => t.estimate) || f.critical.estimate;
  // READING: R-14 (judgement inputs such as reputational impact or criticality are a person's yes/no answers).
  const readings = uniq(['R-01', 'R-11', 'R-14', ...extraReadings]);
  const thresholdMissing = uniq(thresholds.filter((t) => t.result === 'unknown').flatMap((t) => t.missing));

  const base = { criticalServices: critical, thresholds, otherMet, otherUnknown, estimate, readings };
  const limbText = t95b === 'met' ? 'Art. 9(5)(b) is met'
    : `${otherMet.length} of the other thresholds ${otherMet.length === 1 ? 'is' : 'are'} met` +
      `${otherMet.length ? ` (${otherMet.map((id) => `Art. ${id}`).join(', ')})` : ''}`;

  if (critical === 'not_met') {
    return { ...base, verdict: 'not_major', missing: [],
      reason: 'No critical services affected (Art. 6), so not major under Art. 8(1), whatever the thresholds.' };
  }
  if (!limbPossible) {
    return { ...base, verdict: 'not_major', missing: [],
      reason: `${limbText}; Art. 8(1) needs Art. 9(5)(b) or two or more others.` };
  }
  if (critical === 'met' && limbMet) {
    return { ...base, verdict: 'major', missing: [],
      reason: `Critical services affected (Art. 6) and ${limbText}, so major under Art. 8(1)${t95b === 'met' ? '(a)' : '(b)'}.` };
  }
  const missing = uniq([...(critical === 'unknown' ? f.critical.missing : []), ...thresholdMissing]);
  return { ...base, verdict: 'insufficient', missing,
    reason: critical === 'unknown'
      ? 'Not enough data: whether critical services were affected (Art. 6) is not answered.'
      : `Not enough data: ${limbText}, and the unknown inputs could still change the result.` };
}
