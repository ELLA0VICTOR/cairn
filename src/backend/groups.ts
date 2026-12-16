// Loading, scoring and saving recurring-incident groups. Members are the incidents whose `cairn` property
// names the Problem as rootCause (found with the JQL alias cairnRootCause from the manifest).
import { kvs } from '@forge/kvs';
import { assessRecurringGroup, type Profile, type RecurringResult } from '../rules';
import { ISSUE_KEY, newlyMeets, scoreGroupRecord, type GroupRecord, type ScoredBy } from '../app/groups';
import { KVS, PROPERTY_KEY, asStored, type StoredClassification } from '../app/model';
import { searchJql, type Actor, type SearchIssue } from './jira';

export interface LoadedMember {
  key: string;
  id?: string;
  summary: string;
  projectKey?: string;
  stored?: StoredClassification;
}

const toMember = (i: SearchIssue): LoadedMember => ({
  key: i.key,
  id: i.id,
  summary: typeof i.fields.summary === 'string' ? i.fields.summary : '',
  projectKey: i.fields.project?.key,
  stored: asStored(i.properties?.[PROPERTY_KEY]),
});

export async function loadGroupMembers(rootCause: string, as: Actor = 'user'): Promise<LoadedMember[]> {
  if (!ISSUE_KEY.test(rootCause)) return [];
  const issues = await searchJql(`cairnRootCause = "${rootCause}" ORDER BY created ASC`, ['summary', 'project'], {
    properties: [PROPERTY_KEY], limit: 100, as,
  });
  // The index can lag a moment behind a write; trust the property itself.
  return issues.map(toMember).filter((m) => m.stored?.rootCause === rootCause);
}

/** Every incident that names a root cause, grouped by it (for the project page and the scheduled check). */
export async function loadAllGroups(jqlScope: string | undefined, as: Actor): Promise<Map<string, LoadedMember[]>> {
  const jql = `${jqlScope ? `${jqlScope} AND ` : ''}cairnRootCause IS NOT EMPTY ORDER BY created ASC`;
  const issues = await searchJql(jql, ['summary', 'project'], { properties: [PROPERTY_KEY], limit: 1000, as });
  const groups = new Map<string, LoadedMember[]>();
  for (const m of issues.map(toMember)) {
    const rc = m.stored?.rootCause;
    if (!rc || !ISSUE_KEY.test(rc)) continue;
    groups.set(rc, [...(groups.get(rc) ?? []), m]);
  }
  return groups;
}

export const assess = (rootCause: string, members: LoadedMember[], profile: Profile, now: string): RecurringResult =>
  assessRecurringGroup(rootCause, members.filter((m) => m.stored).map((m) => ({ key: m.key, classification: m.stored! })), profile, now);

export const loadGroupRecord = async (rootCause: string) => (await kvs.get(KVS.group(rootCause))) as GroupRecord | undefined;

/** Score one group and save its record. A group with no members left has its record removed. */
export async function scoreAndSave(
  rootCause: string, members: LoadedMember[], profile: Profile, now: string, by: ScoredBy,
): Promise<{ result: RecurringResult; record?: GroupRecord; newly: boolean }> {
  const result = assess(rootCause, members, profile, now);
  const previous = await loadGroupRecord(rootCause);
  if (members.length === 0) {
    await kvs.delete(KVS.group(rootCause));
    return { result, newly: false };
  }
  const projectKey = members.find((m) => m.projectKey)?.projectKey;
  const record = scoreGroupRecord(previous, result, members.map((m) => m.key), projectKey, now, by);
  await kvs.set(KVS.group(rootCause), record as never);
  return { result, record, newly: newlyMeets(previous, record) };
}
