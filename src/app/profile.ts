// SPEC 6.1 / 8.1: checking an entity profile before it is saved. Pure.
import { DateTime, IANAZone } from 'luxon';
import type { Profile } from '../rules';
import { DEFAULT_PROFILE, ENTITY_TYPES, MEMBER_STATES } from './model';

export interface ProfileCheck {
  profile?: Profile;
  errors: Partial<Record<keyof Profile, string>>;
}

export function validateProfile(input: unknown): ProfileCheck {
  const p = (input ?? {}) as Partial<Record<keyof Profile, unknown>>;
  const errors: ProfileCheck['errors'] = {};
  const memberState = typeof p.memberState === 'string' ? p.memberState.toUpperCase() : '';
  if (!MEMBER_STATES.some((m) => m.code === memberState)) errors.memberState = 'Pick an EU Member State.';
  const timeZone = typeof p.timeZone === 'string' ? p.timeZone.trim() : '';
  if (!timeZone || !IANAZone.isValidZone(timeZone)) errors.timeZone = 'Use a time zone name such as Europe/Berlin.';
  const entityType = ENTITY_TYPES.find((e) => e.value === p.entityType)?.value;
  if (!entityType) errors.entityType = 'Pick an entity type.';
  const flag = (k: keyof Profile) => p[k] === true;
  if (Object.keys(errors).length > 0) return { errors };
  return {
    errors: {},
    profile: {
      memberState,
      timeZone,
      entityType: entityType!,
      isNis2EssentialOrImportant: flag('isNis2EssentialOrImportant'),
      authorityDisappliedWeekendRule: flag('authorityDisappliedWeekendRule'),
      isMicroenterprise: flag('isMicroenterprise'),
      isArt16_1Entity: flag('isArt16_1Entity'),
    },
  };
}

/** A stored profile, or the SPEC 6.1 defaults if none was saved (or it no longer validates). */
export function profileOrDefault(stored: unknown): { profile: Profile; saved: boolean } {
  if (!stored) return { profile: DEFAULT_PROFILE, saved: false };
  const check = validateProfile(stored);
  return check.profile ? { profile: check.profile, saved: true } : { profile: DEFAULT_PROFILE, saved: false };
}

/** Holidays are ISO dates (YYYY-MM-DD). Anything else is ignored. */
export const cleanHolidays = (stored: unknown): string[] =>
  Array.isArray(stored) ? stored.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];

export const MAX_HOLIDAYS = 200;

export interface HolidayCheck {
  holidays?: string[];
  error?: string;
}

/**
 * The entity's bank holidays for 2025/301 Art. 5(4) (Our reading R-09: Cairn ships no official calendar).
 * Real calendar dates only, YYYY-MM-DD, no duplicates, sorted.
 */
export function validateHolidays(input: unknown): HolidayCheck {
  if (!Array.isArray(input)) return { error: 'Send a list of dates.' };
  const bad = input.filter((d) => typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d) || !DateTime.fromISO(d).isValid);
  if (bad.length) return { error: `Not a calendar date: ${bad.map(String).join(', ')}. Use dates like 2026-12-25.` };
  const holidays = [...new Set(input as string[])].sort();
  if (holidays.length > MAX_HOLIDAYS) return { error: `At most ${MAX_HOLIDAYS} dates. Remove past years first.` };
  return { holidays };
}
