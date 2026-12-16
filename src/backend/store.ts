// App data in Forge KVS. Every write is read back, with one automatic retry (src/app/retry.ts).
import { kvs, WhereConditions } from '@forge/kvs';
import { isReportable, noteAccount, type AccountIndex } from '../app/privacy';
import { KVS, type AuditEntry, type SpaceSettings } from '../app/model';
import { cleanHolidays, profileOrDefault } from '../app/profile';
import { writeVerified, type VerifiedWrite } from '../app/retry';

export const loadProfile = async () => profileOrDefault(await kvs.get(KVS.profile));

export const loadHolidays = async () => cleanHolidays(await kvs.get(KVS.holidays));

export async function loadSpaceSettings(projectId: string): Promise<SpaceSettings> {
  const s = (await kvs.get(KVS.spaceSettings(projectId))) as SpaceSettings | undefined;
  return s && (s.incidentWorkTypeIds === null || Array.isArray(s.incidentWorkTypeIds)) ? s : { incidentWorkTypeIds: null };
}

export function setVerified<T>(key: string, value: T): Promise<VerifiedWrite<T>> {
  return writeVerified(value, async (v) => { await kvs.set(key, v as never); }, () => kvs.get(key));
}

/** Audit entries hold the account id of the person who acted (declared as personal data). */
export async function addAudit(entry: AuditEntry): Promise<void> {
  const id = `${entry.at}-${Math.random().toString(36).slice(2, 8)}`.replace(/[^a-zA-Z0-9:._#-]/g, '_');
  await kvs.set(KVS.audit(id), entry as never);
  // Remember where this account ID is stored, so it can be erased if the account closes.
  if (isReportable(entry.by)) {
    const key = KVS.account(entry.by);
    await kvs.set(key, noteAccount((await kvs.get(key)) as AccountIndex | undefined, entry.by, entry.at, entry.issueKey) as never);
  }
}

/** Every value under a key prefix, following the cursor. */
export async function queryAll<T>(prefix: string, max = 5000): Promise<{ key: string; value: T }[]> {
  const out: { key: string; value: T }[] = [];
  let cursor: string | undefined;
  do {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
    if (cursor) q = q.cursor(cursor);
    const page = await q.getMany<T>();
    out.push(...page.results);
    cursor = page.nextCursor;
  } while (cursor && out.length < max);
  return out;
}
