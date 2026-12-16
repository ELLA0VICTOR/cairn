// Guards for the two rules CLAUDE.md cares about most:
// 1. every number in dora.ts quotes docs/LEGAL-TEXT.md exactly;
// 2. src/rules/ stays pure (no Forge imports, no clock reads).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_CITATIONS } from '../dora';
import { ALL_NIS2_CITATIONS } from '../nis2';

const root = join(__dirname, '..', '..', '..');
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const legalText = norm(readFileSync(join(root, 'docs', 'LEGAL-TEXT.md'), 'utf8'));

const WORDS: Record<number, string[]> = { 1: ['one'], 2: ['two', 'twice'], 4: ['four'], 12: ['noon'], 0.1: ['0,1'], 1_000_000: ['1 million'] };
const numberForms = (n: number) => [String(n), n.toLocaleString('en-US').replace(/,/g, ' '), ...(WORDS[n] ?? [])];

for (const [file, citations] of [['dora.ts', ALL_CITATIONS], ['nis2.ts', ALL_NIS2_CITATIONS]] as const)
describe(`${file} citations`, () => {
  for (const [name, c] of Object.entries(citations)) {
    it(`${c.article} (${name}): the quote appears word for word in docs/LEGAL-TEXT.md`, () => {
      expect(legalText).toContain(norm(c.quote));
    });
    if (typeof c.value === 'number') {
      it(`${c.article} (${name}): the value ${c.value} is the number written in the quote`, () => {
        expect(numberForms(c.value as number).some((form) => c.quote.includes(form))).toBe(true);
      });
    }
  }
});

describe('src/rules purity', () => {
  const dir = join(root, 'src', 'rules');
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
  for (const f of files) {
    it(`${f}: no Forge imports and no clock reads`, () => {
      const code = readFileSync(join(dir, f), 'utf8');
      expect(code).not.toMatch(/from ['"]@forge\//);
      expect(code).not.toMatch(/Date\.now\(|new Date\(|DateTime\.now\(|DateTime\.local\(\s*\)/);
    });
  }
});

describe('test environment', () => {
  it('runs in an unusual machine time zone (America/St_Johns), so passing tests prove the engine ignores it', () => {
    // St John's is UTC-2:30 in July (daylight saving). The engine must give Berlin answers anyway.
    expect(new Date('2026-07-01T12:00:00Z').getTimezoneOffset()).toBe(150);
  });
});

describe('docs/INTERPRETATIONS.md', () => {
  const doc = readFileSync(join(root, 'docs', 'INTERPRETATIONS.md'), 'utf8');
  const documented = new Set([...doc.matchAll(/^## (R-\d{2}):/gm)].map((m) => m[1]));
  const dir = join(root, 'src', 'rules');
  const used = new Set(
    readdirSync(dir).filter((f) => f.endsWith('.ts'))
      .flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/R-\d{2}/g)].map((m) => m[0])),
  );
  it('every READING id used in src/rules is documented', () => {
    expect([...used].filter((id) => !documented.has(id))).toEqual([]);
  });
  it('every documented READING is used in src/rules', () => {
    expect([...documented].filter((id) => !used.has(id))).toEqual([]);
  });
  it('every documented READING has an "App:" line for the "Our reading" note', () => {
    for (const id of documented) {
      const section = doc.split(`## ${id}:`)[1].split('\n## ')[0];
      expect(section, id).toMatch(/\*\*App:\*\* "Our reading: /);
    }
  });
});
