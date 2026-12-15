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
