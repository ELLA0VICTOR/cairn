// What a person can do to one incident's stored record: confirm the verdict, withdraw it, and
// record when each report was sent. Pure: the caller passes `now` and the account id.
// Cairn suggests, a person decides: nothing here runs unless a person pressed the button.
import type { ISO, Regime, VerdictKind } from '../rules';
import type { StoredClassification } from './model';

/**
 * What a person decides and records, for one incident (the issue property) or for a recurring group
 * (KVS groups:{rootCause}). The same rules apply to both.
 */
export interface Decision {
  awareAt?: ISO;
  verdict?: VerdictKind;
  cairnVerdict?: VerdictKind;
  overrideReason?: string;
  classifiedAt?: ISO;
  classifiedBy?: string;
  initialSubmittedAt?: ISO;
  intermediateSubmittedAt?: ISO[];
  finalSubmittedAt?: ISO;
  initialMarkedAt?: ISO;
  intermediateMarkedAt?: ISO[];
  finalMarkedAt?: ISO;
  /** The rules the confirmation was made under; missing = DORA. A confirmation under other rules no longer counts. */
  regime?: Regime;
}

export type ActionResult<T extends Decision = StoredClassification> =
  | { ok: true; value: T; changed: boolean } | { ok: false; error: string };

export type ReportKind = 'initial' | 'intermediate' | 'final';

/** A person's own verdict when it differs from Cairn's. The reason is required. */
export interface Override {
  verdict: 'major' | 'not_major';
  reason?: string;
}

export const MAX_REASON_LENGTH = 1000;

const hasSubmissions = (s: Decision) =>
  !!s.initialSubmittedAt || (s.intermediateSubmittedAt?.length ?? 0) > 0 || !!s.finalSubmittedAt;

const withoutUndefined = <T extends Decision>(s: T): T =>
  Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as unknown as T;

/**
 * Confirm a verdict. `expected` is Cairn's verdict as the page showed it; without `override` the person
 * agrees with it. With `override` the person picks the other verdict and must say why. Clocks follow the
 * confirmed verdict. Confirming the same verdict again keeps the original time, so no clock restarts.
 */
export function confirmVerdict<T extends Decision = StoredClassification>(
  stored: T | undefined, current: { verdict: VerdictKind; regime?: Regime }, expected: VerdictKind, accountId: string, now: ISO,
  override?: Override,
): ActionResult<T> {
  if (!stored) return { ok: false, error: 'Save the incident inputs first.' };
  if (current.verdict !== expected) {
    return { ok: false, error: 'The verdict changed since this page loaded. Check it again, then confirm.' };
  }
  if (current.verdict === 'insufficient') {
    return { ok: false, error: 'Cairn needs more data before the verdict can be confirmed. Fill in the inputs it lists.' };
  }
  const chosen: VerdictKind = override?.verdict ?? expected;
  if (chosen !== 'major' && chosen !== 'not_major') return { ok: false, error: 'Unknown verdict.' };
  const against = chosen !== current.verdict;
  const reason = override?.reason?.trim() ?? '';
  if (against && !reason) return { ok: false, error: "Write why you disagree with Cairn's reading. The reason is required." };
  if (reason.length > MAX_REASON_LENGTH) return { ok: false, error: `Keep the reason under ${MAX_REASON_LENGTH} characters.` };

  const nis2 = current.regime === 'nis2';
  const sameRules = (stored.regime ?? 'dora') === (current.regime ?? 'dora');
  if (!sameRules && hasSubmissions(stored)) {
    return { ok: false, error: 'Reports are marked as sent under the other rules. Undo those marks before confirming under these rules.' };
  }
  const same = sameRules && stored.verdict === chosen && !!stored.classifiedAt;
  const storedCairn = stored.cairnVerdict ?? stored.verdict;
  if (same && storedCairn === current.verdict && (stored.overrideReason ?? '') === (against ? reason : '')) {
    return { ok: true, value: stored, changed: false };
  }
  // NIS2 deadlines run from the confirmation (READING R-17), so only DORA needs the awareness time here.
  if (chosen === 'major' && !nis2 && !stored.awareAt) {
    return { ok: false, error: 'Add when you became aware of the incident. The reporting clock needs it (Art. 5(1)(a)).' };
  }
  if (chosen !== 'major' && hasSubmissions(stored)) {
    return { ok: false, error: 'Reports are marked as sent for this incident. Undo those marks before confirming a different verdict.' };
  }
  return {
    ok: true,
    changed: true,
    value: withoutUndefined({
      ...stored,
      verdict: chosen,
      cairnVerdict: current.verdict,
      overrideReason: against ? reason : undefined,
      classifiedAt: same ? stored.classifiedAt : now,
      classifiedBy: accountId,
      regime: nis2 ? 'nis2' : undefined,
    }),
  };
}

export function withdrawConfirmation<T extends Decision = StoredClassification>(stored: T | undefined): ActionResult<T> {
  if (!stored?.verdict) return { ok: false, error: 'There is no confirmed verdict to withdraw.' };
  if (hasSubmissions(stored)) return { ok: false, error: 'Undo the "sent" marks on the reports first.' };
  const { verdict: _v, classifiedAt: _a, classifiedBy: _b, cairnVerdict: _c, overrideReason: _r, regime: _g, ...rest } = stored;
  return { ok: true, changed: true, value: rest as T };
}

/** Times are typed to the minute, so lower limits compare at the start of their minute. */
const minuteOf = (iso: ISO) => Math.floor(Date.parse(iso) / 60000) * 60000;

/**
 * Record that a report was sent. `sentAt` is the time the person enters (default: now). It may be earlier
 * than now, never later, and never before the classification or the previous report. The next deadline
 * runs from `sentAt`; the click time is kept as well.
 */
export function markSubmitted<T extends Decision = StoredClassification>(
  stored: T | undefined, kind: ReportKind, now: ISO, sentAt: ISO = now,
): ActionResult<T> {
  if (!stored || stored.verdict !== 'major' || !stored.classifiedAt) {
    return { ok: false, error: 'Reports can be marked as sent only after a person confirms the incident as major.' };
  }
  const sent = Date.parse(sentAt);
  if (Number.isNaN(sent)) return { ok: false, error: 'Enter the date and time the report was sent.' };
  if (sent > Date.parse(now)) return { ok: false, error: 'The sent time cannot be in the future.' };
  if (sent < minuteOf(stored.classifiedAt)) {
    return { ok: false, error: 'The sent time cannot be before the classification was confirmed.' };
  }
  const intermediates = stored.intermediateSubmittedAt ?? [];
  const notBefore = (previous: ISO, what: string): ActionResult<T> | null =>
    sent < minuteOf(previous) ? { ok: false, error: `The sent time cannot be before the ${what}.` } : null;

  if (kind === 'initial') {
    if (stored.initialSubmittedAt) return { ok: false, error: 'The initial notification is already marked as sent.' };
    return { ok: true, changed: true, value: { ...stored, initialSubmittedAt: sentAt, initialMarkedAt: now } };
  }
  if (kind === 'intermediate') {
    if (!stored.initialSubmittedAt) return { ok: false, error: 'Mark the initial notification as sent first.' };
    if (stored.finalSubmittedAt) return { ok: false, error: 'The final report is already marked as sent.' };
    const previous = intermediates[intermediates.length - 1];
    const bad = previous ? notBefore(previous, 'previous intermediate report') : notBefore(stored.initialSubmittedAt, 'initial notification');
    if (bad) return bad;
    return {
      ok: true, changed: true,
      value: {
        ...stored,
        intermediateSubmittedAt: [...intermediates, sentAt],
        intermediateMarkedAt: [...(stored.intermediateMarkedAt ?? []), now],
      },
    };
  }
  if (intermediates.length === 0) return { ok: false, error: 'Mark the intermediate report as sent first.' };
  if (stored.finalSubmittedAt) return { ok: false, error: 'The final report is already marked as sent.' };
  const bad = notBefore(intermediates[intermediates.length - 1], 'latest intermediate report');
  if (bad) return bad;
  return { ok: true, changed: true, value: { ...stored, finalSubmittedAt: sentAt, finalMarkedAt: now } };
}

/** Undo the latest "sent" mark of a kind, only if no later report depends on it. */
export function undoSubmitted<T extends Decision = StoredClassification>(stored: T | undefined, kind: ReportKind): ActionResult<T> {
  if (!stored) return { ok: false, error: 'Nothing to undo.' };
  const intermediates = stored.intermediateSubmittedAt ?? [];
  if (kind === 'final') {
    if (!stored.finalSubmittedAt) return { ok: false, error: 'The final report is not marked as sent.' };
    const { finalSubmittedAt: _f, finalMarkedAt: _m, ...rest } = stored;
    return { ok: true, changed: true, value: rest as T };
  }
  if (kind === 'intermediate') {
    if (intermediates.length === 0) return { ok: false, error: 'No intermediate report is marked as sent.' };
    if (stored.finalSubmittedAt) return { ok: false, error: 'Undo the final report first.' };
    const rest = intermediates.slice(0, -1);
    const marks = (stored.intermediateMarkedAt ?? []).slice(0, rest.length);
    const { intermediateSubmittedAt: _i, intermediateMarkedAt: _m, ...others } = stored;
    return {
      ok: true, changed: true,
      value: (rest.length > 0
        ? { ...others, intermediateSubmittedAt: rest, ...(marks.length > 0 ? { intermediateMarkedAt: marks } : {}) }
        : others) as T,
    };
  }
  if (!stored.initialSubmittedAt) return { ok: false, error: 'The initial notification is not marked as sent.' };
  if (intermediates.length > 0) return { ok: false, error: 'Undo the intermediate report first.' };
  const { initialSubmittedAt: _s, initialMarkedAt: _m, ...rest } = stored;
  return { ok: true, changed: true, value: rest as T };
}
