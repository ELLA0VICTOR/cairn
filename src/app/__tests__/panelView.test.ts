import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyIncident } from '../../rules';
import { DEMO_INCIDENTS } from '../../demo/scenario';
import { INPUT_LABELS } from '../labels';
import { DEFAULT_PROFILE, type StoredClassification } from '../model';
import { buildPanelView, type PanelInputs } from '../panelView';
import { READING_TEXT } from '../readings';

const NOW = '2026-12-16T09:00:00Z';
const demo = (id: string): StoredClassification => ({ version: 1, ...DEMO_INCIDENTS.find((d) => d.id === id)!.classification });

const inputs = (over: Partial<PanelInputs> = {}): PanelInputs => ({
  mode: 'ready', issueKey: 'ITO-1', projectKey: 'ITO', workTypeName: '[System] Incident',
  fields: { created: '2026-12-10T09:00:00.000+0100', resolutiondate: null },
  profile: DEFAULT_PROFILE, profileSaved: true, holidays: [], canEdit: true,
  service: { names: [], source: 'none' }, now: NOW, ...over,
});

describe('incident panel view', () => {
  it('no classification yet: no verdict, the form opens with the Jira pre-fill', () => {
    const v = buildPanelView(inputs());
    expect(v.hasStored).toBe(false);
    expect(v.verdict).toBeUndefined();
    expect(v.form.times.occurredAt).toEqual({ date: '2026-12-10', time: '09:00' });
    expect(v.fromJira).toEqual(['occurredAt', 'awareAt']);
  });

  it('demo A1: "Not major on its own", no clocks, can confirm', () => {
    const v = buildPanelView(inputs({ stored: demo('A1') }));
    expect(v.verdict?.headline).toBe('Not major on its own');
    expect(v.verdict?.thresholds.every((t) => t.result === 'not_met')).toBe(true);
    expect(v.clocks).toBeUndefined();
    expect(v.canConfirm).toBe(true);
  });

  it('demo C confirmed as major: confirmed 6 days after awareness, so 4 hours from confirmation (Art. 5(2))', () => {
    const stored: StoredClassification = { ...demo('C'), verdict: 'major', classifiedAt: NOW, classifiedBy: 'acc-1' };
    const v = buildPanelView(inputs({ stored }));
    expect(v.verdict?.kind).toBe('major');
    expect(v.confirmation).toMatchObject({ verdict: 'major', by: 'acc-1', matchesCurrent: true });
    expect(v.canConfirm).toBe(false);
    expect(v.clocks?.map((c) => [c.kind, c.status])).toEqual([
      ['initial', 'pending'], ['intermediate', 'not_started'], ['final', 'not_started'],
    ]);
    expect(v.clocks?.[0].basis).toBe('Art. 5(2)');
    expect(v.clocks?.[0].dueLabel).toBe('Wed 16 Dec 2026, 14:00');
    expect(v.readings.map((r) => r.id)).toEqual(expect.arrayContaining(['R-12', 'R-13', 'R-16']));
  });

  it('demo C not confirmed: the verdict says major but no clock runs until a person confirms', () => {
    const v = buildPanelView(inputs({ stored: demo('C') }));
    expect(v.verdict?.kind).toBe('major');
    expect(v.clocks).toBeUndefined();
    expect(v.canConfirm).toBe(true);
  });

  it('read-only users cannot confirm or mark reports', () => {
    const stored: StoredClassification = { ...demo('C'), verdict: 'major', classifiedAt: NOW };
    const v = buildPanelView(inputs({ stored, canEdit: false }));
    expect(v.canConfirm).toBe(false);
    expect(v.clocks?.every((c) => !c.canMark && !c.canUndo)).toBe(true);
  });

  it('inputs changed after confirming: the mismatch is shown and confirming again is offered', () => {
    const stored: StoredClassification = { ...demo('A1'), verdict: 'major', classifiedAt: NOW, classifiedBy: 'acc-1' };
    const v = buildPanelView(inputs({ stored }));
    expect(v.confirmation?.matchesCurrent).toBe(false);
    expect(v.canConfirm).toBe(true);
  });

  it('override: "Confirmed by ... against Cairn\'s reading", clocks follow the confirmed verdict', () => {
    const stored: StoredClassification = {
      ...demo('A1'), verdict: 'major', cairnVerdict: 'not_major', overrideReason: 'Supervisor asked us to report.',
      classifiedAt: NOW, classifiedBy: 'acc-1',
    };
    const v = buildPanelView(inputs({ stored }));
    expect(v.verdict?.kind).toBe('not_major');
    expect(v.confirmation).toMatchObject({ verdict: 'major', cairnVerdict: 'not_major', against: true,
      reason: 'Supervisor asked us to report.', matchesCurrent: true });
    expect(v.clocks?.[0].status).toBe('pending');
    expect(v.canConfirm).toBe(true); // back to Cairn's verdict
    expect(v.canOverride).toBe(false); // already confirmed against
  });

  it('override offered in the other direction only, never for "not enough data"', () => {
    expect(buildPanelView(inputs({ stored: demo('C') }))).toMatchObject({ canOverride: true, overrideTo: 'not_major' });
    expect(buildPanelView(inputs({ stored: demo('A1') }))).toMatchObject({ canOverride: true, overrideTo: 'major' });
    expect(buildPanelView(inputs({ stored: { version: 1 } }))).toMatchObject({ canOverride: false, canConfirm: false });
    expect(buildPanelView(inputs({ stored: demo('C'), canEdit: false })).canOverride).toBe(false);
  });

  it('a back-dated sent time shows when the mark was made; the next deadline runs from the entered time', () => {
    const stored: StoredClassification = {
      ...demo('C'), verdict: 'major', classifiedAt: NOW, classifiedBy: 'acc-1',
      initialSubmittedAt: '2026-12-16T10:00:00Z', initialMarkedAt: '2026-12-16T11:30:00Z',
    };
    const v = buildPanelView(inputs({ stored, now: '2026-12-16T12:00:00Z' }));
    expect(v.clocks?.[0]).toMatchObject({ submittedLabel: 'Wed 16 Dec 2026, 11:00', markedLabel: 'Wed 16 Dec 2026, 12:30' });
    // 10:00Z + 72 h = Sat 19 Dec 11:00 Berlin; a payment institution gets the Art. 5(4) move to Monday noon.
    expect(v.clocks?.[1].rawDueLabel).toBe('Sat 19 Dec 2026, 11:00');
    expect(v.clocks?.[1].dueLabel).toBe('Mon 21 Dec 2026, 12:00');
    expect(v.nowLocal).toEqual({ date: '2026-12-16', time: '13:00' });
  });

  it('not a JSM space: no form data, no verdict', () => {
    const v = buildPanelView(inputs({ mode: 'not_jsm', stored: demo('C') }));
    expect(v.verdict).toBeUndefined();
    expect(v.readings).toEqual([]);
  });

  it('an unresolved incident shows the R-10 reading', () => {
    const { resolvedAt: _r, ...open } = demo('A1');
    const v = buildPanelView(inputs({ stored: open as StoredClassification }));
    expect(v.readings.map((r) => r.id)).toContain('R-10');
  });

  it('every input the engine can ask for has a plain-words label', () => {
    const v = classifyIncident({}, NOW);
    const missing = new Set([...v.missing, ...v.thresholds.flatMap((t) => t.missing)]);
    for (const m of missing) expect(INPUT_LABELS[m], m).toBeDefined();
  });
});

describe('"Our reading" notes match docs/INTERPRETATIONS.md', () => {
  const doc = readFileSync(join(__dirname, '..', '..', '..', 'docs', 'INTERPRETATIONS.md'), 'utf8');
  const documented = [...doc.matchAll(/^## (R-\d+):[\s\S]*?\*\*App:\*\* "(Our reading: [^"]+)"/gm)].map((m) => [m[1], m[2]]);
  it('every documented reading has the same text in the UI', () => {
    expect(documented.length).toBeGreaterThanOrEqual(16);
    for (const [id, text] of documented) expect(READING_TEXT[id], id).toBe(text);
  });
  it('the UI has no reading the document lacks', () => {
    expect(Object.keys(READING_TEXT).sort()).toEqual(documented.map(([id]) => id).sort());
  });
});
