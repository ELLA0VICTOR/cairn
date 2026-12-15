// Shape of the scheduled-check heartbeat in KVS. The key keeps its Phase 0 name so installs that already
// ran the check keep their history; the project page shows the last run.
export const HEARTBEAT_KEY = 'phase0:trigger-heartbeat';

export interface Heartbeat {
  lastRunAt: string; // ISO timestamp of the latest run
  runCount: number;
  summary?: string; // what the last run did, e.g. "2 groups scored, monthly log written"
}
