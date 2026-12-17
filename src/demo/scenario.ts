// The demo scenario of SPEC.md Section 12, as plain data.
// The Phase 3 demo loader creates its work items from this file, and
// src/rules/__tests__/demo-scenario.test.ts runs the engine on the same data,
// so the demo can never drift from the engine.
// Pure data: no Forge imports.
import type { Classification, Nis2Inputs, Profile } from '../rules/types';

export interface DemoIncident {
  id: string; // stable demo id, used before Jira assigns a key
  summary: string;
  description: string;
  group: 'A' | 'B' | 'C' | 'D';
  classification: Classification;
}

export const DEMO_LABEL = 'cairn-demo';
export const DEMO_ROOT_A = 'DEMO-PROBLEM-A'; // replaced by the real Problem key when loaded
export const DEMO_ROOT_B = 'DEMO-PROBLEM-B';

/** Every other input filled in with values well below its threshold, so nothing is "unknown". */
const quiet = (): Classification => ({
  downtimeOnCriticalService: true,
  critical: { a: true, b: false, c: false },
  clientsAffected: 1_200,
  clientsTotalForService: 250_000,
  counterpartiesAffected: 2,
  counterpartiesTotalForService: 140,
  transactionsAffected: 3_100,
  transactionsDailyAvg: 410_000,
  transactionValueAffectedEUR: 900_000,
  transactionValueDailyAvgEUR: 61_000_000,
  relevantClientsAffected: false,
  reputational: { media: false, complaints: false, regulatory: false, clientLoss: false },
  memberStatesImpacted: ['DE'],
  dataLoss: { adverseCIAImpact: false, maliciousAccess: false },
  estimated: [],
});

/**
 * NIS2 demo (SPEC 7.5): the same incidents, seen by a cloud computing service provider (2024/2690 Art. 7)
 * with EUR 2 000 000 annual turnover, so the Art. 3(1)(a) limit is EUR 100 000 (5 % is lower than 500 000).
 * The judge sets this profile by hand; the demo loader never changes the profile.
 */
export const DEMO_NIS2_PROFILE: Pick<Profile, 'regime' | 'nis2ProviderTypes' | 'nis2AnnualTurnoverEUR'> = {
  regime: 'nis2', nis2ProviderTypes: ['cloud'], nis2AnnualTurnoverEUR: 2_000_000,
};

/** NIS2 inputs: every answer known and below its threshold except what each incident sets. */
const nis2 = (directLossEUR: number, extra: Nis2Inputs = {}): Nis2Inputs => ({
  scheduled: false, directLossEUR, tradeSecrets: false, death: false, healthDamage: false, maliciousAccess: false,
  usersInUnion: 2_000_000, completeOutageMinutes: 0, usersLimited: 40_000, limitedMinutes: 90,
  dataCompromised: false, dataCompromisedMalicious: false, usersDataImpacted: 0, ...extra,
});

const TLS_SUMMARY = 'Payments API TLS handshake failures';
const TLS_TEXT = 'Card payment API calls failed with TLS handshake errors after certificate rotation on the edge proxy.';

export const DEMO_INCIDENTS: DemoIncident[] = [
  // Group A: each alone meets no threshold; together 9(3)(a), 9(3)(b) and 9(6) are met.
  {
    id: 'A1', group: 'A', summary: TLS_SUMMARY, description: TLS_TEXT,
    classification: {
      ...quiet(), rootCause: DEMO_ROOT_A,
      occurredAt: '2026-08-12T07:10:00Z', detectedAt: '2026-08-12T07:18:00Z', awareAt: '2026-08-12T07:25:00Z',
      resolvedAt: '2026-08-12T16:10:00Z', // 9 h
      downtimeStart: '2026-08-12T07:10:00Z', downtimeEnd: '2026-08-12T08:40:00Z', // 1 h 30 m
      economic: { b: 6_500, c: 18_000, f: 12_000, g: 3_000 }, // 39 500
      nis2: nis2(39_500),
    },
  },
  {
    id: 'A2', group: 'A', summary: TLS_SUMMARY, description: TLS_TEXT,
    classification: {
      ...quiet(), rootCause: DEMO_ROOT_A,
      occurredAt: '2026-10-03T13:40:00Z', detectedAt: '2026-10-03T13:52:00Z', awareAt: '2026-10-03T14:00:00Z',
      resolvedAt: '2026-10-04T00:40:00Z', // 11 h
      downtimeStart: '2026-10-03T13:40:00Z', downtimeEnd: '2026-10-03T15:05:00Z', // 1 h 25 m
      economic: { c: 21_000, f: 16_000, h: 4_000 }, // 41 000
      nis2: nis2(41_000),
    },
  },
  {
    id: 'A3', group: 'A', summary: TLS_SUMMARY, description: TLS_TEXT,
    classification: {
      ...quiet(), rootCause: DEMO_ROOT_A,
      occurredAt: '2026-11-28T09:05:00Z', detectedAt: '2026-11-28T09:11:00Z', awareAt: '2026-11-28T09:20:00Z',
      resolvedAt: '2026-11-28T19:05:00Z', // 10 h
      downtimeStart: '2026-11-28T09:05:00Z', downtimeEnd: '2026-11-28T10:45:00Z', // 1 h 40 m
      economic: { b: 5_000, c: 19_500, f: 14_000, g: 2_000 }, // 40 500
      nis2: nis2(40_500), // NIS2 Art. 4: 121 000 together > 100 000
    },
  },
  // Group B: together only duration crosses (12 h 30 m + 13 h = 25 h 30 m), so not major.
  {
    id: 'B1', group: 'B', summary: 'Statement export timeouts',
    description: 'Monthly statement exports timed out for business customers; batch queue stalled.',
    classification: {
      ...quiet(), rootCause: DEMO_ROOT_B,
      occurredAt: '2026-09-15T06:00:00Z', resolvedAt: '2026-09-15T18:30:00Z', // 12 h 30 m
      downtimeStart: '2026-09-15T06:00:00Z', downtimeEnd: '2026-09-15T06:30:00Z', // 30 m
      economic: { c: 7_000, g: 1_000 }, // 8 000
      nis2: nis2(8_000),
    },
  },
  {
    id: 'B2', group: 'B', summary: 'Statement export timeouts',
    description: 'Statement export jobs timed out again; same stalled batch queue.',
    classification: {
      ...quiet(), rootCause: DEMO_ROOT_B,
      occurredAt: '2026-11-10T05:00:00Z', resolvedAt: '2026-11-10T18:00:00Z', // 13 h
      downtimeStart: '2026-11-10T05:00:00Z', downtimeEnd: '2026-11-10T05:40:00Z', // 40 m
      economic: { c: 8_000, g: 1_000 }, // 9 000
      nis2: nis2(9_000), // NIS2 Art. 4: 17 000 together, not met
    },
  },
  // Incident C: critical (Art 6(c)) + 9(5)(b): major on its own, clocks running.
  {
    id: 'C', group: 'C', summary: 'Unauthorised admin login on reporting server',
    description: 'A successful login with a stolen admin credential was found on the regulatory reporting server.',
    classification: {
      ...quiet(),
      critical: { a: true, b: false, c: true },
      occurredAt: '2026-12-10T02:14:00Z', detectedAt: '2026-12-10T06:30:00Z', awareAt: '2026-12-10T07:00:00Z',
      resolvedAt: '2026-12-10T11:00:00Z',
      downtimeOnCriticalService: false,
      dataLoss: { adverseCIAImpact: false, maliciousAccess: true },
      economic: { h: 15_000 },
      nis2: nis2(15_000, { maliciousAccess: true }), // NIS2 Art. 3(1)(e): significant on its own
    },
  },
  // Incident D: same wording as Group A, 20 Apr 2026: a likely repeat but outside the 6-month window.
  {
    id: 'D', group: 'D', summary: TLS_SUMMARY, description: TLS_TEXT,
    classification: {
      ...quiet(),
      occurredAt: '2026-04-20T08:00:00Z', resolvedAt: '2026-04-20T17:00:00Z', // 9 h
      downtimeStart: '2026-04-20T08:00:00Z', downtimeEnd: '2026-04-20T09:00:00Z',
      economic: { c: 12_000 },
      nis2: nis2(12_000),
    },
  },
];

/**
 * Group awareness for the demo (READING R-07): the scheduled monthly check of 1 Dec 2026
 * is when Cairn first found Group A meeting Art 8(2). A person confirms later, so Art 5(2) applies.
 */
export const DEMO_GROUP_A_AWARE_AT = '2026-12-01T05:00:00Z';
