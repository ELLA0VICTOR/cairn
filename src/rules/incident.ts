// One incident: inputs (SPEC 6.2) -> facts -> Art 9 thresholds -> Art 8(1) verdict.
// Pure: `now` is always passed in.
import { DateTime } from 'luxon';
import { decideMajor, type BoolFact, type Facts, type NumFact } from './facts';
import type { Classification, ISO, Verdict } from './types';

export const parseISO = (iso: ISO | undefined): DateTime | undefined => {
  if (!iso) return undefined;
  const dt = DateTime.fromISO(iso, { setZone: true });
  return dt.isValid ? dt : undefined;
};

const isEstimated = (c: Classification, ...fields: string[]): boolean =>
  fields.some((f) => c.estimated?.includes(f));

const num = (c: Classification, field: keyof Classification): NumFact => {
  const v = c[field];
  const known = typeof v === 'number' && Number.isFinite(v);
  return { value: known ? (v as number) : undefined, complete: known, estimate: isEstimated(c, field), missing: known ? [] : [field] };
};

const bool = (value: boolean | undefined, field: string, estimate = false): BoolFact => ({
  value, missing: value === undefined ? [field] : [], estimate,
});

/** Art 6: critical services = (a) or (b) or (c). True if any is true; unknown if none true and any unanswered. */
const criticalFact = (c: Classification): BoolFact => {
  const parts = [c.critical?.a, c.critical?.b, c.critical?.c];
  if (parts.includes(true)) return { value: true, missing: [], estimate: false };
  if (parts.includes(undefined)) {
    return { value: undefined, estimate: false,
      missing: (['a', 'b', 'c'] as const).filter((k) => c.critical?.[k] === undefined).map((k) => `critical.${k}`) };
  }
  return { value: false, missing: [], estimate: false };
};

/**
 * Art 3(1): duration from occurrence (else detection) to resolution.
 * READING: R-10 (if not yet resolved, Cairn estimates with `now` and marks the result as an estimate).
 */
export const durationFact = (c: Classification, now: ISO): NumFact => {
  const start = parseISO(c.occurredAt) ?? parseISO(c.detectedAt);
  if (!start) return { complete: false, estimate: false, missing: ['occurredAt'] };
  const resolved = parseISO(c.resolvedAt);
  const end = resolved ?? parseISO(now)!;
  return {
    value: Math.max(0, end.toMillis() - start.toMillis()),
    complete: true,
    estimate: !resolved || isEstimated(c, 'occurredAt', 'detectedAt', 'resolvedAt'),
    missing: [],
  };
};

/**
 * Art 9(3)(b): only downtime on ICT services that support critical or important functions counts.
 * Downtime is measured per Art 3(2) between downtimeStart and downtimeEnd, entered by the user.
 * READING: R-15 (counts only when a person marks the service as supporting critical or important functions;
 * no automatic fallback to the detection time).
 * READING: R-10 (if downtime has not ended, Cairn estimates with `now`).
 */
export const downtimeFact = (c: Classification, now: ISO): NumFact => {
  if (c.downtimeOnCriticalService === false) return { value: 0, complete: true, estimate: false, missing: [] };
  if (c.downtimeOnCriticalService === undefined) {
    return { complete: false, estimate: false, missing: ['downtimeOnCriticalService'] };
  }
  const start = parseISO(c.downtimeStart);
  if (!start) return { complete: false, estimate: false, missing: ['downtimeStart'] };
  const ended = parseISO(c.downtimeEnd);
  const end = ended ?? parseISO(now)!;
  return {
    value: Math.max(0, end.toMillis() - start.toMillis()),
    complete: true,
    estimate: !ended || isEstimated(c, 'downtimeStart', 'downtimeEnd'),
    missing: [],
  };
};

/** Art 7(4): sum the Art 7(1)(a)-(h) lines. Unknown only if no line was entered at all. */
export const economicFact = (c: Classification): NumFact => {
  const lines = Object.values(c.economic ?? {}).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (lines.length === 0) return { complete: false, estimate: false, missing: ['economic'] };
  return { value: lines.reduce((a, b) => a + b, 0), complete: true, estimate: isEstimated(c, 'economic'), missing: [] };
};

export function factsFromIncident(c: Classification, now: ISO): Facts {
  const rep = c.reputational ?? {};
  return {
    critical: criticalFact(c),
    clients: num(c, 'clientsAffected'),
    clientsTotal: num(c, 'clientsTotalForService'),
    counterparties: num(c, 'counterpartiesAffected'),
    counterpartiesTotal: num(c, 'counterpartiesTotalForService'),
    transactions: num(c, 'transactionsAffected'),
    transactionsDailyAvg: num(c, 'transactionsDailyAvg'),
    transactionValue: num(c, 'transactionValueAffectedEUR'),
    transactionValueDailyAvg: num(c, 'transactionValueDailyAvgEUR'),
    relevantClients: bool(c.relevantClientsAffected, 'relevantClientsAffected', isEstimated(c, 'relevantClientsAffected')),
    reputational: {
      media: bool(rep.media, 'reputational.media'),
      complaints: bool(rep.complaints, 'reputational.complaints'),
      regulatory: bool(rep.regulatory, 'reputational.regulatory'),
      clientLoss: bool(rep.clientLoss, 'reputational.clientLoss'),
    },
    durationMs: durationFact(c, now),
    downtimeCriticalMs: downtimeFact(c, now),
    memberStates: c.memberStatesImpacted
      ? { states: [...new Set(c.memberStatesImpacted)], complete: true, missing: [] }
      : { states: [], complete: false, missing: ['memberStatesImpacted'] },
    dataLossCIA: bool(c.dataLoss?.adverseCIAImpact, 'dataLoss.adverseCIAImpact'),
    maliciousAccess: bool(c.dataLoss?.maliciousAccess, 'dataLoss.maliciousAccess'),
    economicEUR: economicFact(c),
  };
}

/** Classify one incident under Art 8(1). Cairn suggests; a person confirms (CLAUDE.md). */
export function classifyIncident(c: Classification, now: ISO): Verdict {
  return decideMajor(factsFromIncident(c, now), c.resolvedAt ? [] : ['R-10']);
}
