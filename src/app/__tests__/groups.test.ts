import { describe, expect, it } from 'vitest';
import { assessRecurringGroup } from '../../rules';
import { DEMO_INCIDENTS, DEMO_ROOT_A, DEMO_ROOT_B } from '../../demo/scenario';
import {
  assessmentText, groupView, monthKey, monthlyAssessment, newlyMeets, scoreGroupRecord, ISSUE_KEY,
} from '../groups';
import { DEFAULT_PROFILE } from '../model';

const NOW = '2026-12-01T05:00:00Z';
const members = (group: string) => DEMO_INCIDENTS.filter((d) => d.group === group).map((d) => ({ key: `DEMO-${d.id}`, classification: d.classification }));
const groupA = () => assessRecurringGroup(DEMO_ROOT_A, members('A'), DEFAULT_PROFILE, NOW);
const groupB = () => assessRecurringGroup(DEMO_ROOT_B, members('B'), DEFAULT_PROFILE, NOW);

describe('group record (SPEC 6.3) and READING R-07', () => {
  it('the first check that finds the group meeting Art. 8(2) sets awareness', () => {
    const r = scoreGroupRecord(undefined, groupA(), ['DEMO-A3', 'DEMO-A1', 'DEMO-A2'], 'ITO', NOW, 'scheduled_check');
    expect(r).toMatchObject({ status: 'meets_8_2', awareAt: NOW, awareBy: 'scheduled_check', members: ['DEMO-A1', 'DEMO-A2', 'DEMO-A3'] });
    expect(newlyMeets(undefined, r)).toBe(true);
  });
  it('awareness never moves once set, even if the group later drops below the test', () => {
    const first = scoreGroupRecord(undefined, groupA(), ['DEMO-A1'], 'ITO', NOW, 'person');
    const later = scoreGroupRecord(first, { ...groupA(), status: 'not_major' }, ['DEMO-A1'], undefined, '2026-12-05T00:00:00Z', 'scheduled_check');
    expect(later).toMatchObject({ status: 'not_major', awareAt: NOW, awareBy: 'person', projectKey: 'ITO', lastScoredAt: '2026-12-05T00:00:00Z' });
    expect(newlyMeets(first, later)).toBe(false);
  });
  it('a group that does not meet Art. 8(2) has no awareness time', () => {
    const r = scoreGroupRecord(undefined, groupB(), ['DEMO-B1', 'DEMO-B2'], 'ITO', NOW, 'scheduled_check');
    expect(r.status).toBe('not_major');
    expect(r.awareAt).toBeUndefined();
  });
  it('only real issue keys are accepted as root causes (they go into JQL)', () => {
    expect(ISSUE_KEY.test('ITO-12')).toBe(true);
    for (const bad of ['ito-12', 'ITO-0', 'ITO-12" OR 1=1', 'DEMO-PROBLEM-A', '']) expect(ISSUE_KEY.test(bad)).toBe(false);
  });
});

describe('group view', () => {
  it('demo group A: meets Art. 8(2), three members in the window, R-04 shown', () => {
    const occurred = Object.fromEntries(DEMO_INCIDENTS.map((d) => [`DEMO-${d.id}`, d.classification.occurredAt]));
    const v = groupView(groupA(), members('A').map((m) => ({ key: m.key, summary: 'TLS' })), occurred, 'Europe/Berlin');
    expect(v.headline).toBe('Group meets DORA Art. 8(2)');
    expect(v.line).toBe('Part of a group that meets DORA Art. 8(2).');
    expect(v.members.map((m) => [m.key, m.occurredLabel, m.verdict, m.inWindow])).toEqual([
      ['DEMO-A1', '12 Aug 2026', 'Not major on its own', true],
      ['DEMO-A2', '3 Oct 2026', 'Not major on its own', true],
      ['DEMO-A3', '28 Nov 2026', 'Not major on its own', true],
    ]);
    expect(v.windowLabel).toBe('12 Aug 2026 to 28 Nov 2026');
    expect(v.readings.map((r) => r.id)).toEqual(expect.arrayContaining(['R-02', 'R-03', 'R-04', 'R-05']));
    expect(v.thresholds.find((t) => t.id === '9(6)')?.result).toBe('met');
  });
  it('a member more than 6 months before the latest is listed with the reason it dropped out', () => {
    const d = DEMO_INCIDENTS.find((x) => x.id === 'D')!;
    const withD = [...members('A'), { key: 'DEMO-D', classification: { ...d.classification, rootCause: DEMO_ROOT_A } }];
    const v = groupView(assessRecurringGroup(DEMO_ROOT_A, withD, DEFAULT_PROFILE, NOW), [], { 'DEMO-D': d.classification.occurredAt }, 'Europe/Berlin');
    expect(v.members.find((m) => m.key === 'DEMO-D')).toMatchObject({ inWindow: false });
    expect(v.members.find((m) => m.key === 'DEMO-D')?.note).toContain('outside the window');
  });
});

describe('monthly log (SPEC 4)', () => {
  it('"Assessed on 1 Dec 2026 by the scheduled check: 2 groups reviewed, 1 meets Art. 8(2)."', () => {
    const a = scoreGroupRecord(undefined, groupA(), [], 'ITO', NOW, 'scheduled_check');
    const b = scoreGroupRecord(undefined, groupB(), [], 'ITO', NOW, 'scheduled_check');
    const entry = monthlyAssessment([{ record: a, newly: true }, { record: b, newly: false }], NOW, 'Europe/Berlin', 'scheduled_check');
    expect(entry).toMatchObject({ month: '2026-12', groupsReviewed: 2, meeting: [DEMO_ROOT_A], newlyMeeting: [DEMO_ROOT_A], notMajor: [DEMO_ROOT_B] });
    expect(assessmentText(entry, 'Europe/Berlin')).toBe('Assessed on 1 Dec 2026 by the scheduled check: 2 groups reviewed, 1 meets Art. 8(2).');
  });
  it('the month is counted in the entity time zone', () => {
    expect(monthKey('2026-11-30T23:30:00Z', 'Europe/Berlin')).toBe('2026-12');
    expect(monthKey('2026-11-30T23:30:00Z', 'Europe/Lisbon')).toBe('2026-11');
  });
  it('no groups: "0 groups reviewed, 0 meet"', () => {
    const e = monthlyAssessment([], NOW, 'Europe/Berlin', 'scheduled_check');
    expect(assessmentText(e, 'Europe/Berlin')).toBe('Assessed on 1 Dec 2026 by the scheduled check: 0 groups reviewed, 0 meet Art. 8(2).');
  });
});

