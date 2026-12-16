import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE } from '../model';
import { DateTime } from 'luxon';
import { MAX_HOLIDAYS, cleanHolidays, profileOrDefault, validateHolidays, validateProfile } from '../profile';

describe('entity profile (SPEC 6.1, 8.1)', () => {
  it('nothing saved: the SPEC defaults, flagged as not saved (banner shows)', () => {
    expect(profileOrDefault(undefined)).toEqual({ profile: DEFAULT_PROFILE, saved: false });
    expect(DEFAULT_PROFILE).toMatchObject({ memberState: 'DE', timeZone: 'Europe/Berlin', entityType: 'payment_institution' });
  });
  it('a valid profile is accepted and flags default to false', () => {
    const r = validateProfile({ memberState: 'fr', timeZone: 'Europe/Paris', entityType: 'credit_institution', isMicroenterprise: true });
    expect(r.errors).toEqual({});
    expect(r.profile).toEqual({
      memberState: 'FR', timeZone: 'Europe/Paris', entityType: 'credit_institution', isMicroenterprise: true,
      isNis2EssentialOrImportant: false, authorityDisappliedWeekendRule: false, isArt16_1Entity: false,
    });
  });
  it('rejects an unknown Member State, time zone and entity type', () => {
    const r = validateProfile({ memberState: 'UK', timeZone: 'Mars/Olympus', entityType: 'bank' });
    expect(r.profile).toBeUndefined();
    expect(Object.keys(r.errors).sort()).toEqual(['entityType', 'memberState', 'timeZone']);
  });
  it('a stored profile that no longer validates falls back to the defaults', () => {
    expect(profileOrDefault({ memberState: 'XX' }).saved).toBe(false);
  });
  it('holidays keep only ISO dates', () => {
    expect(cleanHolidays(['2026-12-25', '25/12/2026', 7, '2026-12-26'])).toEqual(['2026-12-25', '2026-12-26']);
    expect(cleanHolidays(undefined)).toEqual([]);
  });
});

describe('bank holidays (2025/301 Art. 5(4), Our reading R-09)', () => {
  it('keeps real dates, sorted, without duplicates', () => {
    expect(validateHolidays(['2026-12-26', '2026-12-25', '2026-12-25'])).toEqual({ holidays: ['2026-12-25', '2026-12-26'] });
    expect(validateHolidays([])).toEqual({ holidays: [] });
  });
  it('refuses dates that do not exist or are not YYYY-MM-DD', () => {
    expect(validateHolidays(['2026-02-30']).error).toContain('2026-02-30');
    expect(validateHolidays(['25.12.2026']).error).toContain('25.12.2026');
    expect(validateHolidays([20261225]).error).toBeDefined();
    expect(validateHolidays('2026-12-25').error).toBeDefined();
  });
  it(`refuses more than ${MAX_HOLIDAYS} dates`, () => {
    const many = Array.from({ length: MAX_HOLIDAYS + 1 }, (_, i) => DateTime.fromISO('2026-01-01').plus({ days: i }).toISODate()!);
    expect(validateHolidays(many).error).toContain(String(MAX_HOLIDAYS));
  });
});
