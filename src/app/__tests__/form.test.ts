import { describe, expect, it } from 'vitest';
import { DEMO_INCIDENTS } from '../../demo/scenario';
import { emptyForm, fromFormValues, isoToLocal, localToIso, parseAmount, toFormValues } from '../form';
import type { StoredClassification } from '../model';

const BERLIN = 'Europe/Berlin';

describe('times are typed in the entity time zone', () => {
  it('winter: 09:00 Berlin is 08:00 UTC', () => {
    expect(localToIso({ date: '2026-12-07', time: '09:00' }, BERLIN).iso).toBe('2026-12-07T09:00:00.000+01:00');
  });
  it('summer: 09:00 Berlin is 07:00 UTC', () => {
    expect(localToIso({ date: '2026-07-07', time: '09:00' }, BERLIN).iso).toBe('2026-07-07T09:00:00.000+02:00');
  });
  it('a time skipped by the clock change is refused', () => {
    expect(localToIso({ date: '2026-03-29', time: '02:30' }, BERLIN).error).toMatch(/does not exist/);
  });
  it('date without time, and time without date, are refused', () => {
    expect(localToIso({ date: '2026-12-07', time: '' }, BERLIN).error).toMatch(/time/);
    expect(localToIso({ date: '', time: '09:00' }, BERLIN).error).toMatch(/date/);
  });
  it('empty stays empty', () => {
    expect(localToIso({ date: '', time: '' }, BERLIN)).toEqual({});
  });
  it('a UTC value is shown in Berlin time', () => {
    expect(isoToLocal('2026-12-07T23:30:00Z', BERLIN)).toEqual({ date: '2026-12-08', time: '00:30' });
  });
});

describe('numbers', () => {
  it.each([['12 500', 12500], ['12,500', 12500], ['39500.50', 39500.5], ['0', 0]])('"%s" -> %d', (text, value) => {
    expect(parseAmount(text).value).toBe(value);
  });
  it.each(['-5', 'abc', '1e5', '10%'])('"%s" is refused', (text) => {
    expect(parseAmount(text).error).toBeDefined();
  });
});

describe('form <-> stored classification', () => {
  it('demo incident A1 survives the round trip unchanged', () => {
    const a1 = DEMO_INCIDENTS.find((d) => d.id === 'A1')!.classification;
    const stored: StoredClassification = { version: 1, ...a1 };
    const back = fromFormValues(toFormValues(stored, BERLIN), BERLIN, stored);
    expect(back.errors).toEqual({});
    // An empty estimates list is dropped; toEqual treats the missing key as equal to undefined.
    expect(back.classification).toEqual({ ...stored, estimated: stored.estimated?.length ? stored.estimated : undefined });
  });

  it('an unanswered yes/no question stays unknown, never "no" (R-11)', () => {
    const { classification } = fromFormValues(emptyForm(), BERLIN, undefined);
    expect(classification).toEqual({ version: 1 });
  });

  it('"no" is stored as false', () => {
    const f = emptyForm();
    f.answers.criticalA = 'no';
    expect(fromFormValues(f, BERLIN, undefined).classification?.critical).toEqual({ a: false });
  });

  it('no Member State picked = not answered yet', () => {
    expect(fromFormValues(emptyForm(), BERLIN, undefined).classification?.memberStatesImpacted).toBeUndefined();
    const f = emptyForm();
    f.memberStates = ['DE', 'FR', 'DE'];
    expect(fromFormValues(f, BERLIN, undefined).classification?.memberStatesImpacted).toEqual(['DE', 'FR']);
  });

  it('estimate tick boxes mark their inputs as estimates', () => {
    const f = emptyForm();
    f.estimates.economic = true;
    f.estimates.times = true;
    expect(fromFormValues(f, BERLIN, undefined).classification?.estimated).toEqual(
      ['occurredAt', 'detectedAt', 'resolvedAt', 'downtimeStart', 'downtimeEnd', 'economic']);
  });

  it('keeps the confirmation, submissions and root cause the form does not edit', () => {
    const prev: StoredClassification = {
      version: 1, occurredAt: '2026-12-07T08:00:00Z', rootCause: 'IS-9', verdict: 'major',
      classifiedAt: '2026-12-07T10:00:00Z', classifiedBy: 'acc-1', initialSubmittedAt: '2026-12-07T11:00:00Z',
    };
    const back = fromFormValues(toFormValues(prev, BERLIN), BERLIN, prev).classification!;
    expect(back).toMatchObject({ rootCause: 'IS-9', verdict: 'major', classifiedBy: 'acc-1', initialSubmittedAt: prev.initialSubmittedAt });
    expect(back.occurredAt).toBe('2026-12-07T08:00:00Z'); // unchanged time keeps its exact text
  });

  it('keeps an override (Cairn\'s verdict and the reason) and the "Mark as sent" click times', () => {
    const prev: StoredClassification = {
      version: 1, awareAt: '2026-12-07T08:00:00Z', verdict: 'major', cairnVerdict: 'not_major', overrideReason: 'r',
      classifiedAt: '2026-12-07T10:00:00Z', initialSubmittedAt: '2026-12-07T11:00:00Z', initialMarkedAt: '2026-12-07T12:00:00Z',
      intermediateSubmittedAt: ['2026-12-08T11:00:00Z'], intermediateMarkedAt: ['2026-12-08T11:00:05Z'],
      finalSubmittedAt: '2027-01-05T11:00:00Z', finalMarkedAt: '2027-01-05T11:20:00Z',
    };
    const back = fromFormValues(toFormValues(prev, BERLIN), BERLIN, prev).classification!;
    expect(back).toMatchObject({
      cairnVerdict: 'not_major', overrideReason: 'r', initialMarkedAt: prev.initialMarkedAt,
      intermediateMarkedAt: prev.intermediateMarkedAt, finalMarkedAt: prev.finalMarkedAt,
    });
  });

  it('"from Jira" survives only on fields the person did not change', () => {
    const prev: StoredClassification = {
      version: 1, occurredAt: '2026-12-07T08:00:00Z', awareAt: '2026-12-07T08:00:00Z', fromJira: ['occurredAt', 'awareAt'],
    };
    const f = toFormValues(prev, BERLIN);
    f.times.awareAt = { date: '2026-12-07', time: '10:15' };
    const back = fromFormValues(f, BERLIN, prev).classification!;
    expect(back.fromJira).toEqual(['occurredAt']);
  });

  it('refuses an end before its start', () => {
    const f = emptyForm();
    f.times.occurredAt = { date: '2026-12-07', time: '10:00' };
    f.times.resolvedAt = { date: '2026-12-07', time: '09:00' };
    f.times.downtimeStart = { date: '2026-12-07', time: '10:00' };
    f.times.downtimeEnd = { date: '2026-12-07', time: '09:59' };
    const r = fromFormValues(f, BERLIN, undefined);
    expect(r.classification).toBeUndefined();
    expect(Object.keys(r.errors).sort()).toEqual(['downtimeEnd', 'resolvedAt']);
  });

  it('reports bad numbers by field', () => {
    const f = emptyForm();
    f.numbers.clientsAffected = 'lots';
    f.economic.c = '-1';
    expect(Object.keys(fromFormValues(f, BERLIN, undefined).errors).sort()).toEqual(['clientsAffected', 'economic.c']);
  });
});
