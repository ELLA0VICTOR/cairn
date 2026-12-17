// The incident form <-> the stored classification (SPEC 6.2).
// Times are typed in the entity's time zone (profile.timeZone) and stored as ISO with offset.
// Yes/no questions have three answers: yes, no, or not answered yet. "Not answered" stays
// unknown in the engine; Cairn never fills it in (READING R-11).
import { DateTime } from 'luxon';
import type { Classification, ISO, Nis2Inputs } from '../rules';
import type { StoredClassification } from './model';

export type Answer = 'yes' | 'no' | '';

export interface LocalDateTime {
  date: string; // YYYY-MM-DD, or ''
  time: string; // HH:mm, or ''
}

export const TIME_FIELDS = ['occurredAt', 'detectedAt', 'awareAt', 'resolvedAt', 'downtimeStart', 'downtimeEnd'] as const;
export type TimeField = (typeof TIME_FIELDS)[number];

export const NUMBER_FIELDS = [
  'clientsAffected', 'clientsTotalForService', 'counterpartiesAffected', 'counterpartiesTotalForService',
  'transactionsAffected', 'transactionsDailyAvg', 'transactionValueAffectedEUR', 'transactionValueDailyAvgEUR',
] as const;
export type NumberField = (typeof NUMBER_FIELDS)[number];

export const ECONOMIC_LINES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export type EconomicLine = (typeof ECONOMIC_LINES)[number];

export const ANSWER_FIELDS = [
  'criticalA', 'criticalB', 'criticalC', 'downtimeOnCriticalService', 'relevantClientsAffected',
  'repMedia', 'repComplaints', 'repRegulatory', 'repClientLoss', 'dataLossCIA', 'maliciousAccess',
] as const;
export type AnswerField = (typeof ANSWER_FIELDS)[number];

/** NIS2 inputs (Implementing Regulation 2024/2690), stored under `nis2`. */
export const NIS2_NUMBER_FIELDS = [
  'directLossEUR', 'usersInUnion', 'completeOutageMinutes', 'usersCompletelyUnavailable', 'limitedMinutes', 'usersLimited',
  'slowResponseMinutes', 'weeklyUnavailableMinutes', 'usersDataImpacted', 'dnsMisconfigDomains', 'domainsManaged',
] as const satisfies readonly (keyof Nis2Inputs)[];
export type Nis2NumberField = (typeof NIS2_NUMBER_FIELDS)[number];

export const NIS2_ANSWER_FIELDS = [
  'scheduled', 'tradeSecrets', 'death', 'healthDamage', 'maliciousAccess', 'dataCompromised', 'dataCompromisedMalicious',
  'dnsMisconfigOnly', 'physicalAccessCompromised',
] as const satisfies readonly (keyof Nis2Inputs)[];
export type Nis2AnswerField = (typeof NIS2_ANSWER_FIELDS)[number];

/**
 * Each "these are estimates" tick box covers a group of inputs (DORA: Art 1(5), 3(1), 7(3) allow estimates;
 * NIS2: 2024/2690 recital 32 allows an estimate of the number of users).
 */
export const ESTIMATE_GROUPS = {
  times: ['occurredAt', 'detectedAt', 'resolvedAt', 'downtimeStart', 'downtimeEnd'],
  clients: ['clientsAffected', 'clientsTotalForService', 'counterpartiesAffected', 'counterpartiesTotalForService', 'relevantClientsAffected'],
  transactions: ['transactionsAffected', 'transactionsDailyAvg', 'transactionValueAffectedEUR', 'transactionValueDailyAvgEUR'],
  economic: ['economic'],
  nis2Loss: ['nis2.directLossEUR'],
  nis2Users: ['nis2.usersInUnion', 'nis2.usersCompletelyUnavailable', 'nis2.usersLimited', 'nis2.usersDataImpacted', 'nis2.dnsMisconfigDomains', 'nis2.domainsManaged'],
  nis2Durations: ['nis2.completeOutageMinutes', 'nis2.limitedMinutes', 'nis2.slowResponseMinutes', 'nis2.weeklyUnavailableMinutes'],
} as const;
export type EstimateGroup = keyof typeof ESTIMATE_GROUPS;

export interface FormValues {
  times: Record<TimeField, LocalDateTime>;
  numbers: Record<NumberField, string>;
  economic: Record<EconomicLine, string>;
  answers: Record<AnswerField, Answer>;
  memberStates: string[];
  estimates: Record<EstimateGroup, boolean>;
  nis2Numbers: Record<Nis2NumberField, string>;
  nis2Answers: Record<Nis2AnswerField, Answer>;
}

export interface FormResult {
  classification?: StoredClassification;
  errors: Partial<Record<string, string>>;
}

const toAnswer = (b: boolean | undefined): Answer => (b === undefined ? '' : b ? 'yes' : 'no');
const fromAnswer = (a: Answer): boolean | undefined => (a === '' ? undefined : a === 'yes');

const numText = (n: number | undefined): string => (n === undefined ? '' : String(n));

export function emptyForm(): FormValues {
  const t = (): LocalDateTime => ({ date: '', time: '' });
  return {
    times: { occurredAt: t(), detectedAt: t(), awareAt: t(), resolvedAt: t(), downtimeStart: t(), downtimeEnd: t() },
    numbers: Object.fromEntries(NUMBER_FIELDS.map((f) => [f, ''])) as Record<NumberField, string>,
    economic: Object.fromEntries(ECONOMIC_LINES.map((l) => [l, ''])) as Record<EconomicLine, string>,
    answers: Object.fromEntries(ANSWER_FIELDS.map((f) => [f, ''])) as Record<AnswerField, Answer>,
    memberStates: [],
    estimates: { times: false, clients: false, transactions: false, economic: false, nis2Loss: false, nis2Users: false, nis2Durations: false },
    nis2Numbers: Object.fromEntries(NIS2_NUMBER_FIELDS.map((f) => [f, ''])) as Record<Nis2NumberField, string>,
    nis2Answers: Object.fromEntries(NIS2_ANSWER_FIELDS.map((f) => [f, ''])) as Record<Nis2AnswerField, Answer>,
  };
}

/** ISO -> date and time as shown in the entity's zone. */
export function isoToLocal(iso: ISO | undefined, zone: string): LocalDateTime {
  if (!iso) return { date: '', time: '' };
  const dt = DateTime.fromISO(iso, { setZone: true });
  if (!dt.isValid) return { date: '', time: '' };
  const z = dt.setZone(zone);
  return { date: z.toISODate()!, time: z.toFormat('HH:mm') };
}

/** Date and time typed in the entity's zone -> ISO, or an error message. */
export function localToIso(v: LocalDateTime, zone: string): { iso?: ISO; error?: string } {
  const date = v.date.trim();
  const time = v.time.trim();
  if (!date && !time) return {};
  if (!date) return { error: 'Add a date as well as the time.' };
  if (!time) return { error: 'Add a time as well as the date.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Use the date picker (YYYY-MM-DD).' };
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return { error: 'Use a 24-hour time such as 09:30.' };
  const [hh, mm] = [Number(m[1]), Number(m[2])];
  if (hh > 23 || mm > 59) return { error: 'Use a 24-hour time such as 09:30.' };
  const dt = DateTime.fromISO(date, { zone }).set({ hour: hh, minute: mm, second: 0, millisecond: 0 });
  if (!dt.isValid) return { error: 'This is not a valid date.' };
  // A time skipped by a clock change (e.g. 02:30 on the last Sunday of March) does not exist.
  if (dt.hour !== hh || dt.minute !== mm) return { error: `This time does not exist in ${zone}: the clocks change then.` };
  return { iso: dt.toISO()! };
}

/** Parse "1 200", "1,200" or "1200.50" as a non-negative number. */
export function parseAmount(text: string): { value?: number; error?: string } {
  const t = text.trim().replace(/[\s  ]/g, '').replace(/,/g, '');
  if (!t) return {};
  if (!/^\d+(\.\d+)?$/.test(t)) return { error: 'Enter a number of zero or more, for example 12 500.' };
  const value = Number(t);
  return Number.isFinite(value) ? { value } : { error: 'This number is too large.' };
}

export function toFormValues(c: Classification | undefined, zone: string): FormValues {
  const f = emptyForm();
  if (!c) return f;
  for (const k of TIME_FIELDS) f.times[k] = isoToLocal(c[k], zone);
  for (const k of NUMBER_FIELDS) f.numbers[k] = numText(c[k]);
  for (const l of ECONOMIC_LINES) f.economic[l] = numText(c.economic?.[l]);
  f.answers = {
    criticalA: toAnswer(c.critical?.a), criticalB: toAnswer(c.critical?.b), criticalC: toAnswer(c.critical?.c),
    downtimeOnCriticalService: toAnswer(c.downtimeOnCriticalService),
    relevantClientsAffected: toAnswer(c.relevantClientsAffected),
    repMedia: toAnswer(c.reputational?.media), repComplaints: toAnswer(c.reputational?.complaints),
    repRegulatory: toAnswer(c.reputational?.regulatory), repClientLoss: toAnswer(c.reputational?.clientLoss),
    dataLossCIA: toAnswer(c.dataLoss?.adverseCIAImpact), maliciousAccess: toAnswer(c.dataLoss?.maliciousAccess),
  };
  f.memberStates = [...(c.memberStatesImpacted ?? [])];
  for (const k of NIS2_NUMBER_FIELDS) f.nis2Numbers[k] = numText(c.nis2?.[k]);
  for (const k of NIS2_ANSWER_FIELDS) f.nis2Answers[k] = toAnswer(c.nis2?.[k]);
  for (const g of Object.keys(ESTIMATE_GROUPS) as EstimateGroup[]) {
    f.estimates[g] = ESTIMATE_GROUPS[g].some((field) => c.estimated?.includes(field));
  }
  return f;
}

const sameInstant = (a: ISO | undefined, b: ISO | undefined): boolean => {
  if (!a || !b) return a === b;
  return DateTime.fromISO(a).toMillis() === DateTime.fromISO(b).toMillis();
};

/**
 * Form -> classification to store. `previous` is the stored value (or the Jira pre-fill draft):
 * its confirmation, submissions and root cause are kept, an unchanged time keeps its exact ISO text,
 * and "from Jira" marks survive only on fields the person did not change.
 */
export function fromFormValues(v: FormValues, zone: string, previous: StoredClassification | undefined): FormResult {
  const errors: FormResult['errors'] = {};
  const times: Partial<Record<TimeField, ISO>> = {};
  for (const k of TIME_FIELDS) {
    const r = localToIso(v.times[k], zone);
    if (r.error) errors[k] = r.error;
    else if (r.iso) times[k] = previous?.[k] && sameInstant(previous[k], r.iso) ? previous[k] : r.iso;
  }
  const numbers: Partial<Record<NumberField, number>> = {};
  for (const k of NUMBER_FIELDS) {
    const r = parseAmount(v.numbers[k]);
    if (r.error) errors[k] = r.error;
    else if (r.value !== undefined) numbers[k] = r.value;
  }
  const economic: Partial<Record<EconomicLine, number>> = {};
  for (const l of ECONOMIC_LINES) {
    const r = parseAmount(v.economic[l]);
    if (r.error) errors[`economic.${l}`] = r.error;
    else if (r.value !== undefined) economic[l] = r.value;
  }

  const before = (a?: ISO, b?: ISO) => !!a && !!b && DateTime.fromISO(b).toMillis() < DateTime.fromISO(a).toMillis();
  if (!errors.resolvedAt && before(times.occurredAt ?? times.detectedAt, times.resolvedAt)) {
    errors.resolvedAt = 'Resolved comes before the incident started.';
  }
  if (!errors.downtimeEnd && before(times.downtimeStart, times.downtimeEnd)) {
    errors.downtimeEnd = 'Downtime end comes before its start.';
  }
  if (!errors.detectedAt && before(times.occurredAt, times.detectedAt)) {
    errors.detectedAt = 'Detected comes before the incident occurred.';
  }
  // NIS2 inputs: a form from an older page may not have them; then the stored ones are kept.
  let nis2: Nis2Inputs | undefined = previous?.nis2;
  if (v.nis2Numbers && v.nis2Answers) {
    const n: Record<string, number | boolean | undefined> = {};
    for (const k of NIS2_NUMBER_FIELDS) {
      const r = parseAmount(String(v.nis2Numbers[k] ?? ''));
      if (r.error) errors[`nis2.${k}`] = r.error;
      else n[k] = r.value;
    }
    for (const k of NIS2_ANSWER_FIELDS) {
      const ans = v.nis2Answers[k];
      n[k] = fromAnswer(ans === 'yes' || ans === 'no' ? ans : '');
    }
    nis2 = n as Nis2Inputs;
  }
  if (Object.keys(errors).length > 0) return { errors };

  const a = v.answers;
  const estimated = (Object.keys(ESTIMATE_GROUPS) as EstimateGroup[])
    .filter((g) => v.estimates?.[g])
    .flatMap((g) => [...ESTIMATE_GROUPS[g]]);

  const c: StoredClassification = {
    version: 1,
    ...times,
    ...numbers,
    downtimeOnCriticalService: fromAnswer(a.downtimeOnCriticalService),
    critical: { a: fromAnswer(a.criticalA), b: fromAnswer(a.criticalB), c: fromAnswer(a.criticalC) },
    relevantClientsAffected: fromAnswer(a.relevantClientsAffected),
    reputational: {
      media: fromAnswer(a.repMedia), complaints: fromAnswer(a.repComplaints),
      regulatory: fromAnswer(a.repRegulatory), clientLoss: fromAnswer(a.repClientLoss),
    },
    // Empty = not answered yet (the entity's own Member State is always one of them).
    memberStatesImpacted: v.memberStates.length > 0 ? [...new Set(v.memberStates)] : undefined,
    dataLoss: { adverseCIAImpact: fromAnswer(a.dataLossCIA), maliciousAccess: fromAnswer(a.maliciousAccess) },
    economic: Object.keys(economic).length > 0 ? economic : undefined,
    estimated: estimated.length > 0 ? estimated : undefined,
    nis2,
  };

  // Keep what the form does not edit.
  if (previous) {
    for (const k of ['rootCause', 'classifiedBy', 'classifiedAt', 'verdict', 'cairnVerdict', 'overrideReason',
      'initialSubmittedAt', 'intermediateSubmittedAt', 'finalSubmittedAt', 'initialMarkedAt', 'intermediateMarkedAt',
      'finalMarkedAt', 'regime'] as const) {
      if (previous[k] !== undefined) (c as unknown as Record<string, unknown>)[k] = previous[k];
    }
    const kept = (previous.fromJira ?? []).filter((field) =>
      (TIME_FIELDS as readonly string[]).includes(field) && sameInstant(previous[field as TimeField], c[field as TimeField]));
    if (kept.length > 0) c.fromJira = kept;
  }
  return { classification: dropUndefined(c), errors: {} };
}

/** Remove undefined keys (and objects left empty) so the stored JSON stays small and stable. */
export function dropUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(dropUndefined) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      const cleaned = dropUndefined(v);
      if (cleaned && typeof cleaned === 'object' && !Array.isArray(cleaned) && Object.keys(cleaned).length === 0) continue;
      out[k] = cleaned;
    }
    return out as T;
  }
  return value;
}

// ------------------------------------------------------------------ NIS2: which questions to ask

type Nis2Field = Nis2NumberField | Nis2AnswerField;
const ALL_TYPES = ['dns', 'tld', 'cloud', 'data_centre', 'cdn', 'managed_service', 'marketplace', 'search_engine', 'social_network', 'trust'] as const;
const CLOUD_LIKE = ['cloud', 'cdn', 'managed_service'] as const;
const PLATFORMS = ['marketplace', 'search_engine', 'social_network'] as const;

/** For each provider-specific input, the provider types whose article uses it (2024/2690 Arts. 5 to 14). */
export const NIS2_FIELD_TYPES: Partial<Record<Nis2Field, readonly string[]>> = {
  usersInUnion: [...CLOUD_LIKE, ...PLATFORMS, 'trust'],
  completeOutageMinutes: ['dns', 'tld', ...CLOUD_LIKE, 'data_centre', 'trust'],
  slowResponseMinutes: ['dns', 'tld'],
  usersCompletelyUnavailable: [...PLATFORMS],
  usersLimited: [...CLOUD_LIKE, ...PLATFORMS, 'trust'],
  limitedMinutes: [...CLOUD_LIKE, 'data_centre'],
  weeklyUnavailableMinutes: ['trust'],
  dataCompromised: [...ALL_TYPES],
  dataCompromisedMalicious: [...CLOUD_LIKE, 'data_centre', ...PLATFORMS],
  usersDataImpacted: [...CLOUD_LIKE, ...PLATFORMS, 'trust'],
  dnsMisconfigOnly: ['dns'],
  dnsMisconfigDomains: ['dns'],
  domainsManaged: ['dns'],
  physicalAccessCompromised: ['data_centre', 'trust'],
};

/** The general Art. 3(1) and 3(2) questions are always asked; the others only for the provider types in the profile. */
export const nis2Asks = (field: Nis2Field, types: readonly string[]): boolean => {
  const needed = NIS2_FIELD_TYPES[field];
  return !needed || needed.some((t) => types.includes(t));
};
