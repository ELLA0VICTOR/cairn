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
