// Phase 0 only: shared shape of the scheduled-trigger heartbeat stored in KVS.
// Replaced in Phase 3 by the real daily check (SPEC.md Section 4, item 3).
export const HEARTBEAT_KEY = 'phase0:trigger-heartbeat';

export interface Heartbeat {
  lastRunAt: string; // ISO timestamp of the latest trigger run
  runCount: number;
}
