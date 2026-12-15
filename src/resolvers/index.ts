import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { HEARTBEAT_KEY, Heartbeat } from '../phase0';

const resolver = new Resolver();

// Phase 0: read the scheduled trigger's heartbeat so the project page can show it.
// KVS has no client-side API, so this has to go through a resolver.
resolver.define('getHeartbeat', async (): Promise<Heartbeat | null> => {
  const value = (await kvs.get(HEARTBEAT_KEY)) as Heartbeat | undefined;
  return value ?? null;
});

export const handler = resolver.getDefinitions();
