// Account IDs never live in the issue property (Atlassian user privacy guide: "Entity properties should not be
// used for storing any personal data"). They live in KVS `people:{issueId}`; the backend splits them off on
// every write and merges them back on read, so the rest of the app can keep using one record.
// Pure: no Forge imports.
import type { StoredClassification } from './model';

export const PEOPLE_FIELDS = ['classifiedBy', 'updatedBy'] as const;
export type PeopleField = (typeof PEOPLE_FIELDS)[number];

/** KVS `people:{issueId}`. */
export interface People {
  issueKey: string; // for reading the audit trail; the KVS key uses the stable issue id
  classifiedBy?: string;
  updatedBy?: string;
}

export function splitPeople(value: StoredClassification): { property: StoredClassification; ids: Partial<Record<PeopleField, string>> } {
  const property = { ...value };
  const ids: Partial<Record<PeopleField, string>> = {};
  for (const f of PEOPLE_FIELDS) {
    if (property[f] !== undefined) ids[f] = property[f];
    delete property[f];
  }
  return { property, ids };
}

export const hasPeopleInProperty = (raw: StoredClassification | undefined) => !!raw && PEOPLE_FIELDS.some((f) => raw[f] !== undefined);

/** The record the app works with: the property plus the IDs from KVS (an ID still in an old property wins). */
export function withPeople(property: StoredClassification | undefined, people: People | undefined): StoredClassification | undefined {
  if (!property) return undefined;
  const merged = { ...property };
  for (const f of PEOPLE_FIELDS) if (merged[f] === undefined && people?.[f] !== undefined) merged[f] = people[f];
  return merged;
}

/**
 * The next KVS record. `replace`: the value was read with its people merged in, so a missing ID means it was
 * removed (e.g. a withdrawn confirmation). Otherwise only IDs present are added (migrating an old property).
 */
export function nextPeople(previous: People | undefined, issueKey: string, ids: Partial<Record<PeopleField, string>>, replace: boolean): People | undefined {
  const next: People = { issueKey };
  for (const f of PEOPLE_FIELDS) {
    const v = replace ? ids[f] : ids[f] ?? previous?.[f];
    if (v !== undefined) next[f] = v;
  }
  return PEOPLE_FIELDS.some((f) => next[f] !== undefined) ? next : undefined;
}
