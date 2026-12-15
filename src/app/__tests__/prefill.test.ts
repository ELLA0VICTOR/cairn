import { describe, expect, it } from 'vitest';
import { affectedService, draftClassification, normaliseJiraTime } from '../prefill';

describe('SPEC 6.2 pre-fill from Jira', () => {
  it('Jira time offsets are made ISO-valid', () => {
    expect(normaliseJiraTime('2026-12-01T09:00:00.000+0100')).toBe('2026-12-01T09:00:00.000+01:00');
    expect(normaliseJiraTime(null)).toBeUndefined();
  });

  it('nothing stored: occurred and aware come from created, resolved from the resolution date', () => {
    const d = draftClassification(undefined, {
      created: '2026-12-01T09:00:00.000+0100', resolutiondate: '2026-12-01T17:00:00.000+0100',
    });
    expect(d).toEqual({
      version: 1,
      occurredAt: '2026-12-01T09:00:00.000+01:00',
      awareAt: '2026-12-01T09:00:00.000+01:00',
      resolvedAt: '2026-12-01T17:00:00.000+01:00',
      fromJira: ['occurredAt', 'awareAt', 'resolvedAt'],
    });
  });

  it('stored values win; a resolution that came later is suggested', () => {
    const d = draftClassification(
      { version: 1, occurredAt: '2026-11-30T22:00:00Z', awareAt: '2026-12-01T07:00:00Z' },
      { created: '2026-12-01T09:00:00.000+0100', resolutiondate: '2026-12-02T10:00:00.000+0100' },
    );
    expect(d.occurredAt).toBe('2026-11-30T22:00:00Z');
    expect(d.awareAt).toBe('2026-12-01T07:00:00Z');
    expect(d.resolvedAt).toBe('2026-12-02T10:00:00.000+01:00');
    expect(d.fromJira).toEqual(['resolvedAt']);
  });

  it('unresolved: no resolved time is invented', () => {
    expect(draftClassification(undefined, { created: '2026-12-01T09:00:00.000+0100', resolutiondate: null }).resolvedAt)
      .toBeUndefined();
  });
});

describe('affected service', () => {
  it('uses the Affected services field when it has a value', () => {
    expect(affectedService({ customfield_10039: [{ name: 'Payments API' }], components: [{ name: 'Gateway' }] }, 'customfield_10039'))
      .toEqual({ names: ['Payments API'], source: 'affected_services' });
  });
  it('falls back to components', () => {
    expect(affectedService({ customfield_10039: [], components: [{ name: 'Gateway' }] }, 'customfield_10039'))
      .toEqual({ names: ['Gateway'], source: 'components' });
  });
  it('says when there is neither', () => {
    expect(affectedService({}, undefined)).toEqual({ names: [], source: 'none' });
  });
});
