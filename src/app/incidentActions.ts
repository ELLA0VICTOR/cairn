// What a person can do to one incident's stored record: confirm the verdict, withdraw it, and
// record when each report was sent. Pure: the caller passes `now` and the account id.
// Cairn suggests, a person decides: nothing here runs unless a person pressed the button.
import type { ISO, Verdict, VerdictKind } from '../rules';
import type { StoredClassification } from './model';

export type ActionResult = { ok: true; value: StoredClassification; changed: boolean } | { ok: false; error: string };

export type ReportKind = 'initial' | 'intermediate' | 'final';

const hasSubmissions = (s: StoredClassification) =>
  !!s.initialSubmittedAt || (s.intermediateSubmittedAt?.length ?? 0) > 0 || !!s.finalSubmittedAt;

export function confirmVerdict(
  stored: StoredClassification | undefined, current: Verdict, expected: VerdictKind, accountId: string, now: ISO,
): ActionResult {
  if (!stored) return { ok: false, error: 'Save the incident inputs first.' };
  if (current.verdict !== expected) {
    return { ok: false, error: 'The verdict changed since this page loaded. Check it again, then confirm.' };
  }
  if (current.verdict === 'insufficient') {
    return { ok: false, error: 'Cairn needs more data before the verdict can be confirmed. Fill in the inputs it lists.' };
  }
  if (stored.verdict === expected && stored.classifiedAt) return { ok: true, value: stored, changed: false };
  if (expected === 'major' && !stored.awareAt) {
    return { ok: false, error: 'Add when you became aware of the incident. The reporting clock needs it (Art. 5(1)(a)).' };
  }
  if (expected !== 'major' && hasSubmissions(stored)) {
    return { ok: false, error: 'Reports are marked as sent for this incident. Undo those marks before confirming a different verdict.' };
  }
  return { ok: true, changed: true, value: { ...stored, verdict: expected, classifiedAt: now, classifiedBy: accountId } };
}

export function withdrawConfirmation(stored: StoredClassification | undefined): ActionResult {
  if (!stored?.verdict) return { ok: false, error: 'There is no confirmed verdict to withdraw.' };
  if (hasSubmissions(stored)) return { ok: false, error: 'Undo the "sent" marks on the reports first.' };
  const { verdict: _v, classifiedAt: _a, classifiedBy: _b, ...rest } = stored;
  return { ok: true, changed: true, value: rest };
}

const after = (a: ISO | undefined, b: ISO) => !a || Date.parse(b) >= Date.parse(a);

export function markSubmitted(stored: StoredClassification | undefined, kind: ReportKind, now: ISO): ActionResult {
  if (!stored || stored.verdict !== 'major' || !stored.classifiedAt) {
    return { ok: false, error: 'Reports can be marked as sent only after a person confirms the incident as major.' };
  }
  const intermediates = stored.intermediateSubmittedAt ?? [];
  if (kind === 'initial') {
    if (stored.initialSubmittedAt) return { ok: false, error: 'The initial notification is already marked as sent.' };
    return { ok: true, changed: true, value: { ...stored, initialSubmittedAt: now } };
  }
  if (kind === 'intermediate') {
    if (!stored.initialSubmittedAt) return { ok: false, error: 'Mark the initial notification as sent first.' };
    if (stored.finalSubmittedAt) return { ok: false, error: 'The final report is already marked as sent.' };
    if (!after(intermediates[intermediates.length - 1] ?? stored.initialSubmittedAt, now)) {
      return { ok: false, error: 'This time is before the previous report.' };
    }
    return { ok: true, changed: true, value: { ...stored, intermediateSubmittedAt: [...intermediates, now] } };
  }
  if (intermediates.length === 0) return { ok: false, error: 'Mark the intermediate report as sent first.' };
  if (stored.finalSubmittedAt) return { ok: false, error: 'The final report is already marked as sent.' };
  return { ok: true, changed: true, value: { ...stored, finalSubmittedAt: now } };
}

/** Undo the latest "sent" mark of a kind, only if no later report depends on it. */
export function undoSubmitted(stored: StoredClassification | undefined, kind: ReportKind): ActionResult {
  if (!stored) return { ok: false, error: 'Nothing to undo.' };
  const intermediates = stored.intermediateSubmittedAt ?? [];
  if (kind === 'final') {
    if (!stored.finalSubmittedAt) return { ok: false, error: 'The final report is not marked as sent.' };
    const { finalSubmittedAt: _f, ...rest } = stored;
    return { ok: true, changed: true, value: rest };
  }
  if (kind === 'intermediate') {
    if (intermediates.length === 0) return { ok: false, error: 'No intermediate report is marked as sent.' };
    if (stored.finalSubmittedAt) return { ok: false, error: 'Undo the final report first.' };
    const rest = intermediates.slice(0, -1);
    const { intermediateSubmittedAt: _i, ...others } = stored;
    return { ok: true, changed: true, value: rest.length > 0 ? { ...others, intermediateSubmittedAt: rest } : others };
  }
  if (!stored.initialSubmittedAt) return { ok: false, error: 'The initial notification is not marked as sent.' };
  if (intermediates.length > 0) return { ok: false, error: 'Undo the intermediate report first.' };
  const { initialSubmittedAt: _s, ...rest } = stored;
  return { ok: true, changed: true, value: rest };
}
