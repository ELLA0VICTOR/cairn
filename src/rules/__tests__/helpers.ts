import { DateTime } from 'luxon';
import type { Classification, ConditionResult, Profile, ThresholdId, Verdict } from '../types';

export const BERLIN = 'Europe/Berlin';

/** "2026-12-07 09:00" in Europe/Berlin -> ISO with offset. */
export const berlin = (local: string): string =>
  DateTime.fromFormat(local, 'yyyy-MM-dd HH:mm', { zone: BERLIN }).toISO()!;

/** An ISO instant shown as Berlin local "yyyy-MM-dd HH:mm ccc". */
export const inBerlin = (iso: string | undefined): string =>
  iso ? DateTime.fromISO(iso).setZone(BERLIN).toFormat('yyyy-MM-dd HH:mm ccc') : 'none';

export const profile = (overrides: Partial<Profile> = {}): Profile => ({
  memberState: 'DE',
  timeZone: BERLIN,
  entityType: 'payment_institution',
  isNis2EssentialOrImportant: false,
  authorityDisappliedWeekendRule: false,
  isMicroenterprise: false,
  isArt16_1Entity: false,
  ...overrides,
});

export const NOW = '2026-12-15T12:00:00Z';

/**
 * An incident where every input is known and below its threshold, critical services affected.
 * Tests switch on exactly what they need, so nothing else is "unknown".
 */
export const quietIncident = (overrides: Partial<Classification> = {}): Classification => ({
  occurredAt: '2026-12-07T08:00:00Z',
  detectedAt: '2026-12-07T08:05:00Z',
  awareAt: '2026-12-07T08:10:00Z',
  resolvedAt: '2026-12-07T09:00:00Z', // 1 h
  downtimeOnCriticalService: true,
  downtimeStart: '2026-12-07T08:00:00Z',
  downtimeEnd: '2026-12-07T08:30:00Z', // 30 m
  critical: { a: true, b: false, c: false },
  clientsAffected: 100,
  clientsTotalForService: 10_000,
  counterpartiesAffected: 1,
  counterpartiesTotalForService: 100,
  transactionsAffected: 10,
  transactionsDailyAvg: 10_000,
  transactionValueAffectedEUR: 1_000,
  transactionValueDailyAvgEUR: 1_000_000,
  relevantClientsAffected: false,
  reputational: { media: false, complaints: false, regulatory: false, clientLoss: false },
  memberStatesImpacted: ['DE'],
  dataLoss: { adverseCIAImpact: false, maliciousAccess: false },
  economic: { c: 1_000 },
  estimated: [],
  ...overrides,
});

export const threshold = (v: Verdict, id: ThresholdId) => {
  const t = v.thresholds.find((x) => x.id === id);
  if (!t) throw new Error(`threshold ${id} missing`);
  return t;
};

export const condition = (v: Verdict, id: string): ConditionResult => {
  const c = v.thresholds.flatMap((t) => t.conditions).find((x) => x.id === id);
  if (!c) throw new Error(`condition ${id} missing`);
  return c;
};

/** Start + h hours + m minutes, as ISO (UTC). */
export const plus = (iso: string, h: number, m = 0): string =>
  DateTime.fromISO(iso, { zone: 'utc' }).plus({ hours: h, minutes: m }).toISO()!;
