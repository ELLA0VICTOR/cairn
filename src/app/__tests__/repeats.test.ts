// SPEC 9: likely repeats are a suggestion (READING R-03: a person decides the root cause by linking).
import { describe, expect, it } from 'vitest';
import { DEMO_INCIDENTS } from '../../demo/scenario';
import { demoIncidentFields } from '../../demo/plan';
import {
  adfToText, findLikelyRepeats, problemDescription, suggestProblemSummary, withinMonths, words, type RepeatSource,
} from '../repeats';

const source = (id: string, services: string[] = []): RepeatSource => {
  const d = DEMO_INCIDENTS.find((x) => x.id === id)!;
  return { key: `DEMO-${id}`, summary: d.summary, description: d.description, services, occurredAt: d.classification.occurredAt };
};
const ALL = ['A1', 'A2', 'A3', 'B1', 'B2', 'C', 'D'];

describe('likely repeats (SPEC 9)', () => {
  it('demo A3: A1 and A2 inside the 6-month window, D shown but outside it, B and C not suggested', () => {
    const r = findLikelyRepeats(source('A3'), ALL.map((id) => source(id)));
    expect(r.map((c) => c.key).sort()).toEqual(['DEMO-A1', 'DEMO-A2', 'DEMO-D']);
    expect(r.find((c) => c.key === 'DEMO-D')).toMatchObject({ withinWindow: false });
    expect(r.find((c) => c.key === 'DEMO-D')!.reason).toContain('more than 6 months apart (Art. 8(2)(a))');
    expect(r.find((c) => c.key === 'DEMO-A1')!.withinWindow).toBe(true);
  });

  it('the demo loader\'s note in every description does not make demo incidents look alike', () => {
    const withNote = (id: string) => {
      const d = DEMO_INCIDENTS.find((x) => x.id === id)!;
      const text = adfToText(demoIncidentFields(d, '1', '2').description);
      return { ...source(id), description: text };
    };
    const r = findLikelyRepeats(withNote('A3'), ALL.map(withNote));
    expect(r.map((c) => c.key).sort()).toEqual(['DEMO-A1', 'DEMO-A2', 'DEMO-D']);
  });

  it('never suggests the incident itself', () => {
    expect(findLikelyRepeats(source('A3'), [source('A3')])).toEqual([]);
  });

  it('a shared service is enough, and ranks first, with the reason "same service"', () => {
    const cur = { ...source('C', ['Reporting']) };
    const other: RepeatSource = { key: 'X-1', summary: 'Slow dashboard', description: 'Charts load slowly', services: ['reporting'] };
    const textOnly = { ...source('C'), key: 'X-2' };
    const r = findLikelyRepeats(cur, [textOnly, other]);
    expect(r[0]).toMatchObject({ key: 'X-1', sameServices: ['Reporting'] });
    expect(r[0].reason).toMatch(/^same service: Reporting; 0 shared words$/);
  });

  it('without a shared service, fewer than 3 shared words is not a candidate', () => {
    const cur: RepeatSource = { key: 'X-1', summary: 'Payments gateway down', description: '', services: [] };
    const two: RepeatSource = { key: 'X-2', summary: 'Payments gateway slow', description: '', services: [] };
    const three: RepeatSource = { key: 'X-3', summary: 'Payments gateway down again', description: '', services: [] };
    expect(findLikelyRepeats(cur, [two, three]).map((c) => c.key)).toEqual(['X-3']);
  });

  it('more than 12 months apart is not shown at all', () => {
    const cur = source('A3');
    const old = { ...source('A1'), key: 'OLD', occurredAt: '2025-11-01T00:00:00Z' };
    expect(findLikelyRepeats(cur, [old])).toEqual([]);
  });

  it('keeps at most 5, best first', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...source('A1'), key: `T-${i}` }));
    expect(findLikelyRepeats(source('A3'), many)).toHaveLength(5);
  });

  it('words: lower case, 3+ characters, no stop words', () => {
    expect(words('The TLS handshake failed for an API call at 09:00')).toEqual(['tls', 'handshake', 'failed', 'api', 'call']);
  });

  it('withinMonths is calendar-month based and works either way round', () => {
    expect(withinMonths('2026-05-28T09:05:00Z', '2026-11-28T09:05:00Z', 6)).toBe(true);
    expect(withinMonths('2026-11-28T09:05:01Z', '2026-05-28T09:05:00Z', 6)).toBe(false);
    expect(withinMonths(undefined, '2026-05-28T09:05:00Z', 6)).toBeUndefined();
  });
});

describe('Problem summary and description', () => {
  it('"Recurring: <service> <common words>"', () => {
    expect(suggestProblemSummary([source('A1', ['Payments API']), source('A3', ['Payments API'])]))
      .toBe('Recurring: Payments API tls handshake failures');
  });
  it('without a common service: the common words only', () => {
    expect(suggestProblemSummary([source('B1'), source('B2')])).toBe('Recurring: statement export timeouts');
  });
  it('nothing in common: falls back to the first summary', () => {
    expect(suggestProblemSummary([source('B1'), source('C')])).toBe('Recurring: Statement export timeouts');
  });
  it('the description names the incidents and says a person confirms', () => {
    const text = adfToText(problemDescription(['IS-1', 'IS-2']));
    expect(text).toContain('IS-1, IS-2');
    expect(text).toContain('a person confirms');
  });
});

describe('adfToText', () => {
  it('reads Jira description ADF as plain text', () => {
    const adf = { type: 'doc', version: 1, content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Card payments' }, { type: 'text', text: ' failed.' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'TLS' }] }] }] },
    ] };
    expect(adfToText(adf)).toBe('Card payments failed. TLS');
    expect(adfToText(null)).toBe('');
    expect(adfToText('plain')).toBe('plain');
  });
});
