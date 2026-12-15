// SPEC 12: what "Load demo scenario" writes, checked against the engine.
import { describe, expect, it } from 'vitest';
import { assessRecurringGroup, classifyIncident } from '../../rules';
import { DEFAULT_PROFILE } from '../../app/model';
import { DEMO_GROUP_A_AWARE_AT, DEMO_INCIDENTS, DEMO_LABEL } from '../scenario';
import { demoClassification, demoGroupAwareAt, demoIncidentFields, demoProblemFields } from '../plan';

const problems = { A: 'ITO-101', B: 'ITO-102' };
const loaded = DEMO_INCIDENTS.map((d, i) => ({ key: `ITO-${200 + i}`, d, value: demoClassification(d, problems) }));
const NOW = '2027-01-15T10:00:00Z'; // a judging date

describe('demo loader plan (SPEC 12)', () => {
  it('replaces the placeholder root causes with the real Problem keys; C and D have none', () => {
    const roots = Object.fromEntries(loaded.map((l) => [l.d.id, l.value.rootCause]));
    expect(roots).toEqual({ A1: 'ITO-101', A2: 'ITO-101', A3: 'ITO-101', B1: 'ITO-102', B2: 'ITO-102', C: undefined, D: undefined });
    expect(loaded.every((l) => l.value.version === 1 && !l.value.verdict && !l.value.classifiedAt)).toBe(true);
  });

  it('nothing is confirmed by the loader: a person still presses Confirm (no clock starts)', () => {
    expect(loaded.some((l) => l.value.verdict || l.value.initialSubmittedAt)).toBe(false);
  });

  it('as loaded, group A meets Art. 8(2), group B does not, C is major on its own', () => {
    const group = (rc: string) => assessRecurringGroup(rc, loaded.filter((l) => l.value.rootCause === rc)
      .map((l) => ({ key: l.key, classification: l.value })), DEFAULT_PROFILE, NOW);
    expect(group('ITO-101').status).toBe('meets_8_2');
    expect(group('ITO-102').status).toBe('not_major');
    expect(classifyIncident(loaded.find((l) => l.d.id === 'C')!.value, NOW).verdict).toBe('major');
  });

  it('every demo work item is labelled cairn-demo; a Task fallback Problem also gets cairn-problem', () => {
    expect(demoIncidentFields(DEMO_INCIDENTS[0], '10001', '10010').labels).toEqual([DEMO_LABEL]);
    expect(demoProblemFields('A', '10001', '10020', false).labels).toEqual([DEMO_LABEL]);
    expect(demoProblemFields('A', '10001', '10020', true).labels).toEqual([DEMO_LABEL, 'cairn-problem']);
  });

  it('the description says the dates live in Cairn because Jira cannot backdate', () => {
    expect(JSON.stringify(demoIncidentFields(DEMO_INCIDENTS[0], '1', '2').description)).toContain('occurred 12 Aug 2026');
  });

  it('READING R-07: group A awareness is the scenario\'s 1 Dec 2026 check, never later than the load time', () => {
    expect(demoGroupAwareAt(NOW)).toBe(DEMO_GROUP_A_AWARE_AT);
    expect(demoGroupAwareAt('2026-11-20T00:00:00Z')).toBe('2026-11-20T00:00:00Z');
  });
});
