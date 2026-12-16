import { describe, expect, it } from 'vitest';
import type { StoredClassification } from '../model';
import { eraseField, eraseFromAudit, eraseFromClassification, isReportable, noteAccount, reportDue } from '../privacy';

describe('account closure', () => {
  it('removes a closed account from the classification, and nothing else', () => {
    const s: StoredClassification = { version: 1, verdict: 'major', classifiedBy: 'acc-1', classifiedAt: '2026-12-01T00:00:00Z', updatedBy: 'acc-2' };
    const r = eraseFromClassification(s, 'acc-1');
    expect(r.changed).toBe(true);
    expect(r.value).toEqual({ version: 1, verdict: 'major', classifiedAt: '2026-12-01T00:00:00Z', updatedBy: 'acc-2' });
    expect(eraseFromClassification(s, 'acc-9').changed).toBe(false);
  });
  it('audit entries keep what happened but lose who', () => {
    const r = eraseFromAudit({ at: 't', by: 'acc-1', action: 'confirm', detail: 'Confirmed' }, 'acc-1');
    expect(r).toEqual({ changed: true, value: { at: 't', by: '', action: 'confirm', detail: 'Confirmed' } });
  });
  it('profile, settings and demo record fields', () => {
    expect(eraseField({ savedBy: 'acc-1', x: 1 }, 'savedBy', 'acc-1')).toEqual({ changed: true, value: { x: 1 } });
    expect(eraseField({ savedBy: 'acc-2' }, 'savedBy', 'acc-1').changed).toBe(false);
  });
  it('the index collects every work item where an ID was stored', () => {
    const a = noteAccount(undefined, 'acc-1', '2026-12-01T00:00:00Z', 'ITO-2');
    const b = noteAccount(a, 'acc-1', '2026-12-02T00:00:00Z', 'ITO-1');
    expect(b).toEqual({ accountId: 'acc-1', updatedAt: '2026-12-02T00:00:00Z', issues: ['ITO-1', 'ITO-2'] });
  });
  it('never reports "unknown" or an empty ID', () => {
    expect(isReportable('unknown')).toBe(false);
    expect(isReportable('')).toBe(false);
    expect(isReportable('557058:0f3a-b1')).toBe(true);
  });
  it('reports once per 7-day cycle', () => {
    expect(reportDue(undefined, '2026-12-16T00:00:00Z')).toBe(true);
    expect(reportDue('2026-12-10T00:00:00Z', '2026-12-16T23:59:59Z')).toBe(false);
    expect(reportDue('2026-12-09T00:00:00Z', '2026-12-16T00:00:00Z')).toBe(true);
  });
});
