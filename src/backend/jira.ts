// Jira REST calls, always as the signed-in user, so Jira's own permissions apply to every read and write.
import api, { route } from '@forge/api';
import type { FieldInfo, LinkTypeInfo, WorkTypeInfo } from '../app/workTypes';
import { PROPERTY_KEY } from '../app/model';

export class JiraError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Route = ReturnType<typeof route>;

const friendly = (status: number, body: string): string => {
  if (status === 401) return 'Jira did not accept your sign-in. Reload the page and try again.';
  if (status === 403) return 'You do not have permission for this in Jira.';
  if (status === 404) return 'Jira could not find this work item, or you cannot see it.';
  if (status === 429) return 'Jira is busy (rate limit). Wait a moment, then retry.';
  if (status >= 500) return `Jira had a problem (HTTP ${status}). Retry in a moment.`;
  let detail = '';
  try {
    const j = JSON.parse(body) as { errorMessages?: string[]; errors?: Record<string, string> };
    detail = [...(j.errorMessages ?? []), ...Object.values(j.errors ?? {})].join(' ');
  } catch { /* not JSON */ }
  return `Jira refused the request (HTTP ${status})${detail ? `: ${detail}` : '.'}`;
};

async function call<T>(r: Route, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await api.asUser().requestJira(r, {
    method: init?.method ?? 'GET',
    headers: { Accept: 'application/json', ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) throw new JiraError(res.status, friendly(res.status, await res.text()));
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface IssueJson {
  key: string;
  fields: {
    issuetype?: { id: string; name: string; subtask?: boolean };
    project?: { id: string; key: string; name?: string; projectTypeKey?: string };
    created?: string;
    resolutiondate?: string | null;
    components?: { name?: string }[];
    [field: string]: unknown;
  };
}

export const getIssue = (key: string, fields: string[]) =>
  call<IssueJson>(route`/rest/api/3/issue/${key}?fields=${fields.join(',')}`);

export const getFields = () => call<FieldInfo[]>(route`/rest/api/3/field`);

export async function getProperty<T>(issueKey: string): Promise<T | undefined> {
  try {
    const r = await call<{ value: T }>(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`);
    return r?.value;
  } catch (e) {
    if (e instanceof JiraError && e.status === 404) return undefined;
    throw e;
  }
}

export const setProperty = (issueKey: string, value: unknown) =>
  call<void>(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, { method: 'PUT', body: value });

export const getProjectPermissions = (projectKey: string, permissions: readonly string[]) =>
  call<unknown>(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=${permissions.join(',')}`);

export const getGlobalPermissions = (permissions: readonly string[]) =>
  call<unknown>(route`/rest/api/3/mypermissions?permissions=${permissions.join(',')}`);

export const getProject = (projectIdOrKey: string) =>
  call<{ id: string; key: string; name: string; projectTypeKey?: string }>(route`/rest/api/3/project/${projectIdOrKey}`);

export const getProjectWorkTypes = (projectId: string) =>
  call<WorkTypeInfo[]>(route`/rest/api/3/issuetype/project?projectId=${projectId}`);

export const getLinkTypes = () =>
  call<{ issueLinkTypes: LinkTypeInfo[] }>(route`/rest/api/3/issueLinkType`).then((r) => r.issueLinkTypes ?? []);
