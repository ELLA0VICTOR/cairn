// NIS2: Commission Implementing Regulation (EU) 2024/2690 Arts. 3, 4 and 5-14, Directive (EU) 2022/2555 Art. 23(4).
// Strict comparisons throughout: "more than" and "exceeds" are >.
import { describe, expect, it } from 'vitest';
import { assessNis2Group, classifyNis2, computeNis2Clocks } from '../nis2Engine';
import { assessGroupFor, classifyFor, clocksFor, regimeOf } from '../regime';
import { recurringRuleApplies } from '../recurring';
import type { Classification, Nis2Inputs, Nis2ProviderType, Profile } from '../types';
import { berlin, inBerlin, NOW, profile } from './helpers';

const nis2Profile = (types: Nis2ProviderType[] = ['cloud'], o: Partial<Profile> = {}): Profile =>
  profile({ regime: 'nis2', nis2ProviderTypes: types, nis2AnnualTurnoverEUR: 100_000_000, ...o });

/** Every general input known and quiet; provider inputs added per test. */
const quiet = (n: Nis2Inputs = {}, o: Partial<Classification> = {}): Classification => ({
  occurredAt: '2026-12-07T08:00:00Z',
  nis2: {
    scheduled: false, directLossEUR: 0, tradeSecrets: false, death: false, healthDamage: false, maliciousAccess: false,
    usersInUnion: 10_000_000, completeOutageMinutes: 0, usersCompletelyUnavailable: 0, limitedMinutes: 0, usersLimited: 0,
    slowResponseMinutes: 0, weeklyUnavailableMinutes: 0, dataCompromised: false, dataCompromisedMalicious: false,
    usersDataImpacted: 0, physicalAccessCompromised: false, ...n,
  },
  ...o,
});

const crit = (c: Classification, p: Profile, article: string) => {
  const t = classifyNis2(c, p, NOW).thresholds.find((k) => k.article === article);
  if (!t) throw new Error(`no criterion ${article}`);
  return t.result;
};

describe('Regime dispatch (Directive 2022/2555 recital 28)', () => {
  it('A profile without a regime is DORA', () => {
    expect(regimeOf(profile())).toBe('dora');
    expect(classifyFor(quiet(), profile(), NOW).regime).toBeUndefined();
  });
  it('A NIS2 profile uses the NIS2 rules', () => {
    expect(classifyFor(quiet(), nis2Profile(), NOW).regime).toBe('nis2');
    expect(assessGroupFor('P-1', [], nis2Profile(), NOW).regime).toBe('nis2');
  });
  it('2024/2690 Art. 4 has no microenterprise exclusion', () => {
    expect(recurringRuleApplies(nis2Profile(['cloud'], { isMicroenterprise: true }))).toBe(true);
  });
});

describe('Art. 3(1) general criteria', () => {
  it('Quiet incident with every input known -> not significant', () => {
    expect(classifyNis2(quiet(), nis2Profile(), NOW).verdict).toBe('not_major');
  });
  it('Art. 3(1)(a): loss EUR 500 001 exceeds EUR 500 000 -> met', () => {
    expect(crit(quiet({ directLossEUR: 500_001 }), nis2Profile(), 'Art. 3(1)(a)')).toBe('met');
  });
  it('Art. 3(1)(a): loss exactly EUR 500 000 with large turnover -> not met (exceeds is strict)', () => {
    expect(crit(quiet({ directLossEUR: 500_000 }), nis2Profile(), 'Art. 3(1)(a)')).toBe('not_met');
  });
  it('Art. 3(1)(a): 5 % of turnover is lower -> turnover 2 000 000, loss 100 001 -> met', () => {
    expect(crit(quiet({ directLossEUR: 100_001 }), nis2Profile(['cloud'], { nis2AnnualTurnoverEUR: 2_000_000 }), 'Art. 3(1)(a)')).toBe('met');
  });
  it('Art. 3(1)(a): turnover 2 000 000, loss exactly 100 000 -> not met', () => {
    expect(crit(quiet({ directLossEUR: 100_000 }), nis2Profile(['cloud'], { nis2AnnualTurnoverEUR: 2_000_000 }), 'Art. 3(1)(a)')).toBe('not_met');
  });
  it('Art. 3(1)(a) / READING R-11: turnover unknown and loss below EUR 500 000 -> unknown, not "not met"', () => {
    expect(crit(quiet({ directLossEUR: 1_000 }), nis2Profile(['cloud'], { nis2AnnualTurnoverEUR: undefined }), 'Art. 3(1)(a)')).toBe('unknown');
  });
  it('Art. 3(1)(a): turnover unknown but loss above EUR 500 000 -> met either way', () => {
    expect(crit(quiet({ directLossEUR: 600_000 }), nis2Profile(['cloud'], { nis2AnnualTurnoverEUR: undefined }), 'Art. 3(1)(a)')).toBe('met');
  });
  it.each([
    ['Art. 3(1)(b)', { tradeSecrets: true }],
    ['Art. 3(1)(c)', { death: true }],
    ['Art. 3(1)(d)', { healthDamage: true }],
    ['Art. 3(1)(e)', { maliciousAccess: true }],
  ] as const)('%s: answered yes -> significant', (article, n) => {
    const v = classifyNis2(quiet(n), nis2Profile(), NOW);
    expect(v.verdict).toBe('major');
    expect(v.reason).toContain(article);
  });
  it('Art. 3(1)(g): no provider type in the profile -> cannot check Arts. 5 to 14', () => {
    const v = classifyNis2(quiet(), nis2Profile([]), NOW);
    expect(v.verdict).toBe('insufficient');
    expect(v.missing).toContain('profile.nis2ProviderTypes');
  });
  it('READING R-11: a missing answer stays unknown', () => {
    const v = classifyNis2(quiet({ death: undefined }), nis2Profile(), NOW);
    expect(v.verdict).toBe('insufficient');
    expect(v.missing).toContain('nis2.death');
  });
});

describe('Art. 3(2) scheduled interruptions', () => {
  it('Art. 3(2): scheduled maintenance with a criterion met -> not significant', () => {
    const v = classifyNis2(quiet({ scheduled: true, death: true }), nis2Profile(), NOW);
    expect(v.verdict).toBe('not_major');
    expect(v.reason).toContain('Art. 3(2)');
  });
  it('Art. 3(2) / READING R-18: criterion met but "scheduled?" unanswered -> not enough data', () => {
    const v = classifyNis2(quiet({ scheduled: undefined, death: true }), nis2Profile(), NOW);
    expect(v.verdict).toBe('insufficient');
    expect(v.missing).toEqual(['nis2.scheduled']);
  });
});

describe('Art. 5 DNS service providers', () => {
  const p = nis2Profile(['dns']);
  it('Art. 5(a): resolution down 31 minutes -> met; 30 minutes -> not met', () => {
    expect(crit(quiet({ completeOutageMinutes: 31 }), p, 'Art. 5(a)')).toBe('met');
    expect(crit(quiet({ completeOutageMinutes: 30 }), p, 'Art. 5(a)')).toBe('not_met');
  });
  it('Art. 5(b): average response over 10 s for 61 minutes -> met; 60 minutes -> not met', () => {
    expect(crit(quiet({ slowResponseMinutes: 61 }), p, 'Art. 5(b)')).toBe('met');
    expect(crit(quiet({ slowResponseMinutes: 60 }), p, 'Art. 5(b)')).toBe('not_met');
  });
  it('Art. 5(c): DNS data compromised -> met', () => {
    expect(crit(quiet({ dataCompromised: true, dnsMisconfigOnly: false }), p, 'Art. 5(c)')).toBe('met');
  });
  it('Art. 5(c) exception: misconfiguration of 999 of 100 000 domains (0.999 %) -> not met', () => {
    expect(crit(quiet({ dataCompromised: true, dnsMisconfigOnly: true, dnsMisconfigDomains: 999, domainsManaged: 100_000 }), p, 'Art. 5(c)')).toBe('not_met');
  });
  it('Art. 5(c) exception: 1 000 domain names is not "fewer than 1 000" -> met', () => {
    expect(crit(quiet({ dataCompromised: true, dnsMisconfigOnly: true, dnsMisconfigDomains: 1_000, domainsManaged: 1_000_000 }), p, 'Art. 5(c)')).toBe('met');
  });
  it('Art. 5(c) exception: 20 of 1 000 domains (2 %) is more than 1 % -> met', () => {
    expect(crit(quiet({ dataCompromised: true, dnsMisconfigOnly: true, dnsMisconfigDomains: 20, domainsManaged: 1_000 }), p, 'Art. 5(c)')).toBe('met');
  });
  it('Art. 5(c) exception: exactly 1 % ("no more than") -> not met', () => {
    expect(crit(quiet({ dataCompromised: true, dnsMisconfigOnly: true, dnsMisconfigDomains: 10, domainsManaged: 1_000 }), p, 'Art. 5(c)')).toBe('not_met');
  });
});

describe('Art. 6 TLD name registries', () => {
  const p = nis2Profile(['tld']);
  it('Art. 6(a): any complete unavailability -> met', () => {
    expect(crit(quiet({ completeOutageMinutes: 1 }), p, 'Art. 6(a)')).toBe('met');
    expect(crit(quiet({ completeOutageMinutes: 0 }), p, 'Art. 6(a)')).toBe('not_met');
  });
  it('Art. 6(b): slow for more than one hour -> met', () => {
    expect(crit(quiet({ slowResponseMinutes: 61 }), p, 'Art. 6(b)')).toBe('met');
  });
  it('Art. 6(c): TLD data compromised -> met', () => {
    expect(crit(quiet({ dataCompromised: true }), p, 'Art. 6(c)')).toBe('met');
  });
});

describe('Art. 7 cloud computing (same structure as Arts. 9 and 10)', () => {
  const p = nis2Profile(['cloud']);
  it('Art. 7(a): down 31 minutes -> met; 30 -> not met', () => {
    expect(crit(quiet({ completeOutageMinutes: 31 }), p, 'Art. 7(a)')).toBe('met');
    expect(crit(quiet({ completeOutageMinutes: 30 }), p, 'Art. 7(a)')).toBe('not_met');
  });
  it('Art. 7(b): over 1 000 000 users limited for 61 minutes -> met', () => {
    expect(crit(quiet({ usersLimited: 1_000_001, limitedMinutes: 61 }), p, 'Art. 7(b)')).toBe('met');
  });
  it('Art. 7(b): many users but exactly one hour -> not met (both conditions needed)', () => {
    expect(crit(quiet({ usersLimited: 5_000_000, limitedMinutes: 60 }), p, 'Art. 7(b)')).toBe('not_met');
  });
  it('Art. 7(b): 5 % is the smaller number -> 1 000 000 users in the Union, 50 001 limited for 2 h -> met', () => {
    expect(crit(quiet({ usersInUnion: 1_000_000, usersLimited: 50_001, limitedMinutes: 120 }), p, 'Art. 7(b)')).toBe('met');
  });
  it('Art. 7(b): exactly 5 % -> not met', () => {
    expect(crit(quiet({ usersInUnion: 1_000_000, usersLimited: 50_000, limitedMinutes: 120 }), p, 'Art. 7(b)')).toBe('not_met');
  });
  it('Art. 7(b) / READING R-11: users in the Union unknown, 50 000 users -> unknown', () => {
    expect(crit(quiet({ usersInUnion: undefined, usersLimited: 50_000, limitedMinutes: 120 }), p, 'Art. 7(b)')).toBe('unknown');
  });
  it('Art. 7(c): data compromised by a suspectedly malicious action -> met', () => {
    expect(crit(quiet({ dataCompromised: true, dataCompromisedMalicious: true }), p, 'Art. 7(c)')).toBe('met');
    expect(crit(quiet({ dataCompromised: true, dataCompromisedMalicious: false }), p, 'Art. 7(c)')).toBe('not_met');
  });
  it('Art. 7(d): data compromised for more than 1 000 000 users -> met', () => {
    expect(crit(quiet({ dataCompromised: true, usersDataImpacted: 1_000_001 }), p, 'Art. 7(d)')).toBe('met');
  });
  it('Art. 9 CDN and Art. 10 managed services use the same 30-minute test', () => {
    expect(crit(quiet({ completeOutageMinutes: 31 }), nis2Profile(['cdn']), 'Art. 9(a)')).toBe('met');
    expect(crit(quiet({ completeOutageMinutes: 31 }), nis2Profile(['managed_service']), 'Art. 10(a)')).toBe('met');
  });
});

describe('Art. 8 data centre service providers', () => {
  const p = nis2Profile(['data_centre']);
  it('Art. 8(a): any complete unavailability -> met', () => {
    expect(crit(quiet({ completeOutageMinutes: 5 }), p, 'Art. 8(a)')).toBe('met');
  });
  it('Art. 8(b): limited for 61 minutes -> met; 60 -> not met', () => {
    expect(crit(quiet({ limitedMinutes: 61 }), p, 'Art. 8(b)')).toBe('met');
    expect(crit(quiet({ limitedMinutes: 60 }), p, 'Art. 8(b)')).toBe('not_met');
  });
  it('Art. 8(d): physical access compromised -> met', () => {
    expect(crit(quiet({ physicalAccessCompromised: true }), p, 'Art. 8(d)')).toBe('met');
  });
});

describe('Arts. 11 to 13 marketplaces, search engines, social networks', () => {
  it('Art. 11(a): completely unavailable for 1 000 001 users -> met', () => {
    expect(crit(quiet({ usersCompletelyUnavailable: 1_000_001 }), nis2Profile(['marketplace']), 'Art. 11(a)')).toBe('met');
  });
  it('Art. 12(b): limited for exactly 5 % of 1 000 000 -> not met', () => {
    expect(crit(quiet({ usersInUnion: 1_000_000, usersLimited: 50_000 }), nis2Profile(['search_engine']), 'Art. 12(b)')).toBe('not_met');
  });
  it('Art. 13(d): data compromised for 50 001 of 1 000 000 users -> met', () => {
    expect(crit(quiet({ usersInUnion: 1_000_000, dataCompromised: true, usersDataImpacted: 50_001 }), nis2Profile(['social_network']), 'Art. 13(d)')).toBe('met');
  });
});

describe('Art. 14 trust service providers', () => {
  const p = nis2Profile(['trust']);
  it('Art. 14(a): down 21 minutes -> met; 20 -> not met', () => {
    expect(crit(quiet({ completeOutageMinutes: 21 }), p, 'Art. 14(a)')).toBe('met');
    expect(crit(quiet({ completeOutageMinutes: 20 }), p, 'Art. 14(a)')).toBe('not_met');
  });
  it('Art. 14(b) / READING R-20: 61 minutes unavailable in one calendar week -> met', () => {
    expect(crit(quiet({ weeklyUnavailableMinutes: 61 }), p, 'Art. 14(b)')).toBe('met');
  });
  it('Art. 14(c): limited for 1 % or 200 000 users, whichever smaller -> 200 001 -> met', () => {
    expect(crit(quiet({ usersLimited: 200_001 }), p, 'Art. 14(c)')).toBe('met');
    expect(crit(quiet({ usersInUnion: 1_000_000, usersLimited: 10_000 }), p, 'Art. 14(c)')).toBe('not_met');
  });
  it('Art. 14(e): data compromised for 0.1 % or 100 users, whichever smaller -> 101 -> met; 100 -> not met', () => {
    expect(crit(quiet({ dataCompromised: true, usersDataImpacted: 101 }), p, 'Art. 14(e)')).toBe('met');
    expect(crit(quiet({ dataCompromised: true, usersDataImpacted: 100 }), p, 'Art. 14(e)')).toBe('not_met');
  });
});

describe('READING R-19: several provider types check the union of their criteria', () => {
  it('cloud + trust: a 25-minute outage meets Art. 14(a) but not Art. 7(a)', () => {
    const p = nis2Profile(['cloud', 'trust']);
    const c = quiet({ completeOutageMinutes: 25 });
    expect(crit(c, p, 'Art. 7(a)')).toBe('not_met');
    expect(crit(c, p, 'Art. 14(a)')).toBe('met');
    expect(classifyNis2(c, p, NOW).verdict).toBe('major');
  });
});

describe('Art. 4 recurring incidents', () => {
  const p = nis2Profile(['cloud']);
  const m = (key: string, occurredAt: string, loss: number | undefined, n: Nis2Inputs = {}) =>
    ({ key, classification: quiet({ directLossEUR: loss, ...n }, { occurredAt, rootCause: 'PRB-1' }) });

  it('Art. 4: two incidents within 6 months, losses together EUR 600 000 -> meets Art. 4', () => {
    const r = assessNis2Group('PRB-1', [m('A', '2026-08-01T10:00:00Z', 300_000), m('B', '2026-12-01T10:00:00Z', 300_000)], p, NOW);
    expect(r.status).toBe('meets_8_2');
    expect(r.reason).toContain('Art. 4');
  });
  it('Art. 4(c): together exactly EUR 500 000 -> not met (exceeds is strict)', () => {
    const r = assessNis2Group('PRB-1', [m('A', '2026-08-01T10:00:00Z', 250_000), m('B', '2026-12-01T10:00:00Z', 250_000)], p, NOW);
    expect(r.status).toBe('not_major');
  });
  it('Art. 4(a): only one incident -> not recurring', () => {
    expect(assessNis2Group('PRB-1', [m('A', '2026-12-01T10:00:00Z', 900_000)], p, NOW).status).toBe('not_recurring');
  });
  it('Art. 4(a) / READING R-02: incidents 7 months apart -> not recurring', () => {
    const r = assessNis2Group('PRB-1', [m('A', '2026-04-01T10:00:00Z', 300_000), m('B', '2026-12-01T10:00:00Z', 300_000)], p, NOW);
    expect(r.status).toBe('not_recurring');
    expect(r.dropped.map((d) => d.key)).toEqual(['A']);
  });
  it('Art. 4: an incident significant on its own is excluded', () => {
    const r = assessNis2Group('PRB-1', [m('A', '2026-11-01T10:00:00Z', 300_000, { death: true }), m('B', '2026-12-01T10:00:00Z', 300_000)], p, NOW);
    expect(r.excluded.map((e) => e.key)).toEqual(['A']);
    expect(r.status).toBe('not_recurring');
  });
  it('Art. 4 / READING R-06: a member without a loss figure -> not enough data', () => {
    const r = assessNis2Group('PRB-1', [m('A', '2026-11-01T10:00:00Z', 100_000), m('B', '2026-12-01T10:00:00Z', undefined)], p, NOW);
    expect(r.status).toBe('insufficient');
  });
});

describe('Directive 2022/2555 Art. 23(4) deadlines', () => {
  const p = nis2Profile(['cloud']);
  const T0 = berlin('2026-12-11 10:00'); // Friday
  const early = berlin('2026-12-01 00:00');

  it('No deadline starts until a person confirms the incident as significant', () => {
    const c = computeNis2Clocks({ awareAt: T0 }, p, early);
    expect(c.initial.status).toBe('not_started');
    expect(c.intermediate.status).toBe('not_started');
  });
  it('Art. 23(4)(a) / READING R-17: early warning 24 h after confirmation, no weekend move', () => {
    const c = computeNis2Clocks({ classifiedAt: T0 }, p, early);
    expect(inBerlin(c.initial.due)).toBe('2026-12-12 10:00 Sat');
    expect(c.initial.basis).toBe('Art. 23(4)(a)');
    expect(c.initial.shifted).toBe(false);
  });
  it('Art. 23(4)(b): incident notification 72 h after confirmation', () => {
    const c = computeNis2Clocks({ classifiedAt: T0 }, p, early);
    expect(inBerlin(c.intermediate.due)).toBe('2026-12-14 10:00 Mon');
    expect(c.intermediate.basis).toBe('Art. 23(4)(b)');
  });
  it('Art. 23(4), second subparagraph / READING R-19: trust service provider -> notification within 24 h', () => {
    const c = computeNis2Clocks({ classifiedAt: T0 }, nis2Profile(['cloud', 'trust']), early);
    expect(inBerlin(c.intermediate.due)).toBe('2026-12-12 10:00 Sat');
  });
  it('Art. 23(4)(d) / READING R-08: final report one month after the notification was sent', () => {
    const c = computeNis2Clocks({ classifiedAt: T0, intermediateSubmittedAt: [berlin('2026-12-13 09:00')] }, p, early);
    expect(inBerlin(c.final.due)).toBe('2027-01-13 09:00 Wed');
    expect(c.final.basis).toBe('Art. 23(4)(d)');
  });
  it('Art. 23(4)(d): final report does not start before the notification is sent', () => {
    expect(computeNis2Clocks({ classifiedAt: T0 }, p, early).final.status).toBe('not_started');
  });
  it('clocksFor ignores holidays under NIS2', () => {
    const c = clocksFor({ classifiedAt: T0 }, p, ['2026-12-14'], early);
    expect(inBerlin(c.intermediate.due)).toBe('2026-12-14 10:00 Mon');
  });
});
