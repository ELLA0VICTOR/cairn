import { describe, expect, it } from 'vitest';
import type { StoredClassification } from '../model';
import { hasPeopleInProperty, nextPeople, splitPeople, withPeople } from '../people';

const full: StoredClassification = { version: 1, verdict: 'major', classifiedAt: 't1', classifiedBy: 'acc-1', updatedAt: 't0', updatedBy: 'acc-2' };

describe('account IDs stay out of the issue property', () => {
  it('splits the IDs off; the property keeps no account ID', () => {
    const { property, ids } = splitPeople(full);
    expect(property).toEqual({ version: 1, verdict: 'major', classifiedAt: 't1', updatedAt: 't0' });
    expect(ids).toEqual({ classifiedBy: 'acc-1', updatedBy: 'acc-2' });
    expect(hasPeopleInProperty(property)).toBe(false);
    expect(hasPeopleInProperty(full)).toBe(true);
  });
  it('merges them back for the app', () => {
    const { property } = splitPeople(full);
    expect(withPeople(property, { issueKey: 'ITO-1', classifiedBy: 'acc-1', updatedBy: 'acc-2' })).toEqual(full);
    expect(withPeople(undefined, { issueKey: 'ITO-1', classifiedBy: 'acc-1' })).toBeUndefined();
  });
  it('replace: a withdrawn confirmation removes classifiedBy from KVS', () => {
    expect(nextPeople({ issueKey: 'ITO-1', classifiedBy: 'acc-1', updatedBy: 'acc-2' }, 'ITO-1', { updatedBy: 'acc-2' }, true))
      .toEqual({ issueKey: 'ITO-1', updatedBy: 'acc-2' });
    expect(nextPeople({ issueKey: 'ITO-1', classifiedBy: 'acc-1' }, 'ITO-1', {}, true)).toBeUndefined();
  });
  it('merge (migration or a write that did not read people): never drops an ID', () => {
    expect(nextPeople({ issueKey: 'ITO-1', classifiedBy: 'acc-1' }, 'ITO-1', { updatedBy: 'acc-3' }, false))
      .toEqual({ issueKey: 'ITO-1', classifiedBy: 'acc-1', updatedBy: 'acc-3' });
    expect(nextPeople(undefined, 'ITO-1', {}, false)).toBeUndefined();
  });
});
