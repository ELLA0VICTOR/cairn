// Finding the right Jira objects in a space: incident work types, the Problem work type,
// the Problem/Incident link type and the Affected services field. Pure functions over
// the JSON Jira returns, so they can be tested without a site.

export interface WorkTypeInfo {
  id: string;
  name: string;
  subtask?: boolean;
}

export interface LinkTypeInfo {
  id: string;
  name: string;
  inward: string;
  outward: string;
}

export interface FieldInfo {
  id: string;
  name: string;
  schema?: { custom?: string; type?: string };
}

/** Jira's own work types carry a "[System] " prefix on some sites (seen on the Forge demo site). */
export const baseName = (name: string): string => name.replace(/^\s*\[system\]\s*/i, '').trim();

/**
 * Default rule when an admin has not chosen incident work types: the name contains "incident".
 * Post-incident reviews also contain the word but are not incidents, so they are left out.
 */
export const isDefaultIncidentTypeName = (name: string): boolean =>
  /incident/i.test(name) && !/post[\s-]*incident/i.test(name);

export function incidentTypeIds(types: WorkTypeInfo[], configured: string[] | null | undefined): string[] {
  if (configured) return types.filter((t) => configured.includes(t.id)).map((t) => t.id);
  return types.filter((t) => !t.subtask && isDefaultIncidentTypeName(t.name)).map((t) => t.id);
}

export function isIncidentWorkType(type: WorkTypeInfo, configured: string[] | null | undefined): boolean {
  if (configured) return configured.includes(type.id);
  return !type.subtask && isDefaultIncidentTypeName(type.name);
}

/** SPEC 8.2: the Problem work type, matched by name ("Problem" or "[System] Problem"). */
export const findProblemType = (types: WorkTypeInfo[]): WorkTypeInfo | undefined =>
  types.find((t) => !t.subtask && baseName(t.name).toLowerCase() === 'problem');

export const PROBLEM_FALLBACK_LABEL = 'cairn-problem';

/** SPEC 8.2: "Problem/Incident" link type, else any link type named after problems, else "Relates". */
export function findProblemLinkType(types: LinkTypeInfo[]): { type?: LinkTypeInfo; fallback: boolean } {
  const exact = types.find((t) => t.name.toLowerCase() === 'problem/incident');
  if (exact) return { type: exact, fallback: false };
  const named = types.find((t) => /problem/i.test(t.name));
  if (named) return { type: named, fallback: false };
  return { type: types.find((t) => t.name.toLowerCase() === 'relates'), fallback: true };
}

/** The JSM "Affected services" field, found by its schema (its id differs per site). */
export const AFFECTED_SERVICES_SCHEMA = 'com.atlassian.jira.plugins.service-entity:service-entity-field-cftype';

export const findAffectedServicesField = (fields: FieldInfo[]): FieldInfo | undefined =>
  fields.find((f) => f.schema?.custom === AFFECTED_SERVICES_SCHEMA) ??
  fields.find((f) => /^affected services?$/i.test(f.name));
