// SPEC 6.2 pre-fill: occurredAt and awareAt default to the issue's created time, resolvedAt to its
// resolution date. The affected service comes from the JSM "Affected services" field if present,
// otherwise from components. Pre-filled values are suggestions: they are marked "from Jira" and are
// stored only when a person saves the form.
import type { StoredClassification } from './model';

export interface IssueFieldsForPrefill {
  created?: string;
  resolutiondate?: string | null;
  components?: { name?: string }[] | null;
  [field: string]: unknown;
}

export interface ServiceInfo {
  names: string[];
  source: 'affected_services' | 'components' | 'none';
}

/** Jira returns "2026-12-01T09:00:00.000+0100"; luxon and Date want "+01:00". */
export function normaliseJiraTime(t: string | null | undefined): string | undefined {
  if (!t) return undefined;
  return t.replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
}

const serviceName = (v: unknown): string | undefined => {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    for (const k of ['name', 'serviceName', 'value', 'label']) if (typeof o[k] === 'string' && o[k]) return o[k] as string;
  }
  return undefined;
};

export function affectedService(fields: IssueFieldsForPrefill, affectedServicesFieldId: string | undefined): ServiceInfo {
  if (affectedServicesFieldId) {
    const raw = fields[affectedServicesFieldId];
    const names = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(serviceName).filter((n): n is string => !!n);
    if (names.length > 0) return { names, source: 'affected_services' };
  }
  const comps = (fields.components ?? []).map((c) => c?.name).filter((n): n is string => !!n);
  if (comps.length > 0) return { names: comps, source: 'components' };
  return { names: [], source: 'none' };
}

/**
 * The classification the form opens with. With nothing stored, it is the Jira pre-fill.
 * With something stored, the stored values win; any of the three pre-fillable times still empty
 * is suggested from Jira (e.g. the incident was resolved after the first save).
 */
export function draftClassification(stored: StoredClassification | undefined, fields: IssueFieldsForPrefill): StoredClassification {
  const created = normaliseJiraTime(fields.created);
  const resolved = normaliseJiraTime(fields.resolutiondate ?? undefined);
  const draft: StoredClassification = stored ? { ...stored } : { version: 1 };
  const fromJira = new Set(draft.fromJira ?? []);
  const suggest = (field: 'occurredAt' | 'awareAt' | 'resolvedAt', value: string | undefined) => {
    if (draft[field] === undefined && value) {
      draft[field] = value;
      fromJira.add(field);
    }
  };
  suggest('occurredAt', created);
  suggest('awareAt', created);
  suggest('resolvedAt', resolved);
  if (fromJira.size > 0) draft.fromJira = [...fromJira];
  return draft;
}
