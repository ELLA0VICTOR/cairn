// Types for the pure rules engine. No Forge imports, no I/O, no clock reads.
// Field names follow SPEC.md 6.1 (profile) and 6.2 (incident classification).
// Every input is optional: a missing input makes the dependent threshold
// `unknown` instead of guessing (SPEC 7.1, 7.2).

/** ISO 8601 timestamp with offset or Z, e.g. "2026-12-07T09:00:00Z". */
export type ISO = string;

export type EntityType =
  | 'credit_institution'
  | 'ccp'
  | 'trading_venue'
  | 'payment_institution'
  | 'investment_firm'
  | 'insurer'
  | 'other';

/** Which rulebook the entity reports under. DORA applies instead of NIS2 to financial entities (Directive 2022/2555 recital 28). */
export type Regime = 'dora' | 'nis2';

/** The relevant entities of Regulation 2024/2690 (Art. 1); managed service and managed security service providers share Art. 10. */
export type Nis2ProviderType =
  | 'dns' | 'tld' | 'cloud' | 'data_centre' | 'cdn' | 'managed_service'
  | 'marketplace' | 'search_engine' | 'social_network' | 'trust';

export interface Profile {
  /** Missing in profiles saved before NIS2 existed: DORA. */
  regime?: Regime;
  nis2ProviderTypes?: Nis2ProviderType[];
  /** Total annual turnover in the preceding financial year, EUR (2024/2690 Art. 3(1)(a)). */
  nis2AnnualTurnoverEUR?: number;
  memberState: string; // e.g. "DE"
  timeZone: string; // IANA, e.g. "Europe/Berlin"; all deadline maths runs in this zone
  entityType: EntityType;
  isNis2EssentialOrImportant: boolean; // 2025/301 Art 5(5)
  authorityDisappliedWeekendRule: boolean; // 2025/301 Art 5(6)
  isMicroenterprise: boolean; // 2024/1772 Art 8(2), last subparagraph
  isArt16_1Entity: boolean; // 2024/1772 Art 8(2), last subparagraph
}

/** Art 7(1)(a) to (h) cost and loss lines, in EUR. */
export interface EconomicLines {
  a?: number; b?: number; c?: number; d?: number;
  e?: number; f?: number; g?: number; h?: number;
}

/** One incident's classification inputs (issue property `cairn`, SPEC 6.2). */
export interface Classification {
  occurredAt?: ISO;
  detectedAt?: ISO;
  awareAt?: ISO;
  resolvedAt?: ISO;
  downtimeStart?: ISO;
  downtimeEnd?: ISO;
  downtimeOnCriticalService?: boolean;
  critical?: { a?: boolean; b?: boolean; c?: boolean }; // Art 6(a), (b), (c)
  clientsAffected?: number;
  clientsTotalForService?: number;
  counterpartiesAffected?: number;
  counterpartiesTotalForService?: number;
  transactionsAffected?: number;
  transactionsDailyAvg?: number;
  transactionValueAffectedEUR?: number;
  transactionValueDailyAvgEUR?: number;
  relevantClientsAffected?: boolean; // Art 9(1)(f)
  reputational?: { media?: boolean; complaints?: boolean; regulatory?: boolean; clientLoss?: boolean }; // Art 2(1)
  memberStatesImpacted?: string[]; // Art 4 / 9(4)
  dataLoss?: { adverseCIAImpact?: boolean; maliciousAccess?: boolean }; // Art 9(5)(a), (b)
  economic?: EconomicLines; // Art 7(1), summed per Art 7(4)
  estimated?: string[]; // names of input fields the user marked as estimates
  rootCause?: string; // Problem key; the grouping key (SPEC 7.3(3))
  nis2?: Nis2Inputs; // only used when profile.regime is 'nis2'
}

/**
 * NIS2 inputs (Regulation 2024/2690). Every one optional: missing = unknown (READING R-11).
 * Users are counted per Art. 3(3) (for trust services, users or relying parties); durations in minutes.
 */
export interface Nis2Inputs {
  scheduled?: boolean; // Art 3(2): scheduled interruption or planned maintenance
  directLossEUR?: number; // Art 3(1)(a)
  tradeSecrets?: boolean; // Art 3(1)(b)
  death?: boolean; // Art 3(1)(c)
  healthDamage?: boolean; // Art 3(1)(d)
  maliciousAccess?: boolean; // Art 3(1)(e)
  usersInUnion?: number; // the service's users in the Union (denominator of the 5 %, 1 % and 0,1 % tests)
  completeOutageMinutes?: number; // complete unavailability (0 = none)
  usersCompletelyUnavailable?: number; // Arts 11-13(a)
  limitedMinutes?: number; // limited availability, duration
  usersLimited?: number; // users impacted by limited availability
  slowResponseMinutes?: number; // Arts 5(b), 6(b): period with average response time over 10 s
  weeklyUnavailableMinutes?: number; // Art 14(b): unavailable time in one calendar week
  dataCompromised?: boolean; // integrity, confidentiality or authenticity of data compromised
  dataCompromisedMalicious?: boolean; // ... as a result of a suspectedly malicious action
  usersDataImpacted?: number; // users impacted by the data compromise
  dnsMisconfigOnly?: boolean; // Art 5(c) exception: only incorrect data because of misconfiguration
  dnsMisconfigDomains?: number; // domain names with incorrect data
  domainsManaged?: number; // domain names managed by the DNS service provider
  physicalAccessCompromised?: boolean; // Arts 8(d), 14(d)
}

export type TriState = 'met' | 'not_met' | 'unknown';

/** One condition inside a threshold, e.g. 9(1)(a). */
export interface ConditionResult {
  id: string; // e.g. "9(1)(a)"
  result: TriState;
  detail: string; // plain-words explanation with the numbers used
  missing: string[]; // inputs that would settle an unknown
}

/** One materiality threshold of Art 9. */
export interface ThresholdResult {
  id: ThresholdId;
  article: string; // e.g. "Art. 9(3)" of Regulation 2024/1772
  title: string;
  result: TriState;
  conditions: ConditionResult[];
  missing: string[];
  estimate: boolean; // true if any input used is an estimate
}

export type ThresholdId = '9(1)' | '9(2)' | '9(3)' | '9(4)' | '9(5)(a)' | '9(5)(b)' | '9(6)' | `nis2:${string}`;

export type VerdictKind = 'major' | 'not_major' | 'insufficient';

export interface Verdict {
  /** Missing = DORA. For NIS2, 'major' means significant (2024/2690 Art. 3). */
  regime?: Regime;
  verdict: VerdictKind;
  criticalServices: TriState; // Art 6, required by Art 8(1)
  thresholds: ThresholdResult[];
  /** The "other" thresholds counted for Art 8(1)(b): all except 9(5)(b). */
  otherMet: ThresholdId[];
  otherUnknown: ThresholdId[];
  reason: string; // one sentence, plain words
  missing: string[]; // inputs that would settle the verdict
  estimate: boolean;
  readings: string[]; // ids from docs/INTERPRETATIONS.md applied in this result
}
