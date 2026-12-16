// Account closure (Atlassian user privacy guide): Cairn stores account IDs only to show who confirmed or
// changed something. When Atlassian reports an account as closed, every stored copy of that ID is removed.
// Pure: no Forge imports, no clock reads.
import type { AuditEntry, StoredClassification } from './model';

/** KVS `accounts:{accountId}`: where an account ID is stored, so it can be found and erased. */
export interface AccountIndex {
  accountId: string;
  updatedAt: string; // when Cairn last stored this ID (sent as updatedAt in the report)
  issues: string[]; // work items whose `cairn` property may hold it
}

/** The cycle the privacy guide gives by default ("every 7 days"). */
export const REPORT_CYCLE_DAYS = 7;

export const isReportable = (accountId: string | undefined): accountId is string =>
  !!accountId && accountId !== 'unknown' && /^[A-Za-z0-9:_-]{1,128}$/.test(accountId);

export function noteAccount(previous: AccountIndex | undefined, accountId: string, now: string, issueKey?: string): AccountIndex {
  const issues = new Set(previous?.issues ?? []);
  if (issueKey) issues.add(issueKey);
  return { accountId, updatedAt: now, issues: [...issues].sort() };
}

/** The issue property without the closed account's ID; `changed` says whether anything was removed. */
export function eraseFromClassification(s: StoredClassification, accountId: string): { value: StoredClassification; changed: boolean } {
  const value = { ...s };
  let changed = false;
  if (value.classifiedBy === accountId) { delete value.classifiedBy; changed = true; }
  if (value.updatedBy === accountId) { delete value.updatedBy; changed = true; }
  return { value, changed };
}

export function eraseFromAudit(e: AuditEntry, accountId: string): { value: AuditEntry; changed: boolean } {
  return e.by === accountId ? { value: { ...e, by: '' }, changed: true } : { value: e, changed: false };
}

/** Profile, space settings and the demo record keep the ID in one field each. */
export function eraseField<T extends object>(v: T, field: keyof T, accountId: string): { value: T; changed: boolean } {
  if ((v as Record<string, unknown>)[field as string] !== accountId) return { value: v, changed: false };
  const value = { ...v };
  delete (value as Record<string, unknown>)[field as string];
  return { value, changed: true };
}

export const reportDue = (lastRunAt: string | undefined, now: string) =>
  !lastRunAt || Date.parse(now) - Date.parse(lastRunAt) >= REPORT_CYCLE_DAYS * 24 * 3600 * 1000;
