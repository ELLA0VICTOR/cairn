// The `cairn` issue property plus its account IDs in KVS `people:{issueId}` (src/app/people.ts).
// Every write splits the IDs off and reads both back (one retry); every read merges them in.
import { kvs } from '@forge/kvs';
import { KVS, asStored, type StoredClassification } from '../app/model';
import { hasPeopleInProperty, nextPeople, splitPeople, withPeople, type People } from '../app/people';
import { writeVerified } from '../app/retry';
import { deleteProperty, getProperty, setProperty, type Actor } from './jira';
import { setVerified } from './store';

export const loadPeople = async (issueId: string) => (await kvs.get(KVS.people(issueId))) as People | undefined;

/** The record as the app uses it, with IDs merged in. Moves IDs out of an old property on the way. */
export async function loadRecord(issueKey: string, issueId: string, raw?: unknown, as: Actor = 'user'): Promise<StoredClassification | undefined> {
  const property = asStored(raw === undefined ? await getProperty(issueKey, as) : raw);
  if (!property) return undefined;
  const people = await loadPeople(issueId);
  if (hasPeopleInProperty(property)) {
    try {
      await saveRecord(issueKey, issueId, property, { replacePeople: false, as });
    } catch (e) {
      console.error(`cairn: could not move account IDs out of ${issueKey}`, e instanceof Error ? e.message : e);
    }
  }
  return withPeople(property, people);
}

export async function saveRecord(
  issueKey: string, issueId: string, value: StoredClassification, opts: { replacePeople: boolean; as?: Actor },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { property, ids } = splitPeople(value);
  // People first: if the property write then fails, nothing personal is left in the property.
  const previous = await loadPeople(issueId);
  const next = nextPeople(previous, issueKey, ids, opts.replacePeople);
  if (next) {
    const p = await setVerified(KVS.people(issueId), next);
    if (!p.ok) return { ok: false, error: p.error };
  } else if (previous) {
    await kvs.delete(KVS.people(issueId));
  }
  const r = await writeVerified(property, (v) => setProperty(issueKey, v, opts.as), () => getProperty(issueKey, opts.as));
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Remove Cairn's data from one work item: its people entry, then the property; checked, one retry. */
export async function deleteRecord(issueKey: string, issueId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await kvs.delete(KVS.people(issueId));
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await deleteProperty(issueKey);
    } catch (e) {
      if (attempt === 1) return { ok: false, error: e instanceof Error ? e.message : 'Unknown error.' };
      continue;
    }
    if ((await getProperty(issueKey)) === undefined) return { ok: true };
  }
  return { ok: false, error: 'The data was still there after two tries.' };
}
