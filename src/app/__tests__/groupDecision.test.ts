// Group confirm and group clocks (Phase 4): the same rules as a single incident, on KVS groups:{rootCause}.
import { describe, expect, it } from 'vitest';
import { assessRecurringGroup } from '../../rules';
import { DEMO_GROUP_A_AWARE_AT, DEMO_INCIDENTS, DEMO_ROOT_A, DEMO_ROOT_B } from '../../demo/scenario';
import { confirmGroup, groupKind, scoreGroupRecord, type GroupRecord } from '../groups';
import { markSubmitted, undoSubmitted, withdrawConfirmation } from '../incidentActions';
import { DEFAULT_PROFILE } from '../model';
import { decisionView } from '../panelView';

const members = (g: string) => DEMO_INCIDENTS.filter((d) => d.group === g).map((d) => ({ key: `DEMO-${d.id}`, classification: d.classification }));
const SCORED = '2026-12-01T05:00:00Z';
const resultA = assessRecurringGroup(DEMO_ROOT_A, members('A'), DEFAULT_PROFILE, SCORED);
const resultB = assessRecurringGroup(DEMO_ROOT_B, members('B'), DEFAULT_PROFILE, SCORED);
const recordA: GroupRecord = { ...scoreGroupRecord(undefined, resultA, ['A1', 'A2', 'A3'], 'ITO', SCORED, 'scheduled_check'), awareAt: DEMO_GROUP_A_AWARE_AT };
const recordB = scoreGroupRecord(undefined, resultB, ['B1', 'B2'], 'ITO', SCORED, 'scheduled_check');

describe('group confirm (Art. 8(2) group as one major incident)', () => {
  it('confirming group A as major records who and when; Art. 5(2): classified > 24 h after awareness, due 4 h later', () => {
    const now = '2026-12-16T09:00:00Z';
    const r = confirmGroup(recordA, 'meets_8_2', 'major', 'acc-1', now);
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toMatchObject({ verdict: 'major', cairnVerdict: 'major', classifiedBy: 'acc-1', classifiedAt: now, awareAt: DEMO_GROUP_A_AWARE_AT });
    const d = decisionView(r.value, 'major', DEFAULT_PROFILE, [], now, true);
    expect(d.clocks?.[0]).toMatchObject({ kind: 'initial', basis: 'Art. 5(2)', dueLabel: 'Wed 16 Dec 2026, 14:00', status: 'pending' });
  });

  it('override: group B confirmed major against Cairn\'s "not major", with a reason; awareness starts at that moment (R-07)', () => {
    const now = '2026-12-16T09:00:00Z';
    expect(confirmGroup(recordB, 'not_major', 'not_major', 'acc-1', now, { verdict: 'major' }).ok).toBe(false); // no reason
    const r = confirmGroup(recordB, 'not_major', 'not_major', 'acc-1', now, { verdict: 'major', reason: 'Supervisor asked' });
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toMatchObject({ verdict: 'major', cairnVerdict: 'not_major', overrideReason: 'Supervisor asked', awareAt: now, awareBy: 'person' });
    const d = decisionView(r.value, 'not_major', DEFAULT_PROFILE, [], now, true);
    expect(d.confirmation).toMatchObject({ against: true, reason: 'Supervisor asked' });
    expect(d.clocks?.[0]).toMatchObject({ basis: 'Art. 5(1)(a)', dueLabel: 'Wed 16 Dec 2026, 14:00' });
  });

  it('override the other way: group A confirmed "not major" with a reason; no clock runs', () => {
    const r = confirmGroup(recordA, 'meets_8_2', 'major', 'acc-1', '2026-12-16T09:00:00Z', { verdict: 'not_major', reason: 'Root causes differ after review' });
    if (!r.ok) throw new Error(r.error);
    expect(decisionView(r.value, 'major', DEFAULT_PROFILE, [], '2026-12-16T09:00:00Z', true).clocks).toBeUndefined();
  });

  it('nothing to confirm when the group is not recurring or Art. 8(2) does not apply; "not enough data" cannot be confirmed', () => {
    expect(confirmGroup(recordA, 'not_recurring', 'major', 'acc-1', SCORED).ok).toBe(false);
    expect(confirmGroup(recordA, 'not_applicable', 'major', 'acc-1', SCORED).ok).toBe(false);
    expect(confirmGroup(recordA, 'insufficient', 'insufficient', 'acc-1', SCORED).ok).toBe(false);
    expect(groupKind('meets_8_2')).toBe('major');
  });

  it('refuses when the group\'s verdict changed since the page loaded', () => {
    expect(confirmGroup(recordA, 'not_major', 'major', 'acc-1', SCORED).ok).toBe(false);
  });

  it('re-scoring keeps a person\'s decision; a changed group shows the mismatch', () => {
    const r = confirmGroup(recordA, 'meets_8_2', 'major', 'acc-1', '2026-12-16T09:00:00Z');
    if (!r.ok) throw new Error(r.error);
    const rescored = scoreGroupRecord(r.value, { ...resultA, status: 'not_major' }, ['A1', 'A2'], 'ITO', '2026-12-17T05:00:00Z', 'scheduled_check');
    expect(rescored).toMatchObject({ verdict: 'major', classifiedBy: 'acc-1', status: 'not_major', awareAt: DEMO_GROUP_A_AWARE_AT });
    expect(decisionView(rescored, 'not_major', DEFAULT_PROFILE, [], '2026-12-17T05:00:00Z', true).confirmation?.matchesCurrent).toBe(false);
  });
});

describe('group clocks: 2025/301 Art. 5(4), 5(5), 5(6) and Mark as sent', () => {
  // Group B overridden to major on Saturday 12 Dec 2026, 10:00 Berlin: initial due Sat 14:00.
  const sat = '2026-12-12T09:00:00Z';
  const confirmed = (() => {
    const r = confirmGroup(recordB, 'not_major', 'not_major', 'acc-1', sat, { verdict: 'major', reason: 'r' });
    if (!r.ok) throw new Error(r.error);
    return r.value;
  })();

  it('Art. 5(4): payment institution, Saturday deadline moves to Monday 12:00', () => {
    const d = decisionView(confirmed, 'not_major', DEFAULT_PROFILE, [], sat, true);
    expect(d.clocks?.[0]).toMatchObject({ dueLabel: 'Mon 14 Dec 2026, 12:00', rawDueLabel: 'Sat 12 Dec 2026, 14:00', shifted: true });
  });
  it('Art. 5(5): credit institution, the initial deadline does not move', () => {
    const d = decisionView(confirmed, 'not_major', { ...DEFAULT_PROFILE, entityType: 'credit_institution' }, [], sat, true);
    expect(d.clocks?.[0]).toMatchObject({ dueLabel: 'Sat 12 Dec 2026, 14:00', shifted: false });
  });
  it('Art. 5(6): authority decision, the initial deadline does not move', () => {
    const d = decisionView(confirmed, 'not_major', { ...DEFAULT_PROFILE, authorityDisappliedWeekendRule: true }, [], sat, true);
    expect(d.clocks?.[0].shifted).toBe(false);
  });
  it('bank holiday on the list: moves past it (Art. 5(4))', () => {
    const fri = '2026-12-11T09:00:00Z'; // Fri 10:00 Berlin, due Fri 14:00, Friday listed as a holiday
    const r = confirmGroup(recordB, 'not_major', 'not_major', 'acc-1', fri, { verdict: 'major', reason: 'r' });
    if (!r.ok) throw new Error(r.error);
    expect(decisionView(r.value, 'not_major', DEFAULT_PROFILE, ['2026-12-11'], fri, true).clocks?.[0].dueLabel).toBe('Mon 14 Dec 2026, 12:00');
  });
  it('Mark as sent with an earlier time: the intermediate clock runs from it; undo removes both times', () => {
    const now = '2026-12-12T12:00:00Z';
    const m = markSubmitted(confirmed, 'initial', now, '2026-12-12T10:00:00Z');
    if (!m.ok) throw new Error(m.error);
    expect(m.value).toMatchObject({ initialSubmittedAt: '2026-12-12T10:00:00Z', initialMarkedAt: now });
    const d = decisionView(m.value, 'not_major', DEFAULT_PROFILE, [], now, true);
    expect(d.clocks?.[1]).toMatchObject({ basis: 'Art. 5(1)(b)', rawDueLabel: undefined, dueLabel: 'Tue 15 Dec 2026, 11:00' });
    expect(markSubmitted(confirmed, 'initial', now, '2026-12-12T08:00:00Z').ok).toBe(false); // before classification
    expect(markSubmitted(confirmed, 'initial', now, '2026-12-12T12:30:00Z').ok).toBe(false); // future
    const u = undoSubmitted(m.value, 'initial');
    expect(u.ok && u.value.initialSubmittedAt === undefined && u.value.initialMarkedAt === undefined).toBe(true);
  });
  it('withdraw needs the sent marks undone first, then clears the confirmation', () => {
    const m = markSubmitted(confirmed, 'initial', '2026-12-12T12:00:00Z');
    if (!m.ok) throw new Error(m.error);
    expect(withdrawConfirmation(m.value).ok).toBe(false);
    const w = withdrawConfirmation(confirmed);
    expect(w.ok && w.value.verdict === undefined && w.value.rootCause === DEMO_ROOT_B).toBe(true);
  });
});


describe('where the group decision is shown', () => {
  const now = '2026-12-16T09:00:00Z';
  const confirmed = (() => {
    const r = confirmGroup(recordA, 'meets_8_2', 'major', 'acc-1', now);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  })();

  it('group card (canEdit): Confirm is offered before anyone confirmed, with Cairn\'s reading', () => {
    const d = decisionView(recordA, 'major', DEFAULT_PROFILE, [], now, true);
    expect(d).toMatchObject({ canConfirm: true, canOverride: true, overrideTo: 'not_major', cairnKind: 'major', canEdit: true });
    expect(d.clocks).toBeUndefined(); // no clock before a person confirms
  });

  it('incident panel (read only): no Confirm, no Mark as sent, but the confirmation and clock status show', () => {
    const d = decisionView(confirmed, 'major', DEFAULT_PROFILE, [], now, false);
    expect(d).toMatchObject({ canConfirm: false, canOverride: false, canEdit: false });
    expect(d.confirmation).toMatchObject({ verdict: 'major', by: 'acc-1' });
    expect(d.clocks?.every((c) => !c.canMark && !c.canUndo)).toBe(true);
    expect(d.clocks?.[0]).toMatchObject({ kind: 'initial', status: 'pending' });
  });

  it('a group that is no longer recurring: nothing to confirm, the earlier confirmation still shows', () => {
    const d = decisionView(confirmed, groupKind('not_recurring'), DEFAULT_PROFILE, [], now, true);
    expect(d).toMatchObject({ canConfirm: false, canOverride: false, cairnKind: undefined });
    expect(d.confirmation?.matchesCurrent).toBe(false);
  });
});
