// Every write is read back. If the value read back is not what was written (a lost write, seen once
// in Phase 0) or the write fails, Cairn tries once more before showing an error.

export type VerifiedWrite<T> =
  | { ok: true; value: T; attempts: number }
  | { ok: false; error: string; attempts: number };

/** JSON with sorted keys, so two equal objects compare equal whatever their key order. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v);
}

export async function writeVerified<T>(
  value: T,
  write: (value: T) => Promise<void>,
  read: () => Promise<unknown>,
  attempts = 2,
): Promise<VerifiedWrite<T>> {
  const want = stableJson(value);
  let lastError = 'The value read back did not match what was saved.';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await write(value);
      const got = await read();
      if (stableJson(got) === want) return { ok: true, value, attempts: attempt };
      lastError = 'The value read back did not match what was saved.';
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
  }
  return { ok: false, error: lastError, attempts };
}
