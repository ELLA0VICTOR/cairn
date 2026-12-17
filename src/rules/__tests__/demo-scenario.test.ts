// SPEC 12: the demo scenario must always produce the story the video and judge guide tell.
import { describe, expect, it } from 'vitest';
import { DEMO_GROUP_A_AWARE_AT, DEMO_INCIDENTS, DEMO_ROOT_A, DEMO_ROOT_B } from '../../demo/scenario';
import { computeClocks } from '../clocks';
import { classifyIncident } from '../incident';
import { assessRecurringGroup, findRecurringGroups, type Member } from '../recurring';
import { inBerlin, profile } from './helpers';

const NOW = '2026-12-16T09:00:00Z';
const members = (group: string): Member[] =>
  DEMO_INCIDENTS.filter((d) => d.group === group).map((d) => ({ key: d.id, classification: d.classification }));

describe('SPEC 12 demo scenario', () => {
  it('SPEC 12: 7 demo incidents (plus 2 Problems = the "about 9 work items" of the judge guide)', () => {
    expect(DEMO_INCIDENTS).toHaveLength(7);
  });

  it('Group A, Art. 8(1): each TLS incident alone meets no threshold and is not major; nothing is unknown', () => {
    for (const m of members('A')) {
      const v = classifyIncident(m.classification, NOW);
      expect(v.verdict, m.key).toBe('not_major');
      expect(v.criticalServices, m.key).toBe('met'); // Art 6(a)
      expect(v.thresholds.every((t) => t.result === 'not_met'), m.key).toBe(true);
    }
  });

  it('Group A, Art. 8(2): together the three TLS incidents are one major incident (30 h, EUR 121 000)', () => {
    const r = assessRecurringGroup(DEMO_ROOT_A, members('A'), profile(), NOW);
    expect(r.status).toBe('meets_8_2');
    expect(r.window.members).toEqual(['A1', 'A2', 'A3']);
    expect(r.collective?.otherMet).toEqual(['9(3)', '9(6)']);
    const t93 = r.collective!.thresholds.find((t) => t.id === '9(3)')!;
    expect(t93.conditions.find((c) => c.id === '9(3)(a)')!.detail).toContain('30 h 00 m');
    expect(t93.conditions.find((c) => c.id === '9(3)(b)')!.detail).toContain('4 h 35 m');
    const t96 = r.collective!.thresholds.find((t) => t.id === '9(6)')!;
    expect(t96.conditions[0].detail).toContain('121 000');
  });

  it('Group B, Art. 8(2)(c): together only duration crosses, so the group is not major ("not yet")', () => {
    const r = assessRecurringGroup(DEMO_ROOT_B, members('B'), profile(), NOW);
    expect(r.status).toBe('not_major');
    expect(r.collective?.otherMet).toEqual(['9(3)']);
  });

  it('Incident C, Art. 8(1)(a): critical services + 9(5)(b) -> major on its own', () => {
    const v = classifyIncident(members('C')[0].classification, NOW);
    expect(v.verdict).toBe('major');
    expect(v.otherMet).toEqual([]);
  });

  it('Incident D, Art. 8(2)(a): if linked to Group A it falls outside the 6-month window and is reported as dropped', () => {
    const d = { ...members('D')[0], classification: { ...members('D')[0].classification, rootCause: DEMO_ROOT_A } };
    const r = assessRecurringGroup(DEMO_ROOT_A, [...members('A'), d], profile(), NOW);
    expect(r.dropped.map((x) => x.key)).toEqual(['D']);
    expect(r.window.members).toEqual(['A1', 'A2', 'A3']);
    expect(r.status).toBe('meets_8_2');
  });

  it('SPEC 12: over all demo incidents, exactly Groups A and B are found (C and D have no root cause)', () => {
    const all = DEMO_INCIDENTS.map((d) => ({ key: d.id, classification: d.classification }));
    const groups = findRecurringGroups(all, profile(), NOW);
    expect(groups.map((g) => [g.rootCause, g.status])).toEqual([[DEMO_ROOT_A, 'meets_8_2'], [DEMO_ROOT_B, 'not_major']]);
  });

  // Judges test after 22 Dec 2026. The demo must tell the same story whatever today's date is.
  describe('judging dates: the same verdicts, groups and Art. 5(2) clock on any later date', () => {
    const summary = (now: string) => {
      const all = DEMO_INCIDENTS.map((d) => ({ key: d.id, classification: d.classification }));
      return {
        verdicts: Object.fromEntries(all.map((m) => {
          const v = classifyIncident(m.classification, now);
          return [m.key, { verdict: v.verdict, otherMet: v.otherMet, estimate: v.estimate }];
        })),
        groups: findRecurringGroups(all, profile(), now).map((g) => ({
          rootCause: g.rootCause, status: g.status, window: g.window.members, dropped: g.dropped.map((d) => d.key),
          otherMet: g.collective?.otherMet,
        })),
      };
    };
    const baseline = summary(NOW);
    // Fri 15 Jan 2027 (the user's check date), Wed 31 Mar 2027 (after the switch to summer time), Tue 29 Jun 2027.
    for (const later of ['2027-01-15T10:00:00Z', '2027-03-31T10:00:00Z', '2027-06-29T10:00:00Z']) {
      it(`now = ${later}: same verdicts and groups as on 16 Dec 2026`, () => {
        expect(summary(later)).toEqual(baseline);
      });
      it(`now = ${later}: a judge confirming Group A right away gets Art. 5(2), due 4 hours after confirming`, () => {
        const c = computeClocks({ awareAt: DEMO_GROUP_A_AWARE_AT, classifiedAt: later }, profile(), [], later);
        expect(c.initial.basis).toBe('Art. 5(2)');
        expect(new Date(c.initial.due!).getTime() - new Date(later).getTime()).toBe(4 * 3_600_000);
        expect(c.initial.status).toBe('pending');
      });
    }
  });

  it('SPEC 13 step 6, Art. 5(2): confirming Group A on Wed 16 Dec 10:00 UTC -> initial notification due 4 hours later', () => {
    const c = computeClocks({ awareAt: DEMO_GROUP_A_AWARE_AT, classifiedAt: '2026-12-16T10:00:00Z' }, profile(), [], NOW);
    expect(c.initial.basis).toBe('Art. 5(2)');
    expect(inBerlin(c.initial.due)).toBe('2026-12-16 15:00 Wed');
  });
});

describe('SPEC 7.5 NIS2 demo: the same incidents for a cloud provider with EUR 2 000 000 turnover', () => {
  // Imported here so the DORA tests above stay as they were.
  const nis2Profile = async () => {
    const { DEMO_NIS2_PROFILE } = await import('../../demo/scenario');
    return profile(DEMO_NIS2_PROFILE);
  };
  it('2024/2690 Art. 3: each TLS incident alone is not significant, and nothing is unknown', async () => {
    const { classifyNis2 } = await import('../nis2Engine');
    const p = await nis2Profile();
    for (const m of members('A')) {
      const v = classifyNis2(m.classification, p, NOW);
      expect(v.verdict, m.key).toBe('not_major');
      expect(v.thresholds.every((t) => t.result === 'not_met'), m.key).toBe(true);
    }
  });
  it('2024/2690 Art. 4: together the three TLS incidents exceed EUR 100 000 (5 % of turnover), one significant incident', async () => {
    const { assessNis2Group } = await import('../nis2Engine');
    const r = assessNis2Group(DEMO_ROOT_A, members('A'), await nis2Profile(), NOW);
    expect(r.status).toBe('meets_8_2');
    expect(r.collective?.thresholds[0].conditions.map((c) => c.detail).join(' ')).toContain('121 000');
  });
  it('2024/2690 Art. 4(c): Group B together EUR 17 000, not met', async () => {
    const { assessNis2Group } = await import('../nis2Engine');
    expect(assessNis2Group(DEMO_ROOT_B, members('B'), await nis2Profile(), NOW).status).toBe('not_major');
  });
  it('2024/2690 Art. 3(1)(e): incident C is significant on its own', async () => {
    const { classifyNis2 } = await import('../nis2Engine');
    const c = DEMO_INCIDENTS.find((d) => d.id === 'C')!;
    expect(classifyNis2(c.classification, await nis2Profile(), NOW).verdict).toBe('major');
  });
});
