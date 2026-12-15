// SPEC 7.6: Art 8(2) of Regulation (EU) 2024/1772 (recurring incidents).
import { describe, expect, it } from 'vitest';
import { assessRecurringGroup, findRecurringGroups, NOT_APPLICABLE_TEXT, type Member } from '../recurring';
import type { Classification } from '../types';
import { berlin, NOW, profile, quietIncident } from './helpers';

const RC = 'ITS-12';

/** A member that is not major alone: 13 h duration and EUR 60 000 costs, both under threshold. */
const member = (key: string, occurredLocal: string, extra: Partial<Classification> = {}): Member => {
  const occurredAt = berlin(occurredLocal);
  const resolvedAt = new Date(Date.parse(occurredAt) + 13 * 3_600_000).toISOString();
  return {
    key,
    classification: quietIncident({
      rootCause: RC, occurredAt, detectedAt: occurredAt, resolvedAt,
      downtimeStart: occurredAt, downtimeEnd: new Date(Date.parse(occurredAt) + 30 * 60_000).toISOString(),
      economic: { c: 60_000 },
      ...extra,
    }),
  };
};

describe('Art. 8(2) recurring incidents', () => {
  it('Art. 8(2)(a): two incidents 6 months and 1 day apart -> not recurring', () => {
    const r = assessRecurringGroup(RC, [member('IS-1', '2026-01-10 10:00'), member('IS-2', '2026-07-11 10:00')], profile(), NOW);
    expect(r.status).toBe('not_recurring');
    expect(r.dropped.map((d) => d.key)).toEqual(['IS-1']);
    expect(r.collective).toBeUndefined();
  });

  it('Art. 8(2)(a) / READING R-02: exactly 6 calendar months apart is still "within 6 months"', () => {
    const r = assessRecurringGroup(RC, [member('IS-1', '2026-01-10 10:00'), member('IS-2', '2026-07-10 10:00')], profile(), NOW);
    expect(r.window.members).toEqual(['IS-1', 'IS-2']);
    expect(r.status).toBe('meets_8_2');
  });

  it('READING R-02: the window is end-of-month clamped (31 Aug + 6 months = 28 Feb)', () => {
    const inside = assessRecurringGroup(RC, [member('IS-1', '2026-08-31 10:00'), member('IS-2', '2027-02-28 10:00')], profile(), NOW);
    expect(inside.window.members).toEqual(['IS-1', 'IS-2']);
    const outside = assessRecurringGroup(RC, [member('IS-1', '2026-08-31 10:00'), member('IS-2', '2027-03-01 10:00')], profile(), NOW);
    expect(outside.status).toBe('not_recurring');
  });

  it('Art. 8(2): same root cause, within the window, collectively 9(3)(a) and 9(6) + critical -> one major incident', () => {
    const r = assessRecurringGroup(RC, [member('IS-1', '2026-09-01 10:00'), member('IS-2', '2026-11-20 10:00')], profile(), NOW);
    expect(r.memberVerdicts['IS-1'].verdict).toBe('not_major');
    expect(r.memberVerdicts['IS-2'].verdict).toBe('not_major');
    expect(r.status).toBe('meets_8_2');
    expect(r.collective?.verdict).toBe('major');
    expect(r.collective?.otherMet).toEqual(['9(3)', '9(6)']); // 26 h > 24 h; EUR 120 000 > 100 000
    expect(r.readings).toEqual(expect.arrayContaining(['R-02', 'R-03', 'R-04', 'R-05']));
  });

  it('Art. 8(2)(b): different root causes -> no group', () => {
    const a = member('IS-1', '2026-09-01 10:00');
    const b = member('IS-2', '2026-11-20 10:00', { rootCause: 'ITS-99' });
    expect(findRecurringGroups([a, b], profile(), NOW)).toEqual([]);
    const forced = assessRecurringGroup(RC, [a, b], profile(), NOW);
    expect(forced.excluded.map((e) => e.key)).toEqual(['IS-2']);
    expect(forced.status).toBe('not_recurring');
  });

  it('Art. 8(2): a member already major on its own is excluded from the group', () => {
    const major = member('IS-3', '2026-10-01 10:00', { dataLoss: { adverseCIAImpact: false, maliciousAccess: true } });
    const r = assessRecurringGroup(RC, [member('IS-1', '2026-09-01 10:00'), major, member('IS-2', '2026-11-20 10:00')], profile(), NOW);
    expect(r.excluded).toEqual([{ key: 'IS-3', reason: expect.stringContaining('Major on its own') }]);
    expect(r.window.members).toEqual(['IS-1', 'IS-2']);
    expect(r.status).toBe('meets_8_2');
  });

  it('Art. 8(2), last subparagraph: microenterprise -> not applied', () => {
    const r = assessRecurringGroup(RC, [member('IS-1', '2026-09-01 10:00'), member('IS-2', '2026-11-20 10:00')],
      profile({ isMicroenterprise: true }), NOW);
    expect(r.status).toBe('not_applicable');
    expect(r.reason).toBe(NOT_APPLICABLE_TEXT);
  });

  it('Art. 8(2), last subparagraph: Art. 16(1) entity -> not applied', () => {
    const r = assessRecurringGroup(RC, [member('IS-1', '2026-09-01 10:00'), member('IS-2', '2026-11-20 10:00')],
      profile({ isArt16_1Entity: true }), NOW);
    expect(r.status).toBe('not_applicable');
  });

  it('Art. 8(2)(a) / READING R-02: three members where the oldest falls out -> evaluated on the newest two, oldest reported as dropped', () => {
    const r = assessRecurringGroup(RC, [
      member('IS-1', '2026-03-01 10:00'), member('IS-2', '2026-09-01 10:00'), member('IS-3', '2026-11-20 10:00'),
    ], profile(), NOW);
    expect(r.dropped.map((d) => d.key)).toEqual(['IS-1']);
    expect(r.window.members).toEqual(['IS-2', 'IS-3']);
    expect(r.status).toBe('meets_8_2');
  });

  it('Art. 8(2)(c): together only one threshold -> not major', () => {
    const r = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00', { economic: { c: 10_000 } }),
      member('IS-2', '2026-11-20 10:00', { economic: { c: 10_000 } }),
    ], profile(), NOW);
    expect(r.collective?.otherMet).toEqual(['9(3)']);
    expect(r.status).toBe('not_major');
  });

  it('READING R-04: client counts are summed and compared with the largest denominator', () => {
    const r = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00', { clientsAffected: 600, clientsTotalForService: 8_000, economic: { c: 1 } }),
      member('IS-2', '2026-11-20 10:00', { clientsAffected: 500, clientsTotalForService: 10_000, economic: { c: 1 } }),
    ], profile(), NOW);
    // 1 100 of 10 000 = 11 % > 10 %
    const c = r.collective!.thresholds.find((t) => t.id === '9(1)')!.conditions.find((x) => x.id === '9(1)(a)')!;
    expect(c.result).toBe('met');
    expect(c.detail).toContain('1 100 of 10 000');
  });

  it('READING R-04: a person can override the summed client count with a de-duplicated figure', () => {
    const members = [
      member('IS-1', '2026-09-01 10:00', { clientsAffected: 600, clientsTotalForService: 10_000, economic: { c: 1 } }),
      member('IS-2', '2026-11-20 10:00', { clientsAffected: 500, clientsTotalForService: 10_000, economic: { c: 1 } }),
    ];
    const r = assessRecurringGroup(RC, members, profile(), NOW, { clientsAffected: 900 });
    const c = r.collective!.thresholds.find((t) => t.id === '9(1)')!.conditions.find((x) => x.id === '9(1)(a)')!;
    expect(c.result).toBe('not_met'); // 9 %
  });

  it('READING R-04: Member States are the union across members', () => {
    const r = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00', { memberStatesImpacted: ['DE'] }),
      member('IS-2', '2026-11-20 10:00', { memberStatesImpacted: ['AT'] }),
    ], profile(), NOW);
    expect(r.collective!.thresholds.find((t) => t.id === '9(4)')!.result).toBe('met');
  });

  it('READING R-11: a partial sum already over the threshold proves "met"; under it, the result is unknown', () => {
    const over = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00', { economic: { c: 101_000 }, critical: { a: true, b: false, c: false } }),
      member('IS-2', '2026-11-20 10:00', { economic: undefined }),
    ], profile(), NOW);
    expect(over.excluded).toEqual([]);
    expect(over.collective!.thresholds.find((t) => t.id === '9(6)')!.result).toBe('met');
    const under = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00', { economic: { c: 10_000 } }),
      member('IS-2', '2026-11-20 10:00', { economic: undefined }),
    ], profile(), NOW);
    expect(under.collective!.thresholds.find((t) => t.id === '9(6)')!.result).toBe('unknown');
    expect(under.collective!.missing).toContain('IS-2: economic');
  });

  it('READING R-06: a member whose own classification is incomplete stays in the group and is flagged', () => {
    const r = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00'),
      // Alone: 9(6) met, 9(4) unknown -> insufficient on its own.
      member('IS-2', '2026-11-20 10:00', { memberStatesImpacted: undefined, economic: { c: 150_000 } }),
    ], profile(), NOW);
    expect(r.memberVerdicts['IS-2'].verdict).toBe('insufficient');
    expect(r.incompleteMembers).toEqual(['IS-2']);
    expect(r.window.members).toEqual(['IS-1', 'IS-2']);
    expect(r.readings).toContain('R-06');
  });

  it('READING R-05: the window uses detection time when the occurrence time is missing', () => {
    const r = assessRecurringGroup(RC, [
      member('IS-1', '2026-09-01 10:00', { occurredAt: undefined }),
      member('IS-2', '2026-11-20 10:00'),
    ], profile(), NOW);
    expect(r.window.members).toEqual(['IS-1', 'IS-2']);
  });
});
