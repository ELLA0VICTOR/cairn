import { describe, expect, it } from 'vitest';
import { classifyIncident } from '../../rules';
import { DEMO_INCIDENTS } from '../../demo/scenario';
import { confirmVerdict, markSubmitted, undoSubmitted, withdrawConfirmation } from '../incidentActions';
import type { StoredClassification } from '../model';

const NOW = '2026-12-16T09:00:00Z';
const incidentC: StoredClassification = { version: 1, ...DEMO_INCIDENTS.find((d) => d.id === 'C')!.classification };
const incidentA1: StoredClassification = { version: 1, ...DEMO_INCIDENTS.find((d) => d.id === 'A1')!.classification };

describe('Confirm classification: a person decides', () => {
  it('confirms a major verdict and records who and when', () => {
    const r = confirmVerdict(incidentC, classifyIncident(incidentC, NOW), 'major', 'acc-1', NOW);
    expect(r).toMatchObject({ ok: true, changed: true, value: { verdict: 'major', classifiedBy: 'acc-1', classifiedAt: NOW } });
  });
  it('refuses when the verdict changed since the page loaded', () => {
    const r = confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'major', 'acc-1', NOW);
    expect(r.ok).toBe(false);
  });
  it('refuses "not enough data"', () => {
    const empty: StoredClassification = { version: 1 };
    expect(confirmVerdict(empty, classifyIncident(empty, NOW), 'insufficient', 'acc-1', NOW).ok).toBe(false);
  });
  it('refuses major without an awareness time (Art. 5(1)(a) needs it)', () => {
    const { awareAt: _a, ...noAware } = incidentC;
    const s = noAware as StoredClassification;
    expect(confirmVerdict(s, classifyIncident(s, NOW), 'major', 'acc-1', NOW)).toMatchObject({ ok: false });
  });
  it('confirming the same verdict again changes nothing (the clock keeps its start)', () => {
    const first = confirmVerdict(incidentC, classifyIncident(incidentC, NOW), 'major', 'acc-1', NOW);
    if (!first.ok) throw new Error(first.error);
    const again = confirmVerdict(first.value, classifyIncident(first.value, NOW), 'major', 'acc-2', '2026-12-16T12:00:00Z');
    expect(again).toMatchObject({ ok: true, changed: false, value: { classifiedAt: NOW, classifiedBy: 'acc-1' } });
  });
  it('confirms "not major on its own"', () => {
    expect(confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'not_major', 'acc-1', NOW))
      .toMatchObject({ ok: true, value: { verdict: 'not_major' } });
  });
});

describe('Mark as submitted (Cairn records what a person says they sent)', () => {
  const confirmed: StoredClassification = { ...incidentC, verdict: 'major', classifiedAt: NOW, classifiedBy: 'acc-1' };

  it('runs initial -> intermediate -> updated intermediate -> final, in order', () => {
    let s = confirmed;
    const step = (r: ReturnType<typeof markSubmitted>) => { if (!r.ok) throw new Error(r.error); s = r.value; };
    expect(markSubmitted(s, 'intermediate', NOW).ok).toBe(false);
    step(markSubmitted(s, 'initial', '2026-12-16T10:00:00Z'));
    expect(markSubmitted(s, 'final', NOW).ok).toBe(false);
    step(markSubmitted(s, 'intermediate', '2026-12-18T10:00:00Z'));
    step(markSubmitted(s, 'intermediate', '2026-12-20T10:00:00Z'));
    step(markSubmitted(s, 'final', '2027-01-10T10:00:00Z'));
    expect(s).toMatchObject({
      initialSubmittedAt: '2026-12-16T10:00:00Z',
      intermediateSubmittedAt: ['2026-12-18T10:00:00Z', '2026-12-20T10:00:00Z'],
      finalSubmittedAt: '2027-01-10T10:00:00Z',
    });
    expect(markSubmitted(s, 'intermediate', '2027-01-11T10:00:00Z').ok).toBe(false);
  });

  it('only after a person confirmed the incident as major', () => {
    expect(markSubmitted(incidentC, 'initial', NOW).ok).toBe(false);
  });

  it('undo goes back one step at a time, newest first', () => {
    const s: StoredClassification = { ...confirmed, initialSubmittedAt: NOW, intermediateSubmittedAt: ['2026-12-18T10:00:00Z'] };
    expect(undoSubmitted(s, 'initial').ok).toBe(false);
    const r = undoSubmitted(s, 'intermediate');
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.value.intermediateSubmittedAt).toBeUndefined();
  });

  it('withdraw needs every "sent" mark undone first', () => {
    expect(withdrawConfirmation({ ...confirmed, initialSubmittedAt: NOW }).ok).toBe(false);
    const r = withdrawConfirmation(confirmed);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.verdict).toBeUndefined();
  });
});

describe('Override: a person confirms the other verdict, with a written reason', () => {
  it('confirms "major" when Cairn says "not major", and records Cairn\'s verdict and the reason', () => {
    const r = confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'not_major', 'acc-1', NOW,
      { verdict: 'major', reason: '  Same root cause as last week; the supervisor asked us to report.  ' });
    expect(r).toMatchObject({
      ok: true, changed: true,
      value: { verdict: 'major', cairnVerdict: 'not_major', classifiedBy: 'acc-1', classifiedAt: NOW,
        overrideReason: 'Same root cause as last week; the supervisor asked us to report.' },
    });
  });
  it('confirms "not major" when Cairn says "major"', () => {
    const r = confirmVerdict(incidentC, classifyIncident(incidentC, NOW), 'major', 'acc-1', NOW,
      { verdict: 'not_major', reason: 'Test environment only.' });
    expect(r).toMatchObject({ ok: true, value: { verdict: 'not_major', cairnVerdict: 'major', overrideReason: 'Test environment only.' } });
  });
  it('refuses an override without a reason, or with only spaces', () => {
    for (const reason of [undefined, '', '   ']) {
      const r = confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'not_major', 'acc-1', NOW, { verdict: 'major', reason });
      expect(r.ok).toBe(false);
    }
  });
  it('refuses a reason over 1000 characters', () => {
    const r = confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'not_major', 'acc-1', NOW, { verdict: 'major', reason: 'x'.repeat(1001) });
    expect(r.ok).toBe(false);
  });
  it('cannot override "not enough data"', () => {
    const empty: StoredClassification = { version: 1 };
    const r = confirmVerdict(empty, classifyIncident(empty, NOW), 'insufficient', 'acc-1', NOW, { verdict: 'major', reason: 'r' });
    expect(r.ok).toBe(false);
  });
  it('an override to major still needs the awareness time', () => {
    const { awareAt: _a, ...noAware } = incidentA1;
    const s = noAware as StoredClassification;
    expect(confirmVerdict(s, classifyIncident(s, NOW), 'not_major', 'acc-1', NOW, { verdict: 'major', reason: 'r' }).ok).toBe(false);
  });
  it('agreeing with Cairn stores no reason, even if one is sent', () => {
    const r = confirmVerdict(incidentC, classifyIncident(incidentC, NOW), 'major', 'acc-1', NOW, { verdict: 'major', reason: 'ignored' });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.overrideReason).toBeUndefined();
    expect(r.value.cairnVerdict).toBe('major');
  });
  it('switching back to Cairn\'s verdict drops the reason; same verdict keeps the clock start', () => {
    const over = confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'not_major', 'acc-1', NOW, { verdict: 'major', reason: 'r' });
    if (!over.ok) throw new Error(over.error);
    const back = confirmVerdict(over.value, classifyIncident(over.value, NOW), 'not_major', 'acc-2', '2026-12-16T10:00:00Z');
    expect(back).toMatchObject({ ok: true, changed: true, value: { verdict: 'not_major', classifiedAt: '2026-12-16T10:00:00Z' } });
    if (back.ok) expect(back.value.overrideReason).toBeUndefined();
  });
  it('withdraw clears the override too', () => {
    const over = confirmVerdict(incidentA1, classifyIncident(incidentA1, NOW), 'not_major', 'acc-1', NOW, { verdict: 'major', reason: 'r' });
    if (!over.ok) throw new Error(over.error);
    const r = withdrawConfirmation(over.value);
    if (!r.ok) throw new Error(r.error);
    expect(r.value).not.toHaveProperty('cairnVerdict');
    expect(r.value).not.toHaveProperty('overrideReason');
  });
});

describe('Mark as sent with an entered time', () => {
  const classifiedAt = '2026-12-16T09:00:30Z';
  const confirmed: StoredClassification = { ...incidentC, verdict: 'major', classifiedAt, classifiedBy: 'acc-1' };
  const CLICK = '2026-12-16T12:00:00Z';

  it('defaults to the click time', () => {
    expect(markSubmitted(confirmed, 'initial', CLICK)).toMatchObject({ ok: true, value: { initialSubmittedAt: CLICK, initialMarkedAt: CLICK } });
  });
  it('accepts an earlier time and keeps both the entered time and the click time', () => {
    expect(markSubmitted(confirmed, 'initial', CLICK, '2026-12-16T10:15:00Z'))
      .toMatchObject({ ok: true, value: { initialSubmittedAt: '2026-12-16T10:15:00Z', initialMarkedAt: CLICK } });
  });
  it('refuses a future time', () => {
    expect(markSubmitted(confirmed, 'initial', CLICK, '2026-12-16T12:01:00Z').ok).toBe(false);
  });
  it('refuses a time before the classification; the same minute is allowed', () => {
    expect(markSubmitted(confirmed, 'initial', CLICK, '2026-12-16T08:59:00Z').ok).toBe(false);
    expect(markSubmitted(confirmed, 'initial', CLICK, '2026-12-16T09:00:00Z').ok).toBe(true);
  });
  it('refuses a time before the previous report', () => {
    const s: StoredClassification = { ...confirmed, initialSubmittedAt: '2026-12-16T11:00:00Z' };
    expect(markSubmitted(s, 'intermediate', CLICK, '2026-12-16T10:30:00Z').ok).toBe(false);
    const withInter: StoredClassification = { ...s, intermediateSubmittedAt: ['2026-12-16T11:30:00Z'] };
    expect(markSubmitted(withInter, 'final', CLICK, '2026-12-16T11:00:00Z').ok).toBe(false);
    expect(markSubmitted(withInter, 'intermediate', CLICK, '2026-12-16T11:15:00Z').ok).toBe(false);
  });
  it('undo removes the click time with the entered time', () => {
    const r = markSubmitted(confirmed, 'initial', CLICK, '2026-12-16T10:15:00Z');
    if (!r.ok) throw new Error(r.error);
    const u = undoSubmitted(r.value, 'initial');
    if (!u.ok) throw new Error(u.error);
    expect(u.value).not.toHaveProperty('initialSubmittedAt');
    expect(u.value).not.toHaveProperty('initialMarkedAt');
  });
});
