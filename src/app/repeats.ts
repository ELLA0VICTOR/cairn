// "Likely repeats" (SPEC 9): a deterministic suggestion, never a decision.
// Cairn only suggests incidents that may share a root cause; a person decides by linking them to one
// Problem (READING R-03). Pure: no Forge imports, no clock reads.
import { DateTime } from 'luxon';
import { RECURRING_WINDOW_MONTHS } from '../rules';
import type { ISO } from '../rules';

export interface RepeatSource {
  key: string;
  summary: string;
  description: string; // plain text
  services: string[]; // affected services, else components
  occurredAt?: ISO; // the Cairn occurrence date, else detection, else Jira's created date
  rootCause?: string;
}

export interface RepeatCandidate {
  key: string;
  summary: string;
  occurredAt?: ISO;
  rootCause?: string;
  sameServices: string[];
  sharedWords: string[];
  score: number; // Jaccard overlap of the word sets, 0..1
  /** Within 6 months of this incident, so it could count with it under Art. 8(2)(a). */
  withinWindow: boolean;
  reason: string;
}

export const MAX_REPEATS = 5;
/** How far back or forward the search reaches. Wider than the Art. 8(2) window, so near misses show as "outside". */
export const SEARCH_MONTHS = 12;
/** Without a shared service, at least this many shared words make a candidate. */
export const MIN_SHARED_WORDS = 3;

const STOP_WORDS = new Set((
  'a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it ' +
  'its not of on or our out over she so some than that the their them then there these they this those to under up ' +
  'was we were what when where which while who why will with would you your after again all also any because before ' +
  'being both during each few more most no nor only other own same should such too very via per about above below ' +
  'between off once just now new one two get got issue incident ticket problem please hi hello thanks team'
).split(' '));

/** Lower-cased words of 3+ letters or digits, without stop words. */
export function words(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/** The note the demo loader adds to every demo description; it must not make demo incidents look alike. */
export const DEMO_NOTE = /Cairn demo data\. Jira's created date cannot be backdated[^)]*\)\.?/g;

const wordSet = (s: RepeatSource) => new Set(words(`${s.summary} ${s.description.replace(DEMO_NOTE, ' ')}`));

const parse = (iso?: ISO) => {
  if (!iso) return undefined;
  const d = DateTime.fromISO(iso, { setZone: true });
  return d.isValid ? d : undefined;
};

/** Within `months` calendar months of each other, either way (end-of-month clamped, as in READING R-02). */
export function withinMonths(a: ISO | undefined, b: ISO | undefined, months: number): boolean | undefined {
  const da = parse(a);
  const db = parse(b);
  if (!da || !db) return undefined;
  const [early, late] = da.toMillis() <= db.toMillis() ? [da, db] : [db, da];
  return early.plus({ months }).toMillis() >= late.toMillis();
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function findLikelyRepeats(current: RepeatSource, others: RepeatSource[], max = MAX_REPEATS): RepeatCandidate[] {
  const mine = wordSet(current);
  const out: RepeatCandidate[] = [];
  for (const o of others) {
    if (o.key === current.key) continue;
    // Too far apart to matter, even as a near miss.
    if (withinMonths(current.occurredAt, o.occurredAt, SEARCH_MONTHS) === false) continue;
    const theirs = wordSet(o);
    const shared = [...mine].filter((w) => theirs.has(w));
    const union = new Set([...mine, ...theirs]).size;
    const score = union ? shared.length / union : 0;
    const sameServices = current.services.filter((s) => o.services.some((t) => sameName(s, t)));
    if (sameServices.length === 0 && shared.length < MIN_SHARED_WORDS) continue;
    const withinWindow = withinMonths(current.occurredAt, o.occurredAt, RECURRING_WINDOW_MONTHS.value) ?? true;
    const parts = [
      ...(sameServices.length ? [`same service: ${sameServices.join(', ')}`] : []),
      `${shared.length} shared word${shared.length === 1 ? '' : 's'}`,
      ...(withinWindow ? [] : ['more than 6 months apart (Art. 8(2)(a))']),
    ];
    out.push({
      key: o.key, summary: o.summary, occurredAt: o.occurredAt, rootCause: o.rootCause,
      sameServices, sharedWords: shared, score, withinWindow, reason: parts.join('; '),
    });
  }
  return out
    .sort((a, b) =>
      (b.sameServices.length > 0 ? 1 : 0) - (a.sameServices.length > 0 ? 1 : 0)
      || b.score - a.score
      || (parse(b.occurredAt)?.toMillis() ?? 0) - (parse(a.occurredAt)?.toMillis() ?? 0)
      || a.key.localeCompare(b.key))
    .slice(0, max);
}

/** "Recurring: <service> <common words>" (SPEC 9), at most 255 characters (Jira's summary limit). */
export function suggestProblemSummary(selected: RepeatSource[]): string {
  if (selected.length === 0) return 'Recurring incident';
  const [first, ...rest] = selected;
  const service = first.services.find((s) => rest.every((r) => r.services.some((t) => sameName(s, t))));
  const restWords = rest.map((r) => new Set(words(r.summary)));
  const seen = new Set<string>();
  const common = words(first.summary).filter((w) => {
    if (seen.has(w) || restWords.some((set) => !set.has(w))) return false;
    seen.add(w);
    return true;
  }).filter((w) => !service || !words(service).includes(w)).slice(0, 6);
  const body = [service, ...common].filter(Boolean).join(' ') || first.summary;
  return `Recurring: ${body}`.slice(0, 255);
}

/** Plain text from an Atlassian Document Format value (Jira descriptions), or a string as is. */
export function adfToText(node: unknown): string {
  if (typeof node === 'string') return node;
  if (!node || typeof node !== 'object') return '';
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (typeof n.text === 'string') return n.text;
  const inner = (n.content ?? []).map(adfToText).filter(Boolean);
  const block = ['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock', 'tableCell', 'tableHeader'].includes(n.type ?? '');
  return inner.join(block ? ' ' : n.type === 'doc' ? '\n' : ' ').replace(/\s+/g, ' ').trim();
}

/** The ADF a new Problem gets as its description. */
export function problemDescription(incidentKeys: string[]): unknown {
  return {
    type: 'doc', version: 1,
    content: [
      { type: 'paragraph', content: [{ type: 'text', text:
        `Created with Cairn to group incidents that a person judged to share a root cause: ${incidentKeys.join(', ')}.` }] },
      { type: 'paragraph', content: [{ type: 'text', text:
        'Under DORA Art. 8(2) (Delegated Regulation 2024/1772), recurring incidents with the same apparent root cause may together count as one major incident. Cairn checks this group; a person confirms any classification.' }] },
    ],
  };
}
