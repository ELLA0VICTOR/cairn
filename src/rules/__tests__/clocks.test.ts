// SPEC 7.6: reporting clocks under Commission Delegated Regulation (EU) 2025/301, Art 5.
// Dates: Mon 7 Dec 2026, Tue 8, Wed 9, Fri 11, Sat 12, Mon 14. Times are Europe/Berlin.
import { describe, expect, it } from 'vitest';
import { computeClocks, LATE_NOTICE_TEXT } from '../clocks';
import { berlin, inBerlin, profile } from './helpers';

const NOW = berlin('2026-12-01 00:00'); // before every deadline below
const noHolidays: string[] = [];

describe('Art. 5(1)(a) and 5(2) initial notification', () => {
  it('Art. 5(1)(a): aware Mon 09:00, classified Mon 10:00 -> due Mon 14:00', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-07 09:00'), classifiedAt: berlin('2026-12-07 10:00') }, profile(), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-07 14:00 Mon');
    expect(c.initial.basis).toBe('Art. 5(1)(a)');
  });

  it('Art. 5(1)(a): aware Mon 09:00, classified Tue 08:00 -> due Tue 09:00 (the 24 h cap wins)', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-07 09:00'), classifiedAt: berlin('2026-12-08 08:00') }, profile(), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-08 09:00 Tue');
    expect(c.initial.basis).toBe('Art. 5(1)(a)');
  });

  it('Art. 5(1)(a) / READING R-12: classified exactly 24 h after awareness is still "within 24 hours"', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-07 09:00'), classifiedAt: berlin('2026-12-08 09:00') }, profile(), noHolidays, NOW);
    expect(c.initial.basis).toBe('Art. 5(1)(a)');
    expect(inBerlin(c.initial.due)).toBe('2026-12-08 09:00 Tue');
  });

  it('Art. 5(2): aware Mon 09:00, classified Wed 10:00 -> due Wed 14:00', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-07 09:00'), classifiedAt: berlin('2026-12-09 10:00') }, profile(), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-09 14:00 Wed');
    expect(c.initial.basis).toBe('Art. 5(2)');
  });

  it('No clock starts until a person confirms the classification', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-07 09:00') }, profile(), noHolidays, NOW);
    expect(c.initial.status).toBe('not_started');
    expect(c.intermediate.status).toBe('not_started');
    expect(c.final.status).toBe('not_started');
  });
});

describe('Art. 5(4) weekend and bank holiday rule', () => {
  it('Art. 5(4): due Sat 03:00 for a payment institution -> Mon 12:00', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-11 23:00'), classifiedAt: berlin('2026-12-11 23:00') }, profile(), noHolidays, NOW);
    expect(inBerlin(c.initial.rawDue)).toBe('2026-12-12 03:00 Sat');
    expect(inBerlin(c.initial.due)).toBe('2026-12-14 12:00 Mon');
    expect(c.initial.shifted).toBe(true);
  });

  it('Art. 5(4): due on a listed bank holiday -> next working day 12:00', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-09 06:00'), classifiedAt: berlin('2026-12-09 06:00') },
      profile(), ['2026-12-09'], NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-10 12:00 Thu');
  });

  it('Art. 5(4): a holiday followed by a weekend moves to the next working day after both', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-25 06:00'), classifiedAt: berlin('2026-12-25 06:00') },
      profile(), ['2026-12-25', '2026-12-26'], NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-28 12:00 Mon');
  });

  it('Art. 5(4) / READING R-09: a deadline at 23:30 UTC on Friday is Saturday in Europe/Berlin and must shift', () => {
    const c = computeClocks({ awareAt: '2026-12-11T19:00:00Z', classifiedAt: '2026-12-11T19:30:00Z' }, profile(), noHolidays, NOW);
    expect(c.initial.rawDue && new Date(c.initial.rawDue).toISOString()).toBe('2026-12-11T23:30:00.000Z');
    expect(inBerlin(c.initial.due)).toBe('2026-12-14 12:00 Mon');
  });

  it('READING R-09: the same instant for an entity in Europe/Lisbon is still Friday and does not shift', () => {
    const c = computeClocks({ awareAt: '2026-12-11T19:00:00Z', classifiedAt: '2026-12-11T19:30:00Z' },
      profile({ timeZone: 'Europe/Lisbon', memberState: 'PT' }), noHolidays, NOW);
    expect(c.initial.shifted).toBe(false);
  });
});

describe('Art. 5(5) and 5(6) exceptions to the weekend rule', () => {
  it('Art. 5(5): due Sat 03:00 for a credit institution stays Sat 03:00 for the initial notification', () => {
    const c = computeClocks({ awareAt: berlin('2026-12-11 23:00'), classifiedAt: berlin('2026-12-11 23:00') },
      profile({ entityType: 'credit_institution' }), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-12 03:00 Sat');
    expect(c.initial.shifted).toBe(false);
    expect(c.initial.notes.join(' ')).toContain('Art. 5(5) or 5(6)');
  });

  it('Art. 5(5): credit institution intermediate report due Sat 03:00 stays; its final report still shifts', () => {
    const c = computeClocks({
      awareAt: berlin('2026-11-04 08:00'), classifiedAt: berlin('2026-11-04 09:00'),
      initialSubmittedAt: berlin('2026-12-09 03:00'), // + 72 h = Sat 12 Dec 03:00
      intermediateSubmittedAt: [berlin('2026-11-05 10:00')], // + 1 month = Sat 5 Dec
    }, profile({ entityType: 'credit_institution' }), noHolidays, NOW);
    expect(inBerlin(c.intermediate.due)).toBe('2026-12-12 03:00 Sat');
    expect(c.intermediate.shifted).toBe(false);
    expect(inBerlin(c.final.rawDue)).toBe('2026-12-05 10:00 Sat');
    expect(inBerlin(c.final.due)).toBe('2026-12-07 12:00 Mon');
  });

  it('Art. 5(5): central counterparties, trading venues and NIS2 essential or important entities get no shift either', () => {
    for (const p of [profile({ entityType: 'ccp' }), profile({ entityType: 'trading_venue' }), profile({ isNis2EssentialOrImportant: true })]) {
      const c = computeClocks({ awareAt: berlin('2026-12-11 23:00'), classifiedAt: berlin('2026-12-11 23:00') }, p, noHolidays, NOW);
      expect(inBerlin(c.initial.due)).toBe('2026-12-12 03:00 Sat');
    }
  });

  it('Art. 5(6): authority decision flag set -> no shift for initial and intermediate; final still shifts', () => {
    const c = computeClocks({
      awareAt: berlin('2026-12-11 23:00'), classifiedAt: berlin('2026-12-11 23:00'),
      initialSubmittedAt: berlin('2026-12-09 03:00'),
      intermediateSubmittedAt: [berlin('2026-11-05 10:00')],
    }, profile({ authorityDisappliedWeekendRule: true }), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-12 03:00 Sat');
    expect(inBerlin(c.intermediate.due)).toBe('2026-12-12 03:00 Sat');
    expect(inBerlin(c.final.due)).toBe('2026-12-07 12:00 Mon');
  });
});

describe('Art. 5(1)(b) and 5(1)(c) intermediate and final reports', () => {
  it('Art. 5(1)(b): intermediate report due 72 h after the initial notification was submitted', () => {
    const c = computeClocks({
      awareAt: berlin('2026-12-07 06:00'), classifiedAt: berlin('2026-12-07 07:00'), initialSubmittedAt: berlin('2026-12-07 10:00'),
    }, profile(), noHolidays, NOW);
    expect(inBerlin(c.intermediate.due)).toBe('2026-12-10 10:00 Thu');
    expect(c.intermediate.notes).toContain('Updated intermediate report due without undue delay, and in any case when regular activities have been recovered.');
  });

  it('Art. 5(1)(c): final report due one month after the latest updated intermediate report', () => {
    const c = computeClocks({
      awareAt: berlin('2026-12-07 06:00'), classifiedAt: berlin('2026-12-07 07:00'), initialSubmittedAt: berlin('2026-12-07 10:00'),
      intermediateSubmittedAt: [berlin('2026-12-15 11:00'), berlin('2026-12-10 09:00')],
    }, profile(), noHolidays, NOW);
    expect(inBerlin(c.final.due)).toBe('2027-01-15 11:00 Fri');
    expect(c.final.notes.join(' ')).toContain('latest updated intermediate report');
  });

  it('Art. 5(1)(c) / READING R-08: 31 Jan + 1 month = 28 Feb (before any weekend shift)', () => {
    const c = computeClocks({
      awareAt: berlin('2027-01-25 06:00'), classifiedAt: berlin('2027-01-25 07:00'), initialSubmittedAt: berlin('2027-01-25 10:00'),
      intermediateSubmittedAt: [berlin('2027-01-31 10:00')],
    }, profile(), noHolidays, NOW);
    expect(inBerlin(c.final.rawDue)).toBe('2027-02-28 10:00 Sun');
    expect(inBerlin(c.final.due)).toBe('2027-03-01 12:00 Mon'); // Sunday -> Art. 5(4)
  });

  it('Art. 5(1)(c) / READING R-08: 31 Jan 2028 + 1 month = 29 Feb 2028 (leap year)', () => {
    const c = computeClocks({
      awareAt: berlin('2028-01-25 06:00'), classifiedAt: berlin('2028-01-25 07:00'), initialSubmittedAt: berlin('2028-01-25 10:00'),
      intermediateSubmittedAt: [berlin('2028-01-31 10:00')],
    }, profile(), noHolidays, NOW);
    expect(inBerlin(c.final.due)).toBe('2028-02-29 10:00 Tue');
  });
});

describe('Art. 5(3) warning and clock status', () => {
  const input = { awareAt: berlin('2026-12-07 09:00'), classifiedAt: berlin('2026-12-07 10:00') }; // due Mon 14:00
  it('Art. 5(3) / READING R-13: from 1 hour before the deadline the clock is "due soon" with the inform-the-authority note', () => {
    const c = computeClocks(input, profile(), noHolidays, berlin('2026-12-07 13:00'));
    expect(c.initial.status).toBe('due_soon');
    expect(c.initial.notes.join(' ')).toContain(LATE_NOTICE_TEXT);
  });
  it('Art. 5(3): before the warning window it is pending; after the deadline it is overdue', () => {
    expect(computeClocks(input, profile(), noHolidays, berlin('2026-12-07 12:59')).initial.status).toBe('pending');
    expect(computeClocks(input, profile(), noHolidays, berlin('2026-12-07 14:01')).initial.status).toBe('overdue');
  });
  it('A clock marked as submitted stays submitted', () => {
    const c = computeClocks({ ...input, initialSubmittedAt: berlin('2026-12-07 15:00') }, profile(), noHolidays, berlin('2026-12-08 09:00'));
    expect(c.initial.status).toBe('submitted');
  });
});

// Phase 2 review check (a): which reports the weekend and holiday move covers.
// 2025/301 Art. 5(4): "Where the time limit for the submission of an initial notification, intermediate report,
// or a final report falls on a weekend day or a bank holiday ... the financial entity may submit the initial
// notification, intermediate or final reports by noon of the next working day."
// So the initial notification is covered too, except for the entities in Art. 5(5) and 5(6).
describe('Art. 5(4)-(6): classification on a Saturday', () => {
  const sat = { awareAt: berlin('2026-12-12 08:00'), classifiedAt: berlin('2026-12-12 10:00') };

  it('Art. 5(4): payment institution classified Sat 10:00 -> initial due Sat 14:00 moves to Mon 12:00', () => {
    const c = computeClocks(sat, profile(), noHolidays, NOW);
    expect(c.initial.basis).toBe('Art. 5(1)(a)');
    expect(inBerlin(c.initial.rawDue)).toBe('2026-12-12 14:00 Sat');
    expect(inBerlin(c.initial.due)).toBe('2026-12-14 12:00 Mon');
    expect(c.initial.shifted).toBe(true);
  });

  it('Art. 5(5): credit institution classified Sat 10:00 -> the 4-hour initial clock does not move (Sat 14:00)', () => {
    const c = computeClocks(sat, profile({ entityType: 'credit_institution' }), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-12 14:00 Sat');
    expect(c.initial.due).toBe(c.initial.rawDue);
    expect(c.initial.shifted).toBe(false);
  });

  it('Art. 5(6): authority decision flag -> the 4-hour initial clock does not move (Sat 14:00)', () => {
    const c = computeClocks(sat, profile({ authorityDisappliedWeekendRule: true }), noHolidays, NOW);
    expect(inBerlin(c.initial.due)).toBe('2026-12-12 14:00 Sat');
    expect(c.initial.shifted).toBe(false);
  });
});
