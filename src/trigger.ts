// Scheduled trigger (interval: day), SPEC 4 item 3: re-scores every recurring-incident group, records when a
// group is first found meeting Art. 8(2) (READING R-07), and writes the monthly log entry on the first run of
// each calendar month. It runs as the app (there is no user) and never classifies or starts a clock: a person
// still confirms. Once per 7-day cycle it also reports stored account IDs and erases closed accounts.
import { kvs } from '@forge/kvs';
import { monthKey, monthlyAssessment, type MonthlyAssessment } from './app/groups';
import { KVS, PROPERTY_KEY, asStored } from './app/model';
import { hasPeopleInProperty } from './app/people';
import { searchJql } from './backend/jira';
import { saveRecord } from './backend/records';
import { loadAllGroups, scoreAndSave } from './backend/groups';
import { runPrivacyCycle } from './backend/privacy';
import { loadProfile } from './backend/store';
import { HEARTBEAT_KEY, type Heartbeat } from './phase0';

export async function runCheck(now: string): Promise<{ groups: number; newly: string[]; logged: boolean }> {
  const { profile } = await loadProfile();
  const groups = await loadAllGroups(undefined, 'app');
  const scored = [];
  for (const [rootCause, members] of groups) {
    try {
      const r = await scoreAndSave(rootCause, members, profile, now, 'scheduled_check');
      if (r.record) scored.push({ record: r.record, newly: r.newly });
    } catch (e) {
      console.error(`cairn-daily-check: could not score ${rootCause}`, e instanceof Error ? e.message : e);
    }
  }
  const month = monthKey(now, profile.timeZone);
  const existing = (await kvs.get(KVS.assessment(month))) as MonthlyAssessment | undefined;
  let logged = false;
  if (!existing) {
    await kvs.set(KVS.assessment(month), monthlyAssessment(scored, now, profile.timeZone, 'scheduled_check') as never);
    logged = true;
  }
  return { groups: scored.length, newly: scored.filter((s) => s.newly).map((s) => s.record.rootCause), logged };
}

/** One-off migration, safe to repeat: move account IDs from `cairn` properties into KVS people:{issueId}. */
export async function movePeopleOutOfProperties(): Promise<string> {
  const issues = await searchJql('cairnVersion = 1', ['summary'], { properties: [PROPERTY_KEY], limit: 1000, as: 'app' });
  let moved = 0;
  for (const i of issues) {
    const property = asStored(i.properties?.[PROPERTY_KEY]);
    if (!property || !hasPeopleInProperty(property)) continue;
    const r = await saveRecord(i.key, i.id, property, { replacePeople: false, as: 'app' });
    if (r.ok) moved += 1;
  }
  return `account IDs moved out of ${moved} of ${issues.length} issue properties`;
}

export const dailyCheck = async (): Promise<void> => {
  const now = new Date().toISOString();
  const previous = (await kvs.get(HEARTBEAT_KEY)) as Heartbeat | undefined;
  let summary = '';
  try {
    const r = await runCheck(now);
    summary = `${r.groups} groups scored${r.newly.length ? `, newly meeting the recurring-incident rule: ${r.newly.join(', ')}` : ''}${r.logged ? ', monthly log written' : ''}`;
  } catch (e) {
    summary = `failed: ${e instanceof Error ? e.message : String(e)}`;
    console.error('cairn-daily-check failed', summary);
  }
  try {
    summary += `; ${await movePeopleOutOfProperties()}`;
  } catch (e) {
    summary += '; moving account IDs failed, retried tomorrow';
    console.error('cairn people migration failed', e instanceof Error ? e.message : e);
  }
  try {
    summary += `; ${await runPrivacyCycle(now)}`;
  } catch (e) {
    summary += '; privacy report failed, retried tomorrow';
    console.error('cairn privacy report failed', e instanceof Error ? e.message : e);
  }
  const next: Heartbeat = { lastRunAt: now, runCount: (previous?.runCount ?? 0) + 1, summary };
  await kvs.set(HEARTBEAT_KEY, next as never);
  console.log(`cairn-daily-check ran: ${now} (run ${next.runCount}): ${summary}`);
};
