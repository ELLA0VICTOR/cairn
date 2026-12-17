// NIS2 in the app layer: profile, form, panel view, groups and Rovo output.
import { describe, expect, it } from 'vitest';
import { emptyForm, fromFormValues, nis2Asks, toFormValues } from '../form';
import { groupView } from '../groups';
import { inputLabel } from '../labels';
import { DEFAULT_PROFILE, type StoredClassification } from '../model';
import { buildPanelView, type PanelInputs } from '../panelView';
import { validateProfile } from '../profile';
import { explainIncident } from '../rovo';
import { assessNis2Group } from '../../rules/nis2Engine';
import type { Profile } from '../../rules/types';

const NOW = '2026-12-16T09:00:00Z';
const ZONE = 'Europe/Berlin';
const NIS2: Profile = { ...DEFAULT_PROFILE, regime: 'nis2', nis2ProviderTypes: ['cloud'], nis2AnnualTurnoverEUR: 100_000_000 };

const inputs = (over: Partial<PanelInputs> = {}): PanelInputs => ({
  mode: 'ready', issueKey: 'ITO-1', projectKey: 'ITO', workTypeName: '[System] Incident',
  fields: { created: '2026-12-10T09:00:00.000+0100', resolutiondate: null },
  profile: NIS2, profileSaved: true, holidays: [], canEdit: true,
  service: { names: [], source: 'none' }, now: NOW, ...over,
});

const significant: StoredClassification = {
  version: 1,
  occurredAt: '2026-12-15T08:00:00+01:00',
  nis2: { scheduled: false, completeOutageMinutes: 45, directLossEUR: 0 },
};

describe('entity profile: DORA or NIS2 (Directive 2022/2555 recital 28)', () => {
  const base = { memberState: 'DE', timeZone: ZONE, entityType: 'payment_institution' };
  it('no regime saved -> DORA, no NIS2 fields kept', () => {
    const r = validateProfile({ ...base, nis2ProviderTypes: ['cloud'] });
    expect(r.profile?.regime).toBeUndefined();
    expect(r.profile?.nis2ProviderTypes).toBeUndefined();
  });
  it('NIS2 with provider types and turnover', () => {
    const r = validateProfile({ ...base, regime: 'nis2', nis2ProviderTypes: ['cloud', 'trust', 'cloud', 'bogus'], nis2AnnualTurnoverEUR: 2_000_000 });
    expect(r.profile).toMatchObject({ regime: 'nis2', nis2ProviderTypes: ['cloud', 'trust'], nis2AnnualTurnoverEUR: 2_000_000 });
  });
  it('NIS2 needs at least one provider type (2024/2690 Art. 1)', () => {
    expect(validateProfile({ ...base, regime: 'nis2', nis2ProviderTypes: [] }).errors.nis2ProviderTypes).toBeTruthy();
  });
  it('turnover that is not a number is refused; empty is allowed (unknown)', () => {
    expect(validateProfile({ ...base, regime: 'nis2', nis2ProviderTypes: ['dns'], nis2AnnualTurnoverEUR: 'lots' }).errors.nis2AnnualTurnoverEUR).toBeTruthy();
    expect(validateProfile({ ...base, regime: 'nis2', nis2ProviderTypes: ['dns'] }).profile?.nis2AnnualTurnoverEUR).toBeUndefined();
  });
});

describe('NIS2 form', () => {
  it('round trip: numbers, answers and estimates stored under nis2', () => {
    const f = emptyForm();
    f.nis2Numbers.completeOutageMinutes = '45';
    f.nis2Numbers.usersLimited = '1 200 000';
    f.nis2Answers.scheduled = 'no';
    f.nis2Answers.death = 'yes';
    f.estimates.nis2Users = true;
    const r = fromFormValues(f, ZONE, undefined);
    expect(r.classification?.nis2).toEqual({ completeOutageMinutes: 45, usersLimited: 1_200_000, scheduled: false, death: true });
    expect(r.classification?.estimated).toContain('nis2.usersLimited');
    const back = toFormValues(r.classification, ZONE);
    expect(back.nis2Numbers.usersLimited).toBe('1200000');
    expect(back.nis2Answers.death).toBe('yes');
    expect(back.estimates.nis2Users).toBe(true);
  });
  it('a bad number is reported on its own field', () => {
    const f = emptyForm();
    f.nis2Numbers.directLossEUR = 'ten';
    expect(fromFormValues(f, ZONE, undefined).errors['nis2.directLossEUR']).toBeTruthy();
  });
  it('a form without NIS2 values keeps the stored NIS2 inputs', () => {
    const f = emptyForm() as Partial<ReturnType<typeof emptyForm>>;
    delete f.nis2Numbers; delete f.nis2Answers;
    const r = fromFormValues(f as ReturnType<typeof emptyForm>, ZONE, significant);
    expect(r.classification?.nis2).toEqual(significant.nis2);
  });
  it('asks only the questions of the chosen provider types (Arts. 5 to 14)', () => {
    expect(nis2Asks('death', [])).toBe(true); // Art. 3(1)(c), always
    expect(nis2Asks('slowResponseMinutes', ['cloud'])).toBe(false);
    expect(nis2Asks('slowResponseMinutes', ['dns'])).toBe(true);
    expect(nis2Asks('weeklyUnavailableMinutes', ['cloud', 'trust'])).toBe(true);
    expect(nis2Asks('physicalAccessCompromised', ['marketplace'])).toBe(false);
  });
  it('labels for missing NIS2 inputs, including a group member prefix', () => {
    expect(inputLabel('nis2.death')).toBe('Art. 3(1)(c): death of a natural person?');
    expect(inputLabel('ITO-4: nis2.directLossEUR')).toBe('ITO-4: Art. 3(1)(a): direct financial loss (EUR)');
  });
});

describe('NIS2 panel view', () => {
  it('Art. 7(a) met: "Significant incident", no DORA critical-services row needed', () => {
    const v = buildPanelView(inputs({ stored: significant }));
    expect(v.regime).toBe('nis2');
    expect(v.verdict?.regime).toBe('nis2');
    expect(v.verdict?.headline).toBe('Significant incident');
    expect(v.clocks).toBeUndefined(); // a person has not confirmed yet
    expect(v.canConfirm).toBe(true);
  });
  it('confirmed: early warning 24 h and notification 72 h from confirmation (Art. 23(4)(a), (b))', () => {
    const v = buildPanelView(inputs({ stored: { ...significant, verdict: 'major', classifiedAt: NOW, classifiedBy: 'acc-1', regime: 'nis2' } }));
    expect(v.clocks?.map((c) => [c.title, c.basis, c.dueLabel])).toEqual([
      ['Early warning', 'Art. 23(4)(a)', 'Thu 17 Dec 2026, 10:00'],
      ['Incident notification', 'Art. 23(4)(b)', 'Sat 19 Dec 2026, 10:00'],
      ['Final report', undefined, undefined],
    ]);
    expect(v.readings.map((r) => r.id)).toContain('R-17');
  });
  it('DORA profile unchanged: "Major incident" wording', () => {
    const v = buildPanelView(inputs({ profile: DEFAULT_PROFILE, stored: significant }));
    expect(v.regime).toBe('dora');
    expect(v.verdict?.headline).not.toContain('Significant');
  });
});

describe('NIS2 groups and Rovo', () => {
  it('group headline and line name NIS2 Art. 4', () => {
    const m = (key: string, at: string) => ({ key, classification: { occurredAt: at, rootCause: 'PRB-1', nis2: { ...significant.nis2, completeOutageMinutes: 0, directLossEUR: 300_000, tradeSecrets: false, death: false, healthDamage: false, maliciousAccess: false, usersInUnion: 1_000_000, usersLimited: 0, limitedMinutes: 0, dataCompromised: false } } });
    const r = assessNis2Group('PRB-1', [m('A', '2026-10-01T10:00:00Z'), m('B', '2026-12-01T10:00:00Z')], NIS2, NOW);
    const g = groupView(r, [], {}, ZONE);
    expect(g.regime).toBe('nis2');
    expect(g.headline).toBe('Group meets NIS2 Art. 4 (2024/2690)');
    expect(g.line).toContain('significant incident');
  });
  it('Rovo explain-verdict names NIS2 and the 2024/2690 articles', () => {
    const out = explainIncident(buildPanelView(inputs({ stored: significant }))) as Record<string, unknown>;
    expect(out.rules).toBe('NIS2');
    expect(out.law).toBe('Implementing Regulation 2024/2690, Arts. 3 to 14');
    expect(out.verdict).toBe('Significant incident');
    expect(out).not.toHaveProperty('criticalServicesAffected');
  });
});

describe('switching between DORA and NIS2', () => {
  it('a DORA confirmation does not count under NIS2: no clocks, confirm again', () => {
    const stored: StoredClassification = { ...significant, verdict: 'major', cairnVerdict: 'major', classifiedAt: NOW, classifiedBy: 'acc-1' };
    const v = buildPanelView(inputs({ stored }));
    expect(v.confirmation?.otherRegime).toBe('dora');
    expect(v.confirmation?.matchesCurrent).toBe(false);
    expect(v.clocks).toBeUndefined();
    expect(v.canConfirm).toBe(true);
  });
  it('confirming under NIS2 records the rules and needs no awareness time (READING R-17)', async () => {
    const { confirmVerdict } = await import('../incidentActions');
    const r = confirmVerdict(significant, { verdict: 'major', regime: 'nis2' }, 'major', 'acc-1', NOW);
    expect(r.ok && r.value.regime).toBe('nis2');
  });
  it('sent marks made under DORA block a confirmation under NIS2 until they are undone', async () => {
    const { confirmVerdict } = await import('../incidentActions');
    const stored: StoredClassification = { ...significant, verdict: 'major', classifiedAt: NOW, initialSubmittedAt: NOW };
    const r = confirmVerdict(stored, { verdict: 'major', regime: 'nis2' }, 'major', 'acc-1', NOW);
    expect(r.ok).toBe(false);
  });
});
