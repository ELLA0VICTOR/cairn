import { kvs } from '@forge/kvs';
import { HEARTBEAT_KEY, Heartbeat } from './phase0';

// Scheduled trigger (interval: day). Phase 0: prove the trigger fires on a
// real install by writing a timestamp to KVS. The project page shows it.
export const dailyCheck = async (): Promise<void> => {
  const previous = (await kvs.get(HEARTBEAT_KEY)) as Heartbeat | undefined;
  const next: Heartbeat = {
    lastRunAt: new Date().toISOString(),
    runCount: (previous?.runCount ?? 0) + 1,
  };
  await kvs.set(HEARTBEAT_KEY, next);
  console.log(`cairn-daily-check ran: ${next.lastRunAt} (run ${next.runCount})`);
};
