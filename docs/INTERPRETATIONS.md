# Cairn's readings of the law

Cairn applies the text of Commission Delegated Regulations (EU) 2024/1772 and 2025/301 (DORA), and of Commission Implementing Regulation (EU) 2024/2690 and Directive (EU) 2022/2555 Art. 23 (NIS2), as quoted in [LEGAL-TEXT.md](LEGAL-TEXT.md). Where the text leaves a choice open, Cairn makes one. Each choice is listed here, marked in the code with `// READING: R-xx`, and shown in the app with an "Our reading" tag. These are our interpretations, not the law, and not legal advice. Check them with your compliance team.

Each entry gives the words of the law, what Cairn does, why, and the one line the app shows.

---

## R-01: Counting "two or more of the other materiality thresholds"
- **Law:** 2024/1772 Art. 8(1)(b): "two or more of the other materiality thresholds referred to in Articles 9(1) to (6) are met."
- **Cairn:** counts one threshold per criterion: 9(1), 9(2), 9(3), 9(4), 9(5)(a) and 9(6). That makes six countable thresholds besides 9(5)(b), which Art. 8(1)(a) handles on its own. Two conditions inside the same criterion (for example 9(3)(a) and 9(3)(b)) count once.
- **Why:** Art. 9 defines one "materiality threshold" per criterion, each "met where any of the following conditions are fulfilled". The lettered points are conditions of one threshold, not separate thresholds.
- **App:** "Our reading: each criterion in Art. 9(1) to 9(6) counts once, whichever of its conditions is met."

## R-02: "At least twice within 6 months"
- **Law:** 2024/1772 Art. 8(2)(a): "they have occurred at least twice within 6 months;"
- **Cairn:** the earliest and latest occurrence in the group are at most 6 calendar months apart. Months are counted in the entity's time zone and clamped to the end of the month (31 Aug + 6 months = 28 Feb). Exactly 6 months apart counts as within. If the group spans longer, Cairn tests the newest qualifying window (members within 6 months of the latest one) and lists the members that dropped out.
- **Why:** the text sets no reference date. Measuring between the members themselves follows the words "occurred ... within 6 months". The newest window matches the monthly duty to assess recurrence as it happens.
- **App:** "Our reading: the first and last incident must be no more than 6 calendar months apart."

## R-03: "Same apparent root cause"
- **Law:** 2024/1772 Art. 8(2)(b): "they have the same apparent root cause as referred to in Article 20, first subparagraph, point (b) of Regulation (EU) 2022/2554;"
- **Cairn:** incidents have the same apparent root cause when a person has linked them to the same Problem work item. Cairn suggests likely repeats (same service, similar wording) but never decides the root cause itself.
- **Why:** root cause is a judgement for the people who investigated the incident. The Problem link records who decided it and when.
- **App:** "Our reading: incidents share a root cause when a person links them to the same Problem."

## R-04: How Cairn adds up a group ("How Cairn adds these up")
- **Law:** 2024/1772 Art. 8(2)(c): "they collectively fulfil the criteria for being considered a major incident set out in paragraph 1."
- **Cairn:**
  - **Critical services (Art. 6):** affected if any member affected them.
  - **Clients, counterparts, transactions (number and value):** summed across members, then compared with the largest denominator among members (clients using the service, counterparts, daily average number or value). A person can replace a sum with a de-duplicated figure, because the same client may appear in several incidents.
  - **Relevant clients, reputational impact, data losses (a) and (b):** met if met for any member.
  - **Duration:** the sum of member durations, compared with 24 hours. **Downtime on services supporting critical or important functions:** the sum, compared with 2 hours.
  - **Member States:** the union of all members' lists, two or more.
  - **Economic impact:** the sum of all members' Art. 7 totals, compared with EUR 100 000.
  - **NIS2 (2024/2690 Art. 4(c)):** only Art. 3(1)(a) counts there, so Cairn adds up the members' direct financial losses and compares the sum with the Art. 3(1)(a) limit.
- **Why:** the Regulation does not say how to combine the criteria. Summing measures the combined impact, which is what "collectively" points to. The largest denominator keeps percentages conservative. Yes/no criteria cannot be summed, so any member counts.
- **App:** "Our reading: numbers are added up across the incidents; yes/no answers count if true for any incident."

## R-05: Which date places an incident in the window
- **Law:** 2024/1772 Art. 3(1) (duration measured "from the moment the incident occurs", or from detection when that is unknown).
- **Cairn:** uses the occurrence time, or the detection time if the occurrence time is not known.
- **Why:** mirrors the fallback the Regulation itself uses for measuring duration.
- **App:** "Our reading: an incident's date is when it occurred, or when it was detected if that is unknown."

## R-06: A member whose own classification is incomplete
- **Law:** 2024/1772 Art. 8(2): "Recurring incidents that individually are not considered a major incident ..."
- **Cairn:** an incident whose own verdict is "not enough data" stays in the group and is flagged. An incident that is major on its own is always excluded and reported by itself.
- **Why:** an incident not shown to be major has not been "considered a major incident". Leaving it out would hide recurrence until every form is complete. The flag makes the gap visible.
- **App:** "Our reading: an incident with missing data stays in the group until it is shown to be major on its own."

## R-07: When a firm "becomes aware" of a recurring group
- **Law:** 2025/301 Art. 5(1)(a), 5(2): times run from when the firm "has become aware of the ICT-related incident" and from classification.
- **Cairn:** for a recurring group, awareness is the first moment Cairn's scheduled check, or a person, found the group meeting Art. 8(2). Because the check is monthly, classification usually comes more than 24 hours later, so Art. 5(2) applies: the initial notification is due 4 hours after classification.
- **Why:** the recurring incident as one major incident only exists once the pattern is recognised. Before that, the firm is aware of the separate incidents, not of the recurring one.
- **App:** "Our reading: for a group, awareness starts when the group was first found to meet the recurring-incident rule (DORA Art. 8(2) or NIS2 Art. 4)."

## R-08: "One month" for the final report
- **Law:** 2025/301 Art. 5(1)(c): "no later than one month after ... the latest updated intermediate report."
- **Cairn:** the same date and time one calendar month later, clamped to the last day of the month (31 Jan becomes 28 Feb, or 29 Feb in a leap year). The Art. 5(4) weekend shift then applies.
- **Why:** this is the usual reading of a calendar month. Clamping avoids rolling into the following month.
- **App:** "Our reading: one month means the same day next month, or the month's last day if shorter."

## R-09: Weekends, bank holidays and "noon of the next working day"
- **Law:** 2025/301 Art. 5(4): a time limit on "a weekend day or a bank holiday in the Member State of the reporting financial entity" may be met "by noon of the next working day".
- **Cairn:** checks the due time in the entity's time zone (Settings). A working day is Monday to Friday and not on the holiday list kept in Settings for the entity's Member State. Noon is 12:00 local time. Only a time limit that falls on a weekend day or holiday moves; a time limit on a working day never moves.
- **Why:** the Regulation refers to the Member State's calendar, so local time and local holidays apply. Cairn does not ship an official holiday calendar; the list is the entity's responsibility.
- **App:** "Our reading: weekends and holidays are judged in your time zone, using your holiday list."

## R-10: Incidents and downtime that have not ended yet
- **Law:** 2024/1772 Art. 3(1): "Where financial entities do not yet know when the incident will be resolved ... they shall apply estimates."
- **Cairn:** an unresolved incident (or downtime that has not ended) is measured up to the current time, and the result is marked as an estimate.
- **Why:** "up to now" is the smallest estimate that is certainly reached. It can only grow.
- **App:** "Our reading: an ongoing incident is measured up to now, and shown as an estimate."

## R-11: Missing data
- **Law:** 2024/1772 Art. 1(5), 3(1), 7(3) and 9(1) allow or require estimates when actual figures cannot be determined.
- **Cairn:** never guesses a missing input. A threshold whose input is missing is "unknown". The verdict is "not enough data" whenever the unknowns could still change it, and the app lists the inputs that would settle it. For a group, a partial sum that already exceeds a threshold proves it is met; a partial sum below it leaves it unknown.
- **Why:** the Regulation asks the firm to estimate, not the tool. Cairn shows what is missing so a person can enter an estimate and mark it as one.
- **App:** "Our reading: Cairn never fills in missing figures; it tells you which ones it needs."

## R-12: Classified exactly 24 hours after awareness
- **Law:** 2025/301 Art. 5(1)(a) ("no later than 24 hours from the moment the financial entity has become aware") and Art. 5(2) ("has not classified ... as major within 24 hours").
- **Cairn:** classification at exactly 24 hours counts as "within 24 hours", so Art. 5(1)(a) applies, and the initial notification is due at that same moment.
- **Why:** "within" a period includes its end point. Art. 5(2) applies only when classification comes later.
- **App:** "Our reading: classification at exactly 24 hours counts as within 24 hours."

## R-13: The warning before a deadline (product choice)
- **Law:** 2025/301 Art. 5(3): a firm that cannot meet a time limit "shall inform the competent authority ... no later than the respective time limits".
- **Cairn:** from 60 minutes before each deadline, Cairn shows: "If you can't submit in time, inform the competent authority before the deadline and give the reasons." The 60 minutes is a product choice, not law.
- **Why:** the duty applies before the deadline, so the reminder has to come before it.
- **App:** "Our reading: the one-hour warning is Cairn's choice; the law only says before the deadline."

## R-14: Judgement questions are a person's answers
- **Law:** for example 2024/1772 Art. 1(3) (relevance of clients), Art. 2 (reputational impact, with Art. 2(2) on visibility), Art. 6 (criticality of services) and Art. 9(5)(a) (adverse impact on business objectives).
- **Cairn:** records these as yes/no answers from a person, with who answered and when. It does not assess them itself.
- **Why:** these criteria need knowledge of the business that a tool does not have.
- **App:** "Our reading: questions that need business judgement are answered by you."

## R-15: Downtime counts only on critical or important functions
- **Law:** 2024/1772 Art. 9(3)(b): "the service downtime is longer than 2 hours for ICT services that support critical or important functions." Art. 3(2): downtime is measured from unavailability to restoration, or from detection if the start is unknown.
- **Cairn:** counts downtime only when a person marks the service as supporting critical or important functions. It measures between the downtime start and end that the person enters. If the start is unknown, the person enters the detection time, as Art. 3(2) says; Cairn does not substitute it automatically.
- **Why:** whether a service supports critical or important functions is the firm's own classification. Keeping the start time a person's entry avoids mixing up incident detection and downtime detection.
- **App:** "Our reading: only downtime on services you mark as supporting critical or important functions counts."

## R-16: Later clocks run from what was actually submitted
- **Law:** 2025/301 Art. 5(1)(b) ("from the submission of the initial notification") and 5(1)(c) ("after ... the submission of the intermediate report").
- **Cairn:** the intermediate and final report deadlines run from the submission times a person records with "Mark as submitted", not from the earlier due times. Cairn never submits anything to a regulator.
- **Why:** the Regulation counts from submission.
- **App:** "Our reading: each deadline counts from when you marked the previous report as sent."

## R-17: When a NIS2 entity "becomes aware" of a significant incident
- **Law:** Directive 2022/2555 Art. 23(4)(a) and (b): "within 24 hours of becoming aware of the significant incident" and "within 72 hours of becoming aware of the significant incident". Recital 31 of 2024/2690: an entity is aware "after having a reasonable degree of certainty that a significant incident has occurred".
- **Cairn:** the early warning and the incident notification run from the moment a person confirms the incident as significant in Cairn. Cairn does not back-date the confirmation. If the entity became aware earlier, the earlier time is the one that counts, and the person should report by it.
- **Why:** the reasonable degree of certainty is a person's judgement, and Cairn starts no clock without a person pressing Confirm.
- **App:** "Our reading: the NIS2 deadlines run from when a person confirmed the incident as significant."

## R-18: Scheduled interruptions and planned maintenance
- **Law:** 2024/2690 Art. 3(2): "Incidents that affect the availability of the service shall not be considered significant ... where they are caused by scheduled interruptions or planned maintenance ..."
- **Cairn:** asks a person whether the incident was caused by a scheduled interruption or planned maintenance. If yes, it is not significant. If a criterion is met and the question is unanswered, the verdict is "not enough data".
- **Why:** only the entity knows whether an interruption was scheduled. Cairn applies the exclusion to the whole incident, as the person answers it; if only part of the impact was scheduled, the person should answer no and enter only the unscheduled impact.
- **App:** "Our reading: you decide whether an interruption was scheduled or planned maintenance (Art. 3(2))."

## R-19: Providers of more than one type, and trust service providers
- **Law:** 2024/2690 Art. 3(1)(g): "one or more of the criteria laid down in Articles 5 to 14 are met." Directive 2022/2555 Art. 23(4), second subparagraph: "By way of derogation from the first subparagraph, point (b), a trust service provider shall, with regard to significant incidents that have an impact on the provision of its trust services, notify the CSIRT or, where applicable, the competent authority, without undue delay and in any event within 24 hours of becoming aware of the significant incident."
- **Cairn:** checks the criteria of every provider type chosen in the entity profile. When trust services are among them, the incident notification is due within 24 hours for every incident.
- **Why:** Cairn does not know which of the entity's services an incident hit; checking all chosen types and using the shorter deadline never misses a duty. A person can still decide that a criterion does not apply to the service concerned.
- **App:** "Our reading: Cairn checks every provider type in your profile, and uses 24 hours for the notification if trust services are among them."

## R-20: "More than one hour" periods and the calendar week
- **Law:** 2024/2690 Arts. 5(b), 6(b), 7(b), 8(b), 9(b), 10(b) ("for a period of more than one hour") and 14(b) ("for more than one hour, in a calendar week"). Recital 35 describes how durations are measured.
- **Cairn:** the person enters the length of each period in minutes; Cairn compares it strictly with 60 minutes. For Art. 14(b), the person enters the total unavailable time in the calendar week concerned.
- **Why:** Cairn has no monitoring data, so it cannot measure response times or availability itself.
- **App:** "Our reading: you enter how long each period lasted; for trust services, the total within one calendar week."
