// Jira REST calls. Everything a person triggers runs as that person (api.asUser), so Jira's own permissions apply
// to every read and write. Only the daily scheduled check, which has no user, reads and scores as the app.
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

export type Actor = 'user' | 'app';

async function call<T>(r: Route, init?: { method?: string; body?: unknown }, as: Actor = 'user'): Promise<T> {
  const client = as === 'app' ? api.asApp() : api.asUser();
  const res = await client.requestJira(r, {
    method: init?.method ?? 'GET',
    headers: { Accept: 'application/json', ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) throw new JiraError(res.status, friendly(res.status, await res.text()));
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface IssueJson {
  id?: string;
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

export interface SearchIssue extends IssueJson {
  id: string;
  properties?: Record<string, unknown>;
}

/** Enhanced JQL search (POST /rest/api/3/search/jql), following nextPageToken up to `limit` issues. */
export async function searchJql(
  jql: string, fields: string[], opts: { properties?: string[]; limit?: number; as?: Actor } = {},
): Promise<SearchIssue[]> {
  const limit = opts.limit ?? 200;
  const out: SearchIssue[] = [];
  let nextPageToken: string | undefined;
  do {
    const page = await call<{ issues?: SearchIssue[]; nextPageToken?: string; isLast?: boolean }>(route`/rest/api/3/search/jql`, {
      method: 'POST',
      body: { jql, fields, properties: opts.properties ?? [], maxResults: Math.min(100, limit - out.length), ...(nextPageToken ? { nextPageToken } : {}) },
    }, opts.as);
    out.push(...(page.issues ?? []));
    nextPageToken = page.isLast === false || page.nextPageToken ? page.nextPageToken : undefined;
  } while (nextPageToken && out.length < limit);
  return out.slice(0, limit);
}

export const createIssue = (fields: Record<string, unknown>) =>
  call<{ id: string; key: string }>(route`/rest/api/3/issue`, { method: 'POST', body: { fields } });

export const deleteIssue = (key: string) => call<void>(route`/rest/api/3/issue/${key}`, { method: 'DELETE' });

/** For the Problem/Incident type (outward "causes", inward "is caused by"): inward = the Problem, outward = the incident. */
export const createLink = (typeId: string, inwardKey: string, outwardKey: string) =>
  call<void>(route`/rest/api/3/issueLink`, {
    method: 'POST', body: { type: { id: typeId }, inwardIssue: { key: inwardKey }, outwardIssue: { key: outwardKey } },
  });

export interface IssueLinkJson {
  id: string;
  type?: { id?: string; name?: string };
  inwardIssue?: { key: string };
  outwardIssue?: { key: string };
}

export const getIssueLinks = (key: string) =>
  call<{ fields: { issuelinks?: IssueLinkJson[] } }>(route`/rest/api/3/issue/${key}?fields=issuelinks`).then((r) => r.fields.issuelinks ?? []);

export const deleteLink = (linkId: string) => call<void>(route`/rest/api/3/issueLink/${linkId}`, { method: 'DELETE' });

export const getFields = () => call<FieldInfo[]>(route`/rest/api/3/field`);

export async function getProperty<T>(issueKey: string, as: Actor = 'user'): Promise<T | undefined> {
  try {
    const r = await call<{ value: T }>(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, undefined, as);
    return r?.value;
  } catch (e) {
    if (e instanceof JiraError && e.status === 404) return undefined;
    throw e;
  }
}

export const setProperty = (issueKey: string, value: unknown, as: Actor = 'user') =>
  call<void>(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, { method: 'PUT', body: value }, as);

export const deleteProperty = (issueKey: string, as: Actor = 'user') =>
  call<void>(route`/rest/api/3/issue/${issueKey}/properties/${PROPERTY_KEY}`, { method: 'DELETE' }, as);

export const getProjectPermissions = (projectKey: string, permissions: readonly string[]) =>
  call<unknown>(route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=${permissions.join(',')}`);

/** Issue-level check. On Jira Service Management spaces the space-level answer can say "yes" for people who are only
 *  portal customers (the scheme grants Edit to "Service Desk Customer - Portal Access"), so decisions check the work items. */
export const getIssuePermissions = (issueKey: string, permissions: readonly string[]) =>
  call<unknown>(route`/rest/api/3/mypermissions?issueKey=${issueKey}&permissions=${permissions.join(',')}`);

export const getGlobalPermissions = (permissions: readonly string[]) =>
  call<unknown>(route`/rest/api/3/mypermissions?permissions=${permissions.join(',')}`);

export const getProject = (projectIdOrKey: string) =>
  call<{ id: string; key: string; name: string; projectTypeKey?: string }>(route`/rest/api/3/project/${projectIdOrKey}`);

export const getProjectWorkTypes = (projectId: string) =>
  call<WorkTypeInfo[]>(route`/rest/api/3/issuetype/project?projectId=${projectId}`);

export const getLinkTypes = () =>
  call<{ issueLinkTypes: LinkTypeInfo[] }>(route`/rest/api/3/issueLinkType`).then((r) => r.issueLinkTypes ?? []);
