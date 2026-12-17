// After the profile switches between DORA and NIS2, reports marked as sent under the earlier rules block a new
// confirmation (incidentActions). The card lists them with Undo, so the person can clear them without switching back.
import { describe, expect, it } from 'vitest';
import { confirmVerdict, undoSubmitted, type Decision } from '../incidentActions';
import { DEFAULT_PROFILE } from '../model';
import { decisionView } from '../panelView';
import type { Profile } from '../../rules/types';

const NOW = '2026-12-17T12:00:00Z';
const NIS2: Profile = { ...DEFAULT_PROFILE, regime: 'nis2', nis2ProviderTypes: ['cloud'], nis2AnnualTurnoverEUR: 2_000_000 };

/** Confirmed as major under DORA, initial and one intermediate report marked as sent. */
const doraSent: Decision = {
  awareAt: '2026-12-01T09:00:00Z', verdict: 'major', cairnVerdict: 'major', classifiedAt: '2026-12-16T10:00:00Z', classifiedBy: 'a',
  initialSubmittedAt: '2026-12-16T12:00:00Z', intermediateSubmittedAt: ['2026-12-17T08:00:00Z'],
};

describe('switch from DORA to NIS2 with reports marked as sent under DORA', () => {
  it('the card lists the DORA marks with their DORA titles; only the latest can be undone; no Confirm yet', () => {
    const d = decisionView(doraSent, 'major', NIS2, [], NOW, true);
    expect(d.confirmation?.otherRegime).toBe('dora');
    expect(d.clocks).toBeUndefined();
    expect(d.canConfirm).toBe(false);
    expect(d.canOverride).toBe(false);
    expect(d.earlierReports?.map((r) => [r.title, r.canUndo])).toEqual([['Initial notification', false], ['Intermediate report', true]]);
  });

  it('undo latest first, then Confirm under NIS2 is offered and succeeds', () => {
    const a = undoSubmitted(doraSent, 'intermediate');
    if (!a.ok) throw new Error(a.error);
    expect(decisionView(a.value, 'major', NIS2, [], NOW, true).earlierReports?.map((r) => [r.kind, r.canUndo])).toEqual([['initial', true]]);
    const b = undoSubmitted(a.value, 'initial');
    if (!b.ok) throw new Error(b.error);
    const d = decisionView(b.value, 'major', NIS2, [], NOW, true);
    expect(d.earlierReports).toBeUndefined();
    expect(d.canConfirm).toBe(true);
    const c = confirmVerdict(b.value, { verdict: 'major', regime: 'nis2' }, 'major', 'b', NOW);
    expect(c.ok && c.value.regime).toBe('nis2');
  });

  it('a read-only viewer sees the marks but no Undo', () => {
    const d = decisionView(doraSent, 'major', NIS2, [], NOW, false);
    expect(d.earlierReports?.every((r) => !r.canUndo)).toBe(true);
  });

  it('switching back to DORA: the marks are the running clocks again, no separate list', () => {
    const d = decisionView(doraSent, 'major', DEFAULT_PROFILE, [], NOW, true);
    expect(d.earlierReports).toBeUndefined();
    expect(d.clocks?.length).toBe(3);
  });

  it('NIS2 marks after switching to DORA use the NIS2 titles', () => {
    const d = decisionView({ ...doraSent, regime: 'nis2', intermediateSubmittedAt: undefined }, 'major', DEFAULT_PROFILE, [], NOW, true);
    expect(d.earlierReports?.map((r) => r.title)).toEqual(['Early warning']);
  });
});
