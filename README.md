# Cairn

**Cairn finds the incidents in Jira Service Management that keep coming back, links them under one Problem in a click, and checks whether together they are one reportable incident under DORA or NIS2.**

Three small outages with the same root cause can each look harmless. EU law says that, together, they may be one major incident (DORA, Delegated Regulation 2024/1772 Art. 8(2)) or one significant incident (NIS2, Implementing Regulation 2024/2690 Art. 4), and the reporting clock starts from there. Cairn spots the repeat pattern, shows the sums, and tracks the deadlines. Cairn suggests; a person confirms.

Built on Atlassian Forge for Codegeist 2026.

- Judge guide: [docs/JUDGE-GUIDE.md](docs/JUDGE-GUIDE.md) (about 6 minutes, demo data included)
- Our readings of the law: [docs/INTERPRETATIONS.md](docs/INTERPRETATIONS.md)
- The law text Cairn uses, quoted from the Official Journal: [docs/LEGAL-TEXT.md](docs/LEGAL-TEXT.md)
- Install link: in the Devpost submission

## What it does

**On every incident (Jira issue panel)**
- **Likely repeats.** Earlier incidents from the last 12 months in the same space with the same affected service, or at least 3 shared words in the summary and description, each with the reason it was suggested and whether it is within 6 months.
- **One-click Problem.** Tick the repeats and press "Link under one Problem": Cairn creates the Problem (or adds to an existing one) and links the incidents. A person decides that they share a root cause.
- **Classification.** You answer the questions of the law; Cairn shows each threshold or criterion as met, not met or unknown, with the numbers. Missing data stays unknown: Cairn never guesses.
- **Clocks.** Once a person confirms a major (DORA) or significant (NIS2) incident, the reporting deadlines run. "Mark as sent" records when a person sent each report, with back-dating to the real time. Cairn never sends anything to a regulator.

**For each recurring group (Cairn project page)**
- The collective verdict, with "How Cairn adds these up": every sum and the threshold it is compared with.
- Confirm or override the group's classification (an override needs a written reason), and the group's own clocks.
- A daily scheduled check re-scores every group and writes a monthly assessment log ("Assessed on 1 Dec 2026 by the scheduled check: 2 groups reviewed, 1 meets Art. 8(2)").
- Entity profile (DORA or NIS2), bank holidays, which work types count as incidents, an audit log, and the demo loader.

**Rovo agent "Cairn analyst"** (optional): finds likely repeats, explains a verdict in plain words, and drafts an initial notification for a person to edit. It quotes the rules engine and never decides.

## The two rulebooks

The entity profile picks one, because for financial entities DORA applies instead of NIS2 (Directive 2022/2555, recital 28).

| | DORA | NIS2 |
|---|---|---|
| Who | Financial entities (Regulation 2022/2554) | Digital infrastructure and digital providers: DNS, TLD registries, cloud, data centres, CDNs, managed (security) services, online marketplaces, search engines, social networks, trust services |
| One incident | Delegated Regulation 2024/1772 Arts. 1 to 9: critical services plus materiality thresholds | Implementing Regulation 2024/2690 Art. 3, plus the criteria of Arts. 5 to 14 for each provider type in the profile |
| Recurring incidents | Art. 8(2): at least twice in 6 months, same apparent root cause, together meeting Art. 8(1) | Art. 4: at least twice in 6 months, same apparent root cause, together meeting Art. 3(1)(a) |
| Deadlines | Delegated Regulation 2025/301 Art. 5, with the weekend and holiday rule of Art. 5(4) to 5(6) | Directive 2022/2555 Art. 23(4): early warning 24 h, notification 72 h (24 h for trust services), final report one month later |

## Why it is built this way

- **The law is in one place.** Every threshold, percentage, hour count and article number lives in [src/rules/dora.ts](src/rules/dora.ts) or [src/rules/nis2.ts](src/rules/nis2.ts), next to the exact sentence it comes from. `npm run check:legal` compares all 170 quoted lines of [docs/LEGAL-TEXT.md](docs/LEGAL-TEXT.md) with the Official Journal text from the EU Publications Office: 170 of 170 match.
- **The rules engine is pure.** [src/rules/](src/rules/) has no Forge imports, no I/O and no clock reads; `now` is passed in. 532 tests run it, many named after the article they check, including every boundary ("higher than", "exceeds" and "more than" are strict).
- **Readings are labelled.** Where the text leaves a choice open, Cairn makes one, marks it `// READING: R-xx` in the code, explains it in [docs/INTERPRETATIONS.md](docs/INTERPRETATIONS.md) (20 readings) and shows an "Our reading" note on screen. A reading is never presented as the law.
- **A person decides.** No code path classifies an incident or starts a clock without a person pressing Confirm. Cairn's output is not legal advice.
- **No data leaves Atlassian.** No calls to outside hosts and no egress permissions. Inputs live in a Jira entity property on the work item; groups, settings and the audit log in Forge storage. Account IDs are kept out of the issue property and reported to Atlassian's personal data reporting API, so closed accounts are erased.

## Forge modules

| Module | Key | What it is |
|---|---|---|
| `jira:issuePanel` | cairn-incident-panel | Classification, likely repeats, clocks |
| `jira:projectPage` | cairn-project-page | Groups, monthly log, settings, demo, audit log |
| `jira:entityProperty` | cairn-classification-index | Lets JQL find classified incidents |
| `scheduledTrigger` | cairn-daily-check | Daily group check and privacy report |
| `rovo:agent` + 3 `action`s | cairn-analyst | Find repeats, explain a verdict, draft a notification |

Scopes: `read:jira-work`, `write:jira-work`, `storage:app`, `report:personal-data`. Runtime: Node.js 24, UI Kit (`@forge/react`).

## Run it yourself

You need Node.js 22 or later and the [Forge CLI](https://developer.atlassian.com/platform/forge/set-up-forge/), logged in with your own Atlassian account.

```
npm install
npm test                 # the rules engine and app logic
npm run check:legal      # compares docs/LEGAL-TEXT.md with the Official Journal (needs internet)
forge register           # once, to get your own app id
forge deploy
forge install            # choose your Jira Service Management site
```

## Limits

- Cairn covers the classification and deadline rules. It does not produce the regulator's report templates, and it does not send anything.
- Durations and user counts for NIS2 are entered by a person; Cairn has no monitoring data (Our reading R-20).
- Bank holidays are a list you keep on the project page; Cairn ships no official calendar (Our reading R-09).
- The Rovo agent needs Rovo on the site. Everything else works without it.
