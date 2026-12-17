// "Our reading" notes shown in the UI. Each text must match the **App:** line of the same R-id in
// docs/INTERPRETATIONS.md (checked by src/app/__tests__/readings.test.ts).

export const READING_TEXT: Record<string, string> = {
  'R-01': 'Our reading: each criterion in Art. 9(1) to 9(6) counts once, whichever of its conditions is met.',
  'R-02': 'Our reading: the first and last incident must be no more than 6 calendar months apart.',
  'R-03': 'Our reading: incidents share a root cause when a person links them to the same Problem.',
  'R-04': 'Our reading: numbers are added up across the incidents; yes/no answers count if true for any incident.',
  'R-05': "Our reading: an incident's date is when it occurred, or when it was detected if that is unknown.",
  'R-06': 'Our reading: an incident with missing data stays in the group until it is shown to be major on its own.',
  'R-07': 'Our reading: for a group, awareness starts when the group was first found to meet the recurring-incident rule (DORA Art. 8(2) or NIS2 Art. 4).',
  'R-08': "Our reading: one month means the same day next month, or the month's last day if shorter.",
  'R-09': 'Our reading: weekends and holidays are judged in your time zone, using your holiday list.',
  'R-10': 'Our reading: an ongoing incident is measured up to now, and shown as an estimate.',
  'R-11': 'Our reading: Cairn never fills in missing figures; it tells you which ones it needs.',
  'R-12': 'Our reading: classification at exactly 24 hours counts as within 24 hours.',
  'R-13': 'Our reading: the one-hour warning is Cairn\'s choice; the law only says before the deadline.',
  'R-14': 'Our reading: questions that need business judgement are answered by you.',
  'R-15': 'Our reading: only downtime on services you mark as supporting critical or important functions counts.',
  'R-16': 'Our reading: each deadline counts from when you marked the previous report as sent.',
  'R-17': 'Our reading: the NIS2 deadlines run from when a person confirmed the incident as significant.',
  'R-18': 'Our reading: you decide whether an interruption was scheduled or planned maintenance (Art. 3(2)).',
  'R-19': 'Our reading: Cairn checks every provider type in your profile, and uses 24 hours for the notification if trust services are among them.',
  'R-20': 'Our reading: you enter how long each period lasted; for trust services, the total within one calendar week.',
};

export interface ReadingNote {
  id: string;
  text: string;
}

/** Unique, sorted reading notes for a list of R-ids. Unknown ids are skipped. */
export function readingNotes(ids: Iterable<string>): ReadingNote[] {
  return [...new Set(ids)]
    .filter((id) => READING_TEXT[id])
    .sort()
    .map((id) => ({ id, text: READING_TEXT[id] }));
}
