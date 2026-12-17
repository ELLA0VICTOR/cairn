# Cairn: build spec

Codegeist 2026 entry. Category: Apps for Specialized Industries (finance). Bonus prize target: Best Agents (Rovo).
Deadline: Tue 22 Dec 2026, 20:00 UTC (21:00 WAT). Our own submit target: 22 Dec, 18:00 WAT.
Builder: Claude Code in Victor's repo, working phase by phase with review gates (see CLAUDE.md).

Notation: **[LAW]** = taken word for word from docs/LEGAL-TEXT.md. **[READING]** = our interpretation of the law, which the app must show to the user as an interpretation, never as fact. **[VERIFY]** = a platform or product fact to confirm in Phase 0 before relying on it.

---

## 1. The pitch in one paragraph

Under DORA, EU financial firms must report major ICT incidents to their regulator, with the first notice due within hours. Most tools judge each incident on its own. But DORA also says that small incidents with the same root cause, repeated within 6 months, can together count as one major incident (Regulation 2024/1772, Art. 8(2)), and firms must check for this every month. Nobody does that check by hand well, and none of the Jira Service Management apps we found do it at all. Cairn reads the incidents already in JSM, groups the repeats, applies the legal test with every step shown, opens one Problem that links them, and starts the reporting clocks the moment a person confirms the classification.

Video hook: "These three outages were each too small to report. Together, the law says they were one major incident, and the first notice was due four hours after you decided so."

## 2. Who it is for

- **Primary user:** the incident manager or ICT risk officer at an EU financial entity (bank, payment institution, investment firm, insurer) running incidents in JSM.
- **Secondary:** the compliance team that answers the regulator. They need the record of the monthly check and who decided what.
- **Not for:** microenterprises and the Art. 16(1) DORA entities. Art. 8(2) does not apply to them **[LAW]**, and Cairn says so instead of hiding it.

## 3. How it maps to the five judging criteria

| Criterion | What makes it a 4 or 5 | Where it lives |
|---|---|---|
| Technological implementation (tie-break first) | Real rules engine with unit tests from the legal text, real JQL over real issues, scheduled monthly check, real Problem creation and issue links, no hardcoded demo path | Sections 6 to 9 |
| Design | One coherent flow: incident panel, project page, clocks, empty and no-permission states, Atlassian UI Kit look | Sections 10 and 11 |
| Potential impact | A specific legal duty, a named audience, deadlines measured in hours | Sections 1 and 2 |
| Innovation | First JSM app to apply the Art. 8(2) recurring rule, with the decision record kept on the work items | Section 7 |
| Presentation | Under 5 minutes, the three-outages story end to end on a clean site | Section 15 |

Theme fit ("Build with context"): Cairn uses the context already in Jira: linked work items (incidents and the Problem), people (who classified, who confirmed), and decisions (each classification is stored with who, when, and the reasons). That decision record is the core of the product, not decoration.

## 4. Product surface

1. **Incident panel** (`jira:issuePanel`) on every work item in a JSM incident space:
   - DORA classification form, pre-filled from the issue where possible.
   - Verdict: "Major incident", "Not major on its own", or "Not enough data", with each threshold shown as met / not met / unknown and the article it comes from.
   - Repeats: likely related incidents from the last 6 months, the group it belongs to, and a button to link them under one Problem.
   - Clocks, if this incident or its group is classified as major.
2. **Cairn project page** (`jira:projectPage`):
   - Groups of linked incidents with the collective verdict for each.
   - The monthly assessment log ("Assessed on 1 Dec 2026 by the scheduled check: 2 groups reviewed, 1 meets Art. 8(2)").
   - The classify-and-start-clocks action for a group.
   - Settings: entity profile (Section 8.1) including DORA or NIS2, holidays.
   - Demo controls (admin only): Load demo scenario / Remove demo data.
3. **Scheduled check** (`scheduledTrigger`, daily): re-scores every group, writes the monthly log entry on the first run of each calendar month, and flags groups that newly meet the test.
4. **Rovo agent** (`rovo:agent` with `action` modules), optional at runtime: finds likely repeats, explains a verdict in plain words, and drafts the narrative for an initial notification. It never decides the classification. The engine decides and a person confirms.
5. **NIS2 rule pack** (Section 7.5). Briefly cut in Phase 4, then reinstated by Victor in full: Implementing Regulation 2024/2690 Arts. 3, 4 and 5 to 14, and the Directive 2022/2555 Art. 23(4) deadlines. The entity profile picks DORA or NIS2 (Directive recital 28: DORA applies instead of NIS2 to financial entities).

## 5. Forge architecture

- Runtime: Forge, Node.js runtime, TypeScript.
- UI: UI Kit (`@forge/react`) for the panel and project page. It gives the native Atlassian look the Design criterion rewards. Custom UI only if a UI Kit component is missing, and only with a note in the gate report.
- Backend: `@forge/resolver` functions, `@forge/api` (`requestJira` with `route`), Forge KVS (`@forge/kvs`) for app data.
- Modules (manifest sketch, exact keys to confirm against current Forge docs **[VERIFY]**):
  - `jira:issuePanel` key `cairn-incident-panel`
  - `jira:projectPage` key `cairn-project-page`
  - `scheduledTrigger` key `cairn-daily-check`, interval `day` **[VERIFY available intervals]**
  - `jira:entityProperty` key `cairn-classification-index`, indexing selected fields of the issue property so JQL can filter, e.g. `issue.property[cairn].rootCause = "RCR-12"` **[VERIFY syntax]**
  - `rovo:agent` key `cairn-analyst` plus `action` modules `find-likely-repeats`, `explain-verdict`, `draft-initial-notification` **[VERIFY module names in current Rovo docs]**
  - `function` and `resolver` entries for each
- Scopes (minimum): `read:jira-work`, `write:jira-work`, `storage:app`. Add `read:jira-user` only if display names are needed and not returned already. No egress to outside hosts: Cairn makes no external calls at all. That keeps the security review simple and the "Runs on Atlassian" story clean.
- Data placement:
  - Per incident: issue property `cairn` (JSON, Section 6.2), with no account IDs (Phase 4). The data travels with the work item and is visible to JQL through the entity property index (aliases `cairnRootCause`, and `cairnVersion` added in Phase 4).
  - App-wide: KVS keys `profile`, `holidays`, `settings:{projectId}` (incident work types chosen for a space; added in Phase 2), `groups:{groupId}`, `assessments:{yyyy-mm}`, `demo:created` (list of demo issue keys), `audit:{id}`, `accounts:{accountId}` (where each stored account ID appears, for account-closure erasure; added in Phase 3), `privacy:lastRun`, `people:{issueId}` (Phase 4: the account IDs of a classification, `classifiedBy` and `updatedBy`, kept out of the issue property so it holds no personal data; merged in on read, moved out of older properties on read and by the daily check). Forge KVS keys may contain only letters, digits, spaces and `: . _ - #` (no `/`); confirmed in Phase 0.

## 6. Data model

### 6.1 Entity profile (KVS `profile`)
```
memberState: string            // e.g. "DE"; used for holidays and the 5(4) shift
timeZone: string               // IANA, e.g. "Europe/Berlin"; all deadline maths in this zone
entityType: "credit_institution" | "ccp" | "trading_venue" | "payment_institution" | "investment_firm" | "insurer" | "other"
isNis2EssentialOrImportant: boolean   // 2025/301 Art 5(5)
authorityDisappliedWeekendRule: boolean // 2025/301 Art 5(6)
isMicroenterprise: boolean     // Art 8(2) does not apply
isArt16_1Entity: boolean       // Art 8(2) does not apply
regime?: "dora" | "nis2"       // missing = DORA (Phase 4: replaces nis2Enabled; recital 28 makes it one or the other)
nis2ProviderTypes?: ("dns" | "tld" | "cloud" | "data_centre" | "cdn" | "managed_service" | "marketplace" | "search_engine" | "social_network" | "trust")[]
nis2AnnualTurnoverEUR?: number // for the 5% test; missing = the 5% test is unknown
```
Defaults for a fresh install: memberState "DE", timeZone "Europe/Berlin", entityType "payment_institution", all flags false. The project page shows a banner until an admin saves the profile once.

### 6.2 Incident classification (issue property `cairn`)
```
version: 1
occurredAt?: ISO   detectedAt?: ISO   awareAt?: ISO   resolvedAt?: ISO
downtimeStart?: ISO   downtimeEnd?: ISO   downtimeOnCriticalService: boolean
critical: { a: boolean, b: boolean, c: boolean }                 // Art 6
clientsAffected?: number   clientsTotalForService?: number
counterpartiesAffected?: number   counterpartiesTotalForService?: number
transactionsAffected?: number   transactionsDailyAvg?: number
transactionValueAffectedEUR?: number   transactionValueDailyAvgEUR?: number
relevantClientsAffected: boolean                                   // Art 9(1)(f)
reputational: { media: boolean, complaints: boolean, regulatory: boolean, clientLoss: boolean } // Art 2(1)
memberStatesImpacted: string[]                                     // Art 4 / 9(4)
dataLoss: { adverseCIAImpact: boolean, maliciousAccess: boolean }  // Art 9(5)(a), (b)
economic: { a..h: number }                                         // Art 7(1), EUR, summed per 7(4)
estimated: string[]           // names of fields that are estimates (Art 1(5), 3(1), 7(3) allow estimates)
rootCause?: string            // key of the linked Problem, e.g. "RCR-12"; the grouping key
nis2?: { directLossEUR?: number, tradeSecrets: boolean, death: boolean, health: boolean }
classifiedBy?: accountId   classifiedAt?: ISO   verdict?: "major" | "not_major" | "insufficient"
// Added in Phase 2:
initialSubmittedAt?: ISO   intermediateSubmittedAt?: ISO[]   finalSubmittedAt?: ISO   // single-incident clocks ("Mark as sent")
fromJira?: string[]           // fields pre-filled from Jira and not changed by a person since
// Added after the Phase 2 review:
cairnVerdict?: 'major'|'not_major'|'insufficient'  // Cairn's verdict when a person confirmed; differs from `verdict` on an override
overrideReason?: string       // required when the confirmed verdict differs from Cairn's; shown as "Confirmed by [name] against Cairn's reading: [reason]"
initialMarkedAt?: ISO   intermediateMarkedAt?: ISO[]   finalMarkedAt?: ISO   // when "Mark as sent" was pressed; *SubmittedAt is the entered sent time (default now, never future, never before classification) and the clocks run from it
updatedAt?: ISO   updatedBy?: accountId
// Phase 4: classifiedBy and updatedBy are stored in KVS people:{issueId}, not in the property.
```
Phase 4: a space admin can delete Cairn's data from one work item (panel, audited; refused while the incident is in a group).
Incident work types (Phase 2): an admin picks them per space in Settings. Default: any work type whose name contains "incident", except names containing "post-incident" (the Forge demo site has "[System] Post-incident review"). Jira's "[System] " name prefix is ignored when looking up the Problem work type.
Pre-fill: `occurredAt` and `awareAt` default to the issue `created`; `resolvedAt` to `resolutiondate`. Affected service from the JSM "Affected services" field if present **[VERIFY field id]**, otherwise components. Every pre-filled value is editable and marked "from Jira".

### 6.3 Group (KVS `groups:{rootCause}`)
```
rootCause: string (Problem key)   members: issueKey[]   lastScoredAt: ISO
collective: Verdict               // engine output, Section 7.3
status: "watching" | "meets_8_2" | "classified_major" | "dismissed"
awareAt?: ISO                     // [READING] first scheduled or manual check that found it meets 8(2)
classifiedAt?: ISO  classifiedBy?: accountId
initialSubmittedAt?: ISO   intermediateSubmittedAt: ISO[]   finalSubmittedAt?: ISO
```
As built in Phase 4: the group record also holds `verdict`, `cairnVerdict`, `overrideReason` and the `*MarkedAt` fields, with the same confirm, override, withdraw and "Mark as sent" rules as a single incident (Section 6.2). Confirm and clocks are on the project page group card (EDIT_ISSUES in the space); the panel shows the group verdict and clock status read only. Confirming a group as major with no `awareAt` yet sets it to that moment (R-07). `status` is the engine status (`meets_8_2`, `not_major`, `insufficient`, `not_recurring`, `not_applicable`); a person's decision survives re-scoring. `classifiedBy` is erased on account closure.
Holidays (KVS `holidays`): a sorted list of YYYY-MM-DD dates, edited by a Jira admin under the entity profile, audited.

## 7. Rules engine (pure TypeScript, no Forge imports)

Folder `src/rules/`. Pure functions only, so they run under Vitest with no Forge mocks. Every threshold constant lives in `src/rules/dora.ts` with a comment quoting the line from docs/LEGAL-TEXT.md.

### 7.1 Per-incident thresholds (Art 9) **[LAW]**
- 9(1) met if any: clientsAffected / clientsTotalForService > 10%; clientsAffected > 100 000; counterparties > 30%; transactions > 10% of daily average number; transaction value > 10% of daily average value; relevantClientsAffected.
- 9(2) met if any of reputational.media, complaints, regulatory, clientLoss.
- 9(3) met if duration > 24 h, or downtime > 2 h on a service supporting critical or important functions. Duration runs from occurredAt (else detectedAt) to resolvedAt (Art 3(1)). If unresolved, use now and mark the result as an estimate.
- 9(4) met if memberStatesImpacted.length >= 2.
- 9(5)(a) met if dataLoss.adverseCIAImpact. 9(5)(b) met if dataLoss.maliciousAccess.
- 9(6) met if sum(economic.a..h) > 100 000.
- All comparisons are strict "higher than / longer than / exceed". Exactly 10% is NOT met. Exactly 100 000 is NOT met.
- Each result is `met | not_met | unknown` (unknown when an input is missing). The UI shows which inputs would settle an unknown.

### 7.2 Major incident (Art 8(1)) **[LAW]**
`major = criticalServicesAffected && (t9_5b || countMet(other thresholds) >= 2)`, where criticalServicesAffected = critical.a || b || c.
**[READING]** "the other materiality thresholds referred to in Articles 9(1) to (6)" is counted per criterion: 9(1), 9(2), 9(3), 9(4), 9(5)(a), 9(6), so six countable thresholds besides 9(5)(b). Show this reading in the UI.
If any threshold is unknown and the known ones are not enough to decide, the verdict is `insufficient`, listing the missing inputs. Never guess.

### 7.3 Recurring incidents (Art 8(2)) **[LAW]**
A set S of incidents is one major incident when all of these hold:
1. Every member is individually not major under 8(1).
2. |S| >= 2 and all occurred within 6 months. **[READING]** The earliest and latest occurredAt are no more than 6 calendar months apart (date-fns `addMonths`, end-of-month clamped).
3. Same apparent root cause: same `rootCause` value (linked to the same Problem). **[READING]** A person decides the root cause by linking. Cairn only suggests.
4. Collectively they meet 8(1). **[READING]** How the inputs combine, shown on screen as "How Cairn adds these up":
   - critical services: true if any member affected critical services.
   - clients, counterparties, transactions, transaction value: summed across members and compared with the largest denominator among members. Note on screen: summing can double count the same client across incidents, so the user can override with a de-duplicated figure.
   - relevant clients, reputational, data loss (a) and (b): true if true for any member.
   - duration: sum of member durations > 24 h. Downtime on critical services: sum > 2 h.
   - member states: union of all members' lists, size >= 2.
   - economic impact: sum of all members' Art 7 totals > 100 000.
5. Not applied when profile.isMicroenterprise or profile.isArt16_1Entity. Show: "DORA Art. 8(2) does not apply to your entity type."

When the earliest member is more than 6 months older than the latest, test the newest qualifying window (the members that fall within 6 months of the latest), and say which members dropped out.

### 7.4 Reporting clocks (2025/301 Art 5) **[LAW]**
Inputs: awareAt, classifiedAt, submissions, profile.
- Initial notification due:
  - if classifiedAt <= awareAt + 24 h: `min(classifiedAt + 4 h, awareAt + 24 h)` (Art 5(1)(a));
  - else: `classifiedAt + 4 h` (Art 5(2)).
- Intermediate report due: `initialSubmittedAt + 72 h` (5(1)(b)); after each updated intermediate, a new final due date. Show the note "Updated intermediate report due without undue delay, and in any case when regular activities have been recovered."
- Final report due: latest intermediate submission + 1 calendar month (5(1)(c)). **[READING]** Clamp to end of month (31 Jan + 1 month = 28 or 29 Feb).
- Weekend and holiday shift (5(4)): if a due time falls on Saturday, Sunday, or a holiday in profile.memberState (entity time zone), it moves to 12:00 of the next working day.
  - Not applied to the initial notification or intermediate report when entityType is credit_institution, ccp or trading_venue, or isNis2EssentialOrImportant (5(5)), or authorityDisappliedWeekendRule (5(6)). The final report still shifts.
- Overdue warning (5(3)): from 1 hour before a deadline, show "If you can't submit in time, inform the competent authority before the deadline and give the reasons."
- For a recurring group: awareAt = group.awareAt. **[READING]** That is when Cairn's check, or a person, first found the group meeting 8(2). Because the check runs monthly, classification usually comes after 24 h, so 5(2) applies: 4 hours from classification. Say this on screen.
- Cairn never submits anything to a regulator. "Mark as submitted" records the time a person says they sent it.

### 7.5 NIS2 pack (CIR 2024/2690), when profile.regime is "nis2"
Code: `src/rules/nis2.ts` (constants, each quoting LEGAL-TEXT.md), `src/rules/nis2Engine.ts`, dispatch in `src/rules/regime.ts`. Verdict "major" means "significant incident" on screen.
- Art 3(1)(a): direct loss > min(500 000, 5% of nis2AnnualTurnoverEUR). Above 500 000 always met. At or below 500 000 with no turnover: **unknown** (Phase 4 correction: the earlier "not met" fixture contradicted READING R-11).
- Art 3(1)(b)-(e): trade secrets, death, health, suspectedly malicious unauthorised access (person's answers).
- Art 3(1)(g): the Arts 5 to 14 criteria of every provider type in the profile (READING R-19). No type set: unknown.
- Art 3(2): a person answers "scheduled interruption or planned maintenance?"; yes = not significant; unanswered with a criterion met = not enough data (READING R-18).
- Arts 5 to 14: every point, strict comparisons; "X % or N users, whichever is smaller" = min(X% of users in the Union, N); above N always met; otherwise needs users in the Union. Durations are entered by a person in minutes (READING R-20).
- Art 4: same grouping as 7.3 (>= 2 within 6 months, same rootCause, members significant on their own excluded), collectively meeting 3(1)(a) by summed direct loss. No microenterprise exclusion.
- Clocks (Directive Art 23(4)): early warning confirmation + 24 h; incident notification confirmation + 72 h (24 h when trust services are among the types, second subparagraph); final report one month after the notification was marked as sent; intermediate report only on request and progress report shown as notes. No weekend or holiday shift. Clocks run from the person's confirmation (READING R-17).
- Demo: the same 7 incidents carry NIS2 inputs (a cloud provider, EUR 2 000 000 turnover: limit EUR 100 000). Under NIS2 the TLS group meets Art. 4 (EUR 121 000), group B does not (EUR 17 000), incident C is significant on its own (Art. 3(1)(e)). "Fill in the demo's NIS2 values" on the profile sets that profile; a person still saves it. A confirmation records the rules it was made under; after a switch it no longer counts.

### 7.6 Tests and fixtures (must all pass before Phase 2)
File `src/rules/__tests__/`. Each test name cites the article.
- 9(1)(a): 10.00% not met; 10.01% met. 9(1)(b): 100 000 not met; 100 001 met. 9(1)(c): 30% not met; 30.1% met. 9(1)(d)/(e): 10% boundaries. 9(1)(f): flag.
- 9(3)(a): 24 h 00 m not met; 24 h 01 m met. 9(3)(b): 2 h 00 m not met; 2 h 01 m met; 3 h on a non-critical service not met.
- 9(4): one member state not met; two met.
- 9(6): 100 000 not met; 100 001 met; Art 7 lines summed.
- 8(1): no critical services + three thresholds -> not major. Critical + 9(5)(b) alone -> major. Critical + one other -> not major. Critical + two others -> major. Critical + one met + one unknown -> insufficient.
- 8(2): two incidents 6 months and 1 day apart -> not recurring. Same root cause, within window, collectively 9(3)(a) and 9(6) + critical -> major. Different root causes -> no group. A member already major on its own -> excluded from the group. Microenterprise -> not applied. Three members where the oldest falls out of the window -> evaluated on the newest two, oldest reported as dropped.
- 5(1)(a): aware Mon 09:00, classified Mon 10:00 -> due Mon 14:00. Aware Mon 09:00, classified Tue 08:00 -> due Tue 09:00 (24 h cap wins).
- 5(2): aware Mon 09:00, classified Wed 10:00 -> due Wed 14:00.
- 5(4): due Sat 03:00 for a payment institution -> Mon 12:00. Due on a listed holiday -> next working day 12:00.
- 5(5): due Sat 03:00 for a credit institution -> stays Sat 03:00 for initial and intermediate; its final report still shifts.
- 5(6): flag set -> no shift for initial and intermediate.
- 5(1)(b)/(c): intermediate = initial + 72 h; final = last intermediate + 1 month; 31 Jan -> 28 Feb (29 Feb in 2028).
- Time zone: a deadline at 23:30 UTC Friday is Saturday in Europe/Berlin and must shift.
- NIS2 (`nis2.test.ts`): loss 500 001 met, 500 000 not met; turnover 2 000 000 -> limit 100 000; loss below 500 000 with no turnover -> unknown; every Art 5 to 14 boundary; Art 3(2); Art 4 window and summed loss; Art 23(4) deadlines including the trust 24 h.

## 8. Settings and states

### 8.1 Entity profile screen
Fields from 6.1 with one line of help each, citing the article that makes the field matter. Save writes KVS and re-scores all groups.

### 8.2 Empty and edge states (each one designed, not left blank)
- Panel on a non-JSM or non-incident work item: "Cairn works on incidents in Jira Service Management spaces." No form.
- Incident with no classification yet: short explainer and "Classify this incident" button. If the user is an admin and no data exists anywhere: "Load demo scenario".
- No permission: check `GET /rest/api/3/mypermissions?permissions=EDIT_ISSUES,CREATE_ISSUES,LINK_ISSUES&issueKey=...` (issue level). Without EDIT_ISSUES the form is read-only; without CREATE_ISSUES or LINK_ISSUES the Problem button is disabled with the reason shown. A group decision needs EDIT_ISSUES on every incident in the group. The space-level answer (`projectKey=`) is not enough on its own: Jira Service Management schemes grant Edit to "Service Desk Customer - Portal Access", so a person who is only a portal customer gets "yes" for the space but "no" for the work items (found in the Phase 5 view-only check).
- Profile not saved: banner on project page and panel.
- Art 8(2) not applicable (micro / 16(1)): banner, group screens show the reason instead of verdicts.
- Rovo not available on the site: agent features hidden, nothing else changes **[VERIFY how to detect]**.
- Problem work type missing in the space: fall back to creating a Task labelled `cairn-problem`, and say so. **[VERIFY]** whether the ITSM template always has Problem.
- Problem/Incident link type missing: fall back to "Relates" and say so **[VERIFY name via GET /rest/api/3/issueLinkType]**.
- API error or rate limit: inline error with Retry; nothing half-written (create the Problem first, then links; if a link fails, show which).

## 9. Repeat detection and the one-click Problem

- Candidate search (deterministic, always on): incidents in the same space from the last 6 months that share the affected service or component, ranked by token overlap of summary and description (simple Jaccard on lower-cased words minus stop words). Top 5 shown as "Likely repeats", each with the reason ("same service: Payments API; 4 shared words").
- Confirmed group: incidents linked to the same Problem. That link is the root-cause decision **[READING, 7.3(3)]**.
- "Link under one Problem" (from the panel or project page): user ticks incidents, edits the Problem summary (pre-filled "Recurring: <service> <common words>"), confirms. Cairn creates the Problem, creates a Problem/Incident link to each incident, writes `rootCause` on each, scores the group, and writes an audit entry (who, when, which incidents).
- Unlink: removing an incident from the group removes the link and clears `rootCause` on that incident, with an audit entry.

## 10. Rovo agent (Best Agents bonus)

- Agent "Cairn analyst". Prompt rules: it may explain and suggest; it may not say an incident is or is not major except by quoting the engine's verdict and reasons; it says "Cairn's rules engine decided this" when it quotes one.
- Actions:
  - `find-likely-repeats(issueKey)`: returns the Section 9 candidates with reasons.
  - `explain-verdict(issueKey | groupId)`: returns the engine output (thresholds, reading notes, missing inputs) for the agent to put in plain words.
  - `draft-initial-notification(groupId)`: returns a structured draft (what happened, services affected, the members and their dates, thresholds met, current clocks) for a person to edit. Label: "Draft for your review. Cairn does not send anything to regulators."
- The app is complete without the agent. The agent is cut before anything in Sections 6 to 9.

## 11. Design notes

- UI Kit components and Atlassian tokens only. No custom colours except status lozenges (met = success, not met = default, unknown = moved/warning).
- Panel order: verdict line first ("Not major on its own. Part of a group that meets DORA Art. 8(2)."), then clocks if any, then thresholds, then repeats, then the form (collapsed once filled).
- Every legal claim on screen has a small "Art. 9(3)(a)" reference. Every [READING] has an "Our reading" tag with a one-line explanation.
- Wording rule: Cairn suggests, a person decides. Buttons say "Confirm classification", never "Classify automatically".
- Footer line on the project page: "Decision support, not legal advice. Check the classification with your compliance team."

## 12. Demo scenario (admin button, also used in the video and by judges)

"Load demo scenario" creates, in the current JSM space, issues labelled `cairn-demo`, with backdated dates stored in the `cairn` property (Jira's own created date cannot be backdated):
- **Group A, "Payments API TLS handshake failures"**: 3 incidents on 12 Aug, 3 Oct and 28 Nov 2026. Each affects critical services (Art 6(a)). Each lasts 8 to 11 h (under 24 h), with about 1.5 h of downtime (under 2 h) and 30 to 45k EUR of costs (under 100k), so each meets no threshold alone. Together: duration about 30 h (> 24 h) and costs about 120k EUR (> 100k). Linked to one Problem, so the group meets 8(2).
- **Group B, "Statement export timeouts"**: 2 incidents, same root cause; together only duration crosses, so the group is not major. Shows the honest "not yet" case.
- **Incident C, "Unauthorised admin login on reporting server"**: critical + 9(5)(b), so major on its own, with clocks running. Shows Cairn also handles the single-incident case.
- **Incident D**: a TLS failure from 20 Apr 2026 with the same wording as Group A, shown as a likely repeat but outside the 6-month window.
"Remove demo data" deletes exactly the keys in KVS `demo:created`, and nothing else.

## 13. Judge install guide (goes in README and the Devpost text)

1. You need a Jira Service Management Cloud site with an IT service management space. A free site works.
2. Open the install link, choose the site, and accept the app's permissions.
3. In the JSM space, open Apps > Cairn (project page). Save the entity profile (defaults are fine).
4. Click "Load demo scenario". About 9 work items appear, labelled cairn-demo.
5. Open the newest "Payments API TLS handshake failures" incident. The panel shows "Not major on its own", and the group meets DORA Art. 8(2).
6. On the project page, open Group A, read "How Cairn adds these up", and click "Confirm classification". Clocks start: the initial notification is due 4 hours later (Art. 5(2)).
7. Optional: ask the Cairn analyst agent in Rovo "Why is the TLS group a major incident?"
8. Click "Remove demo data" when done.
Target: a judge sees the main idea in under 5 minutes with no setup beyond step 3.
Note for judges (in the README and Devpost text): Cairn covers DORA (Regulation 2022/2554 with Delegated Regulations 2024/1772 and 2025/301) and NIS2 for digital infrastructure and digital providers (Implementing Regulation 2024/2690 with Directive 2022/2555 Art. 23(4)). The demo scenario is DORA; to try NIS2, switch the entity profile and classify an incident by hand.

## 14. Six-day plan with gates (all dates WAT)

| Phase | Day | Work | Gate (Victor sends the output for review) |
|---|---|---|---|
| 0 | Wed 16 Dec | Repo + git + GitHub. `forge create` (UI Kit). Hello panel and project page. Deploy to production. Make the install link and install on a second, clean site. Confirm Problem type, link type, Affected services field, scheduled trigger, entity property JQL, Rovo on the site. | Install link works on a clean site; a list of every [VERIFY] answered |
| 1 | Thu 17 Dec | Rules engine + all fixtures in 7.6 (DORA first). docs/INTERPRETATIONS.md. | Vitest output, all green; the threshold file with citations |
| 2 | Fri 18 Dec | Incident panel: form, pre-fill, verdict, single-incident clocks, permission and empty states. | Screenshots of each state; deploy log |
| 3 | Sat 19 Dec | Repeat candidates, one-click Problem + links, groups, project page, scheduled check, monthly log, demo loader/remover. | The demo scenario run end to end on the clean site |
| 4 | Sun 20 Dec | Group clocks with 5(2), 5(4), 5(5), 5(6) and holidays. Rovo agent. NIS2 pack if time. Polish and design pass. Before judging: clear the test data on ITO-9630 (demo site) and IS-1 (clean site). | Clean-room install from the link + the Section 13 steps, timed |
| 5 | Mon 21 Dec | README, judge guide, Devpost text, video script. Victor records. | Video draft under 5 min |
| - | Tue 22 Dec | Final clean install check; submit by 18:00 WAT. | Submitted |

Cut order if behind (cut from the top):
1. NIS2 pack
2. Holiday list (keep the weekend shift)
3. Text-similarity ranking (keep same-service candidates and Problem grouping)
4. Art 7 line items (keep one economic total field)
5. Rovo agent (loses the bonus; the main entry stands)
Never cut: engine tests, Art 8(2) group verdict, one-click Problem, clocks with 5(2), demo loader, judge guide, empty and permission states.

## 15. Video outline (under 5 minutes; Victor records)

1. 0:00 to 0:25 Hook: three small outages on a timeline, then "DORA says these may be one major incident."
2. 0:25 to 0:55 Problem: the rule (Art 8(2)), the monthly duty, the 4-hour clock; no JSM tool checks it.
3. 0:55 to 3:30 Demo on a clean site: load scenario; panel verdict; group page with "How Cairn adds these up"; confirm; clocks with the 5(2) note; Group B not major; Incident C single major; Rovo explains.
4. 3:30 to 4:15 How it is built: Forge modules, pure rules engine with tests from the legal text, data kept on the work items, no outside calls.
5. 4:15 to 4:45 Who it is for, and what is next (regulator report templates). Do not mention NIS2.

## 16. Risks

- Install link or production deploy problems on a judge's site: Phase 0 tests this first.
- The JSM template may lack Problem, or the link type may be named differently: fallbacks in 8.2.
- Rovo may not be on a judge's site: the agent is optional at runtime.
- Legal reading disputes: every [READING] is visible, explained, and listed in docs/INTERPRETATIONS.md.
- A judge may not know DORA: the hook and the "How Cairn adds these up" panel carry the explanation.
