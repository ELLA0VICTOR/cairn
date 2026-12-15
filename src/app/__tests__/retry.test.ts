import { describe, expect, it } from 'vitest';
import { stableJson, writeVerified } from '../retry';

/** A fake store that loses the first `lose` writes, like the lost write seen in Phase 0. */
function fakeStore(lose = 0, failFirstWrite = false) {
  let stored: unknown;
  let writes = 0;
  return {
    write: async (v: unknown) => {
      writes++;
      if (failFirstWrite && writes === 1) throw new Error('HTTP 500');
      if (writes > lose) stored = v;
    },
    read: async () => stored,
    get writes() { return writes; },
  };
}

describe('every write is read back, with one automatic retry', () => {
  it('first write sticks: one attempt', async () => {
    const s = fakeStore();
    expect(await writeVerified({ a: 1 }, s.write, s.read)).toEqual({ ok: true, value: { a: 1 }, attempts: 1 });
  });
  it('first write lost: the retry saves it', async () => {
    const s = fakeStore(1);
    const r = await writeVerified({ a: 1 }, s.write, s.read);
    expect(r).toMatchObject({ ok: true, attempts: 2 });
    expect(s.writes).toBe(2);
  });
  it('first write fails with an error: the retry saves it', async () => {
    const s = fakeStore(0, true);
    expect(await writeVerified({ a: 1 }, s.write, s.read)).toMatchObject({ ok: true, attempts: 2 });
  });
  it('lost twice: an error, no third try', async () => {
    const s = fakeStore(5);
    const r = await writeVerified({ a: 1 }, s.write, s.read);
    expect(r).toMatchObject({ ok: false, attempts: 2 });
    expect(s.writes).toBe(2);
  });
  it('key order does not matter when comparing', () => {
    expect(stableJson({ b: 1, a: { d: 2, c: 3 } })).toBe(stableJson({ a: { c: 3, d: 2 }, b: 1 }));
  });
});
