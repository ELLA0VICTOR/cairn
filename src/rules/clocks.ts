// Reporting clocks under Commission Delegated Regulation (EU) 2025/301, Art 5.
// Pure: `now` and the holiday list are passed in. All calendar maths runs in
// the entity's time zone (profile.timeZone), never the machine's.
//
// Cairn never submits anything to a regulator. "Submitted" times are what a
// person records with "Mark as submitted" (SPEC 7.4).
import { DateTime } from 'luxon';
import {
  FINAL_MONTHS, INITIAL_HOURS_AFTER_AWARENESS, INITIAL_HOURS_AFTER_CLASSIFICATION, INTERMEDIATE_HOURS,
  LATE_CLASSIFICATION_AFTER_HOURS, LATE_INITIAL_HOURS, NO_SHIFT_ENTITY_TYPES, WARNING_LEAD_MINUTES,
  WEEKEND_SHIFT_HOUR,
} from './dora';
import { parseISO } from './incident';
import type { ISO, Profile } from './types';

export interface ClockInput {
  awareAt?: ISO; // for a recurring group: group.awareAt (READING R-07)
  classifiedAt?: ISO; // when a person pressed "Confirm classification"
  initialSubmittedAt?: ISO;
  intermediateSubmittedAt?: ISO[]; // first = intermediate report, later = updated intermediate reports
  finalSubmittedAt?: ISO;
}

export type ClockStatus = 'not_started' | 'pending' | 'due_soon' | 'overdue' | 'submitted';

export interface Clock {
  kind: 'initial' | 'intermediate' | 'final';
  status: ClockStatus;
  basis?: string; // article the due time comes from, e.g. "Art. 5(2)"
  rawDue?: ISO; // before the Art 5(4) shift, in the entity's zone
  due?: ISO; // after any Art 5(4) shift, in the entity's zone
  shifted: boolean;
  submittedAt?: ISO;
  notes: string[];
}

export interface Clocks {
  initial: Clock;
  intermediate: Clock;
  final: Clock;
  readings: string[];
}

export const LATE_NOTICE_TEXT =
  "If you can't submit in time, inform the competent authority before the deadline and give the reasons.";
export const UPDATED_INTERMEDIATE_TEXT =
  'Updated intermediate report due without undue delay, and in any case when regular activities have been recovered.';

/**
 * Art 5(5) and 5(6): no weekend or holiday shift for the initial notification and the intermediate report.
 * The final report always keeps the Art 5(4) shift.
 */
export const shiftDisappliedForInitialAndIntermediate = (p: Profile): boolean =>
  (NO_SHIFT_ENTITY_TYPES.value as readonly string[]).includes(p.entityType) ||
  p.isNis2EssentialOrImportant ||
  p.authorityDisappliedWeekendRule;

const isNonWorkingDay = (d: DateTime, holidays: Set<string>): boolean =>
  d.weekday === 6 || d.weekday === 7 || holidays.has(d.toISODate()!);

/**
 * Art 5(4): a time limit on a weekend day or bank holiday moves to noon of the next working day.
 * READING: R-09 (evaluated in the entity's time zone; noon = 12:00 local; a working day is Monday to
 * Friday and not on the holiday list kept in Settings for profile.memberState).
 */
export function applyWeekendRule(due: DateTime, holidays: Set<string>): { due: DateTime; shifted: boolean } {
  if (!isNonWorkingDay(due, holidays)) return { due, shifted: false };
  let day = due.startOf('day').plus({ days: 1 });
  while (isNonWorkingDay(day, holidays)) day = day.plus({ days: 1 });
  return { due: day.set({ hour: WEEKEND_SHIFT_HOUR.value, minute: 0, second: 0, millisecond: 0 }), shifted: true };
}

const statusFor = (due: DateTime, submittedAt: ISO | undefined, now: DateTime): ClockStatus => {
  if (submittedAt) return 'submitted';
  if (now.toMillis() > due.toMillis()) return 'overdue';
  // READING: R-13 (the warning lead time is a product choice, not law).
  if (now.toMillis() >= due.minus({ minutes: WARNING_LEAD_MINUTES }).toMillis()) return 'due_soon';
  return 'pending';
};

const finish = (
  kind: Clock['kind'], basis: string, raw: DateTime, allowShift: boolean, holidays: Set<string>,
  submittedAt: ISO | undefined, now: DateTime, notes: string[],
): Clock => {
  const { due, shifted } = allowShift ? applyWeekendRule(raw, holidays) : { due: raw, shifted: false };
  const status = statusFor(due, submittedAt, now);
  const allNotes = [...notes];
  if (shifted) allNotes.push(`Falls on a weekend day or bank holiday, so it moves to noon of the next working day (Art. 5(4)).`);
  if (!allowShift && kind !== 'final' && (raw.weekday >= 6 || holidays.has(raw.toISODate()!))) {
    allNotes.push('No weekend or holiday extension for your entity (Art. 5(5) or 5(6)).');
  }
  if (status === 'due_soon' || status === 'overdue') allNotes.push(`${LATE_NOTICE_TEXT} (Art. 5(3))`);
  return { kind, status, basis, rawDue: raw.toISO()!, due: due.toISO()!, shifted, submittedAt, notes: allNotes };
};

const notStarted = (kind: Clock['kind'], note: string): Clock => ({ kind, status: 'not_started', shifted: false, notes: [note] });

export function computeClocks(input: ClockInput, profile: Profile, holidayList: string[], nowISO: ISO): Clocks {
  const zone = profile.timeZone;
  const holidays = new Set(holidayList);
  const now = parseISO(nowISO)!.setZone(zone);
  const aware = parseISO(input.awareAt)?.setZone(zone);
  const classified = parseISO(input.classifiedAt)?.setZone(zone);
  const allowShiftEarly = !shiftDisappliedForInitialAndIntermediate(profile);
  const readings = new Set<string>(['R-09', 'R-13', 'R-16']);

  // ---- initial notification ----
  let initial: Clock;
  if (!aware || !classified) {
    initial = notStarted('initial', 'Starts when a person confirms the classification as major.');
  } else {
    const awareCap = aware.plus({ hours: INITIAL_HOURS_AFTER_AWARENESS.value });
    const lateFrom = aware.plus({ hours: LATE_CLASSIFICATION_AFTER_HOURS.value });
    // READING: R-12 (classified exactly 24 hours after awareness still counts as "within 24 hours").
    readings.add('R-12');
    if (classified.toMillis() <= lateFrom.toMillis()) {
      // Art 5(1)(a): within four hours of classification and no later than 24 hours from awareness.
      const fourAfter = classified.plus({ hours: INITIAL_HOURS_AFTER_CLASSIFICATION.value });
      const raw = fourAfter.toMillis() <= awareCap.toMillis() ? fourAfter : awareCap;
      initial = finish('initial', 'Art. 5(1)(a)', raw, allowShiftEarly, holidays, input.initialSubmittedAt, now, [
        raw === awareCap
          ? 'The 24-hour limit from awareness comes before 4 hours after classification.'
          : 'Four hours after classification.',
      ]);
    } else {
      // Art 5(2): classified as major later than 24 hours after awareness.
      const raw = classified.plus({ hours: LATE_INITIAL_HOURS.value });
      initial = finish('initial', 'Art. 5(2)', raw, allowShiftEarly, holidays, input.initialSubmittedAt, now, [
        'Classified more than 24 hours after awareness, so four hours from classification (Art. 5(2)).',
      ]);
    }
  }

  // ---- intermediate report ----
  // READING: R-16 (later clocks run from the submission times a person records, not from due times).
  const initialSent = parseISO(input.initialSubmittedAt)?.setZone(zone);
  const intermediates = (input.intermediateSubmittedAt ?? [])
    .map((s) => parseISO(s)?.setZone(zone))
    .filter((d): d is NonNullable<typeof d> => !!d)
    .sort((a, b) => a.toMillis() - b.toMillis());
  const intermediate = initialSent
    ? finish('intermediate', 'Art. 5(1)(b)', initialSent.plus({ hours: INTERMEDIATE_HOURS.value }), allowShiftEarly,
      holidays, intermediates[0]?.toISO() ?? undefined, now, [UPDATED_INTERMEDIATE_TEXT])
    : notStarted('intermediate', 'Starts when the initial notification is marked as submitted.');

  // ---- final report ----
  // READING: R-08 ("one month" = same day next month, clamped to the month's last day; e.g. 31 Jan -> 28 Feb).
  const latestIntermediate = intermediates[intermediates.length - 1];
  let final: Clock;
  if (latestIntermediate) {
    readings.add('R-08');
    final = finish('final', 'Art. 5(1)(c)', latestIntermediate.plus({ months: FINAL_MONTHS.value }), true, holidays,
      input.finalSubmittedAt, now, intermediates.length > 1
        ? ['Counted from the latest updated intermediate report.']
        : ['Counted from the intermediate report. An updated intermediate report moves this date.']);
  } else {
    final = notStarted('final', 'Starts when the intermediate report is marked as submitted.');
  }

  return { initial, intermediate, final, readings: [...readings] };
}
