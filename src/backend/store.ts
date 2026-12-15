// App data in Forge KVS. Every write is read back, with one automatic retry (src/app/retry.ts).
import { kvs } from '@forge/kvs';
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
}
