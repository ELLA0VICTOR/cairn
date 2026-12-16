// Developer check (not part of the app): compares every DORA and NIS2 line in
// docs/LEGAL-TEXT.md with the official English Official Journal text,
// fetched from the EU Publications Office (Cellar), which serves the same
// documents as EUR-Lex. Exit code 1 if any line differs.
//
// Run: npm run check:legal
// Normalised before comparing: whitespace, curly quotes, dashes, HTML entities, spaces inside footnote markers.
// Wording, numbers and punctuation must match exactly.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = {
  '2024/1772': 'https://publications.europa.eu/resource/celex/32024R1772',
  '2025/301': 'https://publications.europa.eu/resource/celex/32025R0301',
  '2024/2690': 'https://publications.europa.eu/resource/celex/32024R2690',
  '2022/2555': 'https://publications.europa.eu/resource/celex/32022L2555',
};

const decode = (s) =>
  s
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

const norm = (s) =>
  decode(s)
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/ | | /g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\( (\d+) \)/g, '($1)') // footnote markers: "( 10 )" in the HTML, "(10)" in print
    .trim();

const fetchOfficial = async (url) => {
  const res = await fetch(url, {
    headers: { Accept: 'application/xhtml+xml', 'Accept-Language': 'eng' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return norm((await res.text()).replace(/<[^>]*>/g, ' '));
};

const texts = {};
for (const [reg, url] of Object.entries(SOURCES)) {
  texts[reg] = await fetchOfficial(url);
  console.log(`Fetched ${reg}: ${texts[reg].length} characters (${url})`);
}

const md = readFileSync(join(root, 'docs', 'LEGAL-TEXT.md'), 'utf8').split(/\r?\n/);
let current = null;
let checked = 0;
let differ = 0;
md.forEach((raw, i) => {
  if (raw.startsWith('## Regulation (EU) 2024/1772')) current = '2024/1772';
  else if (raw.startsWith('## Regulation (EU) 2025/301')) current = '2025/301';
  else if (raw.startsWith('## Commission Implementing Regulation (EU) 2024/2690')) current = '2024/2690';
  else if (raw.startsWith('## Directive (EU) 2022/2555')) current = '2022/2555';
  // Our own note under each heading ("Copied on ...") is not law text.
  if (!current || !raw.trim() || raw.startsWith('#') || raw.startsWith('---') || raw.startsWith('Copied on ')) return;
  checked++;
  const line = norm(raw);
  const hay = texts[current];
  if (hay.includes(line)) return;
  differ++;
  let lo = 0;
  let hi = line.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (hay.includes(line.slice(0, mid))) lo = mid;
    else hi = mid - 1;
  }
  const at = hay.indexOf(line.slice(0, lo));
  console.log(`\nDIFFERS docs/LEGAL-TEXT.md:${i + 1} (${current}), first ${lo}/${line.length} chars match`);
  console.log(`  ours:     ...${line.slice(Math.max(0, lo - 40), lo + 80)}`);
  console.log(`  official: ...${at >= 0 ? hay.slice(at + Math.max(0, lo - 40), at + lo + 80) : '(not found)'}`);
});

console.log(`\nChecked ${checked} DORA and NIS2 lines: ${checked - differ} match the Official Journal exactly, ${differ} differ.`);
process.exit(differ ? 1 : 0);
