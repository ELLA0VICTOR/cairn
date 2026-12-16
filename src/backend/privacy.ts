// Account closure: report stored account IDs to Atlassian once per cycle and erase closed ones
// (Atlassian user privacy guide; @forge/api privacy.reportPersonalData calls /app/report-accounts as the app).
import { privacy } from '@forge/api';
import { kvs } from '@forge/kvs';
import { KVS, asStored, type AuditEntry } from '../app/model';
import { eraseField, eraseFromAudit, eraseFromClassification, isReportable, noteAccount, reportDue, type AccountIndex } from '../app/privacy';
import type { DemoCreated } from '../demo/plan';
import { PEOPLE_FIELDS, type People } from '../app/people';
import { getProperty, setProperty } from './jira';
import { queryAll } from './store';

async function eraseAccount(index: AccountIndex): Promise<void> {
  const id = index.accountId;
  // Older records kept IDs in the issue property; check those work items too.
  for (const issueKey of index.issues) {
    try {
      const stored = asStored(await getProperty(issueKey, 'app'));
      if (!stored) continue;
      const r = eraseFromClassification(stored, id);
      if (r.changed) await setProperty(issueKey, r.value, 'app');
    } catch (e) {
      // A deleted work item takes its property with it.
      console.error(`cairn privacy: could not check ${issueKey}`, e instanceof Error ? e.message : e);
    }
  }
  // Where IDs live now: KVS people:{issueId}.
  for (const { key, value } of await queryAll<People>('people:')) {
    let next: People = value;
    for (const f of PEOPLE_FIELDS) if (next[f] === id) next = eraseField(next, f, id).value;
    if (next === value) continue;
    if (PEOPLE_FIELDS.some((f) => next[f] !== undefined)) await kvs.set(key, next as never);
    else await kvs.delete(key);
  }
  // Group decisions (project page group card) record who confirmed in KVS groups:{rootCause}.
  for (const { key, value } of await queryAll<Record<string, unknown>>('groups:')) {
    const r = eraseField(value, 'classifiedBy', id);
    if (r.changed) await kvs.set(key, r.value as never);
  }
  for (const { key, value } of await queryAll<AuditEntry>('audit:')) {
    const r = eraseFromAudit(value, id);
    if (r.changed) await kvs.set(key, r.value as never);
  }
  const single: [string, string][] = [[KVS.profile, 'savedBy'], [KVS.demoCreated, 'loadedBy']];
  for (const { key } of await queryAll('settings:')) single.push([key, 'savedBy']);
  for (const [key, field] of single) {
    const v = (await kvs.get(key)) as Record<string, unknown> | undefined;
    if (!v) continue;
    const r = eraseField(v, field, id);
    if (r.changed) await kvs.set(key, r.value as never);
  }
  await kvs.delete(KVS.account(id));
}

/** Runs from the daily check; does nothing until a cycle has passed since the last report. */
export async function runPrivacyCycle(now: string): Promise<string> {
  const last = (await kvs.get(KVS.privacyLastRun)) as string | undefined;
  if (!reportDue(last, now)) return 'privacy report not due';
  // The index, plus every ID in the audit log (entries written before the index existed).
  const byId = new Map((await queryAll<AccountIndex>('accounts:')).map((r) => [r.value.accountId, r.value]));
  for (const { value: e } of await queryAll<AuditEntry>('audit:')) {
    if (!isReportable(e.by)) continue;
    const prev = byId.get(e.by);
    byId.set(e.by, noteAccount(prev, e.by, prev && prev.updatedAt > e.at ? prev.updatedAt : e.at, e.issueKey));
  }
  const indexes = [...byId.values()];
  const updates = await privacy.reportPersonalData(indexes.map((i) => ({ accountId: i.accountId, updatedAt: i.updatedAt })));
  const closed = updates.filter((u) => u.status === 'closed').map((u) => u.accountId);
  for (const id of closed) {
    const index = indexes.find((i) => i.accountId === id);
    if (index) await eraseAccount(index);
  }
  // 'updated' needs no action: Cairn keeps no copy of names or other profile data, only the ID.
  await kvs.set(KVS.privacyLastRun, now as never);
  return `privacy report: ${indexes.length} account${indexes.length === 1 ? '' : 's'} reported, ${closed.length} closed and erased`;
}
