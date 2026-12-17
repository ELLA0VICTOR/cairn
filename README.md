<p align="center">
  <img src="docs/assets/cairn.svg" width="88" height="88" alt="Cairn logo" />
</p>

<h1 align="center">Cairn</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Atlassian_Forge-UI_Kit-0052CC?style=for-the-badge&logo=atlassian&logoColor=2684FF&labelColor=20232A" alt="Atlassian Forge, UI Kit" />
  <img src="https://img.shields.io/badge/Jira_Service_Management-Cloud-0052CC?style=for-the-badge&logo=jira&logoColor=2684FF&labelColor=20232A" alt="Jira Service Management Cloud" />
  <img src="https://img.shields.io/badge/Rovo-Agent-8F7EE7?style=for-the-badge&labelColor=20232A" alt="Rovo agent" />
  <img src="https://img.shields.io/badge/Node.js-24-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=5FA04E&labelColor=20232A" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=3178C6&labelColor=20232A" alt="TypeScript 5.9" />
</p>
<p align="center">
  <img src="https://img.shields.io/badge/DORA-Art._8(2)-1F6FD6?style=for-the-badge&labelColor=20232A" alt="DORA Art. 8(2)" />
  <img src="https://img.shields.io/badge/NIS2-Art._4-1F6FD6?style=for-the-badge&labelColor=20232A" alt="NIS2 Art. 4" />
  <img src="https://img.shields.io/badge/Tests-537_passing-2EA043?style=for-the-badge&logo=vitest&logoColor=6E9F18&labelColor=20232A" alt="537 tests passing" />
  <img src="https://img.shields.io/badge/Law_text-170%2F170_verified-2EA043?style=for-the-badge&labelColor=20232A" alt="170 of 170 law lines verified" />
  <img src="https://img.shields.io/badge/License-MIT-18764B?style=for-the-badge&labelColor=20232A" alt="MIT license" />
</p>

<p align="center"><strong>Find the incidents that keep coming back, before the deadline does.</strong></p>

<p align="center">
  Cairn finds repeat incidents in Jira Service Management, links them under one Problem in a click,<br />
  and checks whether together they are one reportable incident under DORA or NIS2.
</p>

<p align="center">
  <a href="#judge-quick-start">Judge quick start</a> ·
  <a href="#what-cairn-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#why-you-can-trust-it">Why trust it</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#repository-layout">Repository</a> ·
  <a href="#run-it-yourself">Run it yourself</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <a href="https://youtu.be/_U3yaK9pMNg"><strong>▶ Watch the demo video (3:21)</strong></a>
</p>

Built on Atlassian Forge for **Codegeist 2026**. Repository: [github.com/ELLA0VICTOR/cairn](https://github.com/ELLA0VICTOR/cairn)

---

## The problem

Three small outages with the same root cause can each look harmless. EU law says that, together, they may count as **one** reportable incident:

- **DORA**, Delegated Regulation (EU) 2024/1772 **Art. 8(2)**: recurring incidents with the same apparent root cause, at least twice within 6 months, that together meet the major-incident criteria count as one major incident.
- **NIS2**, Implementing Regulation (EU) 2024/2690 **Art. 4**: the same rule for significant incidents, for cloud, DNS, data-centre and other digital providers.

A service desk sees incidents one at a time, so nobody adds them up. Once a person classifies the group, a reporting clock starts. Cairn spots the pattern, shows every sum and tracks the deadlines, inside Jira Service Management. **Cairn suggests; a person decides.**

## Judge quick start

About 6 minutes. Demo data is included and comes off with one button. Full steps, with what you should see after each one: **[docs/JUDGE-GUIDE.md](docs/JUDGE-GUIDE.md)**.

| # | Step | You should see |
|---|---|---|
| 1 | Open the **install link** from the Devpost page and pick your Jira Service Management site | **Apps → Cairn** in your service space's sidebar |
| 2 | **Apps → Cairn** → **Save profile** (defaults: DORA) | "Profile saved." |
| 3 | **Load demo scenario** | 7 incidents and 2 Problems labelled `cairn-demo` |
| 4 | On the first card, **Group meets DORA Art. 8(2)**, click **How Cairn adds these up** | 3 incidents, not major on their own: together 30 h of downtime (over 24 h) and EUR 121 000 (over EUR 100 000) |
| 5 | **Confirm classification** | The reporting clocks start: initial notification due in 4 hours (Art. 5(2)) |
| 6 | On a TLS incident: **Ask Rovo** → **Cairn analyst** → "Find likely repeats of this incident" | Likely repeats with reasons (needs Rovo on the site) |
| 7 | Profile → **NIS2** → **Fill in the demo's NIS2 values** → **Save profile** | The same group now meets **NIS2 Art. 4**, with early warning (24 h) and notification (72 h) clocks after you confirm |
| 8 | **Remove demo data** | The site is back to empty |

You need a Jira Service Management Cloud site where you are a site admin. A free site works.

## What Cairn does

**On every incident** (Jira issue panel)
- **Likely repeats.** Earlier incidents from the last 12 months in the same space with the same affected service, or at least 3 shared words in the summary and description. Each one shows why it was suggested and whether it falls within 6 months.
- **One-click Problem.** Tick the repeats and press **Link under one Problem**. Cairn creates the Problem, or adds to an existing one, and links the incidents. A person decides that they share a root cause.
- **Classification.** You answer the questions the law asks. Cairn shows each threshold or criterion as met, not met or unknown, with the numbers. Missing data stays unknown: Cairn never guesses.
- **Clocks.** Once a person confirms a major (DORA) or significant (NIS2) incident, the reporting deadlines run. **Mark as sent** records when a person sent each report, and can be back-dated to the real time. Cairn never sends anything to a regulator.

**For each recurring group** (Cairn project page)
- The group's verdict, with **How Cairn adds these up**: every sum and the threshold it is compared with.
- Confirm or override the group's classification (an override needs a written reason), plus the group's own clocks.
- A daily scheduled check re-scores every group and writes a monthly assessment log.
- The entity profile (DORA or NIS2), bank holidays, which work types count as incidents, an audit log and the demo loader.

**Rovo agent "Cairn analyst"** (optional): finds likely repeats, explains a verdict in plain words and drafts an initial notification for a person to edit. It quotes the rules engine and never decides.

**Permissions are respected.** People who can only view a work item see Cairn read-only, in the issue sidebar and on the project page. Edit rights are checked on the work items themselves, not just the space.

## How it works

```mermaid
flowchart LR
    A["Incident raised in<br/>Jira Service Management"] --> B["Cairn panel:<br/>likely repeats"]
    B -->|"a person ticks the repeats"| C["One-click Problem:<br/>incidents linked"]
    C --> D["Rules engine scores the group:<br/>DORA Art. 8(2) or NIS2 Art. 4"]
    D --> E["Group card on the Cairn page:<br/>verdict and every sum"]
    E -->|"a person presses Confirm"| F["Reporting clocks start"]
    F -->|"a person marks each report as sent"| G["Next deadline, with weekend<br/>and holiday rules"]
    H["Daily scheduled check"] --> D
    I["Rovo: Cairn analyst"] -.->|"explains, never decides"| E
```

1. **Detect.** When you open an incident, Cairn lists likely repeats and the reason for each one.
2. **Group.** A person links the real repeats under one Problem, in one click.
3. **Assess.** The pure rules engine checks the group against the recurring-incident rule of the regime in the entity profile.
4. **Decide.** A person confirms, or overrides with a written reason. Nothing is classified and no clock starts without that click.
5. **Track.** Deadlines run from the confirmation, and **Mark as sent** moves each one on to the next report.

## The two rulebooks

The entity profile picks one, because for financial entities DORA applies instead of NIS2 (Directive 2022/2555, recital 28).

| | DORA | NIS2 |
|---|---|---|
| **Who** | Financial entities (Regulation 2022/2554) | Digital infrastructure and digital providers: DNS, TLD registries, cloud, data centres, CDNs, managed (security) services, online marketplaces, search engines, social networks, trust services |
| **One incident** | Delegated Regulation 2024/1772 Arts. 1 to 9: critical services plus materiality thresholds | Implementing Regulation 2024/2690 Art. 3, plus the criteria of Arts. 5 to 14 for each provider type in the profile |
| **Recurring incidents** | Art. 8(2): at least twice in 6 months, same apparent root cause, together meeting Art. 8(1) | Art. 4: at least twice in 6 months, same apparent root cause, together meeting Art. 3(1)(a) |
| **Deadlines** | Delegated Regulation 2025/301 Art. 5, with the weekend and holiday rule of Art. 5(4) to 5(6) | Directive 2022/2555 Art. 23(4): early warning 24 h, notification 72 h (24 h for trust services), final report one month later |

## Why you can trust it

- **The law is in one place.** Every threshold, percentage, hour count and article number lives in [src/rules/dora.ts](src/rules/dora.ts) or [src/rules/nis2.ts](src/rules/nis2.ts), next to the exact sentence it comes from.
- **The quotes are checked.** `npm run check:legal` compares all 170 quoted lines of [docs/LEGAL-TEXT.md](docs/LEGAL-TEXT.md) with the Official Journal text from the EU Publications Office. All 170 match.
- **The rules engine is pure.** [src/rules/](src/rules/) has no Forge imports, no I/O and no clock reads (`now` is passed in). 537 tests cover the engine and the app logic. Many are named after the article they check, and they include every boundary: "higher than", "exceeds" and "more than" are strict.
- **Readings are labelled.** Where the text leaves a choice open, Cairn makes one and labels it `// READING: R-xx` in the code. Each reading is explained in [docs/INTERPRETATIONS.md](docs/INTERPRETATIONS.md) (20 readings) and shown on screen as an "Our reading" note. A reading is never presented as the law.
- **A person decides.** No code path classifies an incident or starts a clock without a person pressing Confirm. Cairn's output is not legal advice.
- **No data leaves Atlassian.** No calls to outside hosts and no egress permissions.

## Architecture

```mermaid
flowchart TB
    subgraph UI["UI Kit screens"]
        P["Issue panel"]
        S["Issue sidebar,<br/>view-only users"]
        PP["Project page"]
    end
    subgraph Backend["Forge functions"]
        R["Resolver"]
        T["Daily scheduled trigger"]
        RV["Rovo actions"]
    end
    subgraph Core["Pure core, no I/O"]
        APP["src/app:<br/>views, actions, repeats"]
        RULES["src/rules:<br/>DORA and NIS2 engine"]
    end
    subgraph Storage["Inside Atlassian"]
        EP["Jira entity property,<br/>one per incident"]
        KVS["Forge storage:<br/>groups, settings, audit"]
    end
    P --> R
    S --> R
    PP --> R
    R --> APP
    T --> APP
    RV --> APP
    APP --> RULES
    R --> EP
    R --> KVS
    T --> KVS
```

| Module | Key | What it is |
|---|---|---|
| `jira:issuePanel` | `cairn-incident-panel` | Classification, likely repeats, one-click Problem, clocks |
| `jira:issueContext` | `cairn-incident-context` | The same screen, read-only, for people who can't edit the work item |
| `jira:projectPage` | `cairn-project-page` | Groups, monthly log, settings, demo, audit log |
| `jira:entityProperty` | `cairn-classification-index` | Lets JQL find classified incidents and groups |
| `scheduledTrigger` | `cairn-daily-check` | Daily group check and personal-data report |
| `rovo:agent` + 3 `action`s | `cairn-analyst` | Find repeats, explain a verdict, draft a notification |

- **Scopes:** `read:jira-work`, `write:jira-work`, `storage:app`, `report:personal-data`. No egress.
- **Runtime:** Node.js 24 (arm64), UI Kit (`@forge/react`).
- **Data:** incident inputs live in a Jira entity property on the work item. Groups, settings and the audit log live in Forge storage. Account IDs are kept out of the issue property and reported to Atlassian's personal data reporting API, so closed accounts are erased.

## Repository layout

```
cairn/
├── manifest.yml              Forge modules, scopes, runtime
├── src/
│   ├── rules/                Pure rules engine: no Forge imports, no I/O
│   │   ├── dora.ts           Every DORA number, next to the quoted sentence
│   │   ├── nis2.ts           Every NIS2 number, next to the quoted sentence
│   │   ├── incident.ts       One DORA incident: inputs to verdict
│   │   ├── recurring.ts      DORA Art. 8(2): recurring incidents as one
│   │   ├── nis2Engine.ts     NIS2: Arts. 3 to 14, Art. 4, Art. 23(4) deadlines
│   │   ├── clocks.ts         DORA deadlines (2025/301 Art. 5), weekends, holidays
│   │   └── __tests__/        Tests named after the article they check
│   ├── app/                  Views, actions, likely repeats, readings (pure)
│   ├── backend/              Jira REST calls, Forge storage, privacy report
│   ├── resolvers/            Resolver functions behind the screens
│   ├── frontend/             UI Kit screens: issue panel, project page
│   ├── demo/                 Demo scenario, loaded and removed by a button
│   ├── rovo.ts               Actions for the Cairn analyst agent
│   └── trigger.ts            Daily scheduled check
├── scripts/
│   └── check-legal-text.mjs  Compares docs/LEGAL-TEXT.md with the Official Journal
├── docs/
│   ├── JUDGE-GUIDE.md        Step-by-step walkthrough for judges
│   ├── LEGAL-TEXT.md         The law text Cairn uses, quoted verbatim
│   ├── INTERPRETATIONS.md    Cairn's 20 labelled readings
│   ├── DEVPOST.md            Submission text
│   └── VIDEO-SCRIPT.md       Demo video script
├── SPEC.md                   Product specification (source of truth)
└── LICENSE                   MIT
```

## Run it yourself

You need Node.js 22 or later and the [Forge CLI](https://developer.atlassian.com/platform/forge/set-up-forge/), logged in with your own Atlassian account.

```powershell
git clone https://github.com/ELLA0VICTOR/cairn.git
cd cairn
npm install
npm test               # rules engine and app logic (537 tests)
npm run typecheck      # TypeScript, no emit
npm run check:legal    # compares docs/LEGAL-TEXT.md with the Official Journal (needs internet)
forge register         # once, to get your own app id
forge deploy
forge install          # choose your Jira Service Management site
```

These commands work in PowerShell, Command Prompt or any POSIX shell.

## Limits

- Cairn covers the classification and deadline rules. It does not produce the regulator's report templates, and it does not send anything.
- For NIS2, durations and user counts are entered by a person, because Cairn has no monitoring data (Our reading R-20).
- Bank holidays are a list you keep on the project page. Cairn ships no official calendar (Our reading R-09).
- The Rovo agent needs Rovo on the site. Everything else works without it.

## Documentation

| Document | What it covers |
|---|---|
| [docs/JUDGE-GUIDE.md](docs/JUDGE-GUIDE.md) | Install, demo, and what to look for at each step |
| [docs/LEGAL-TEXT.md](docs/LEGAL-TEXT.md) | The DORA and NIS2 text Cairn implements, quoted from the Official Journal |
| [docs/INTERPRETATIONS.md](docs/INTERPRETATIONS.md) | Every place the law leaves a choice, and the reading Cairn takes |
| [SPEC.md](SPEC.md) | The full product specification |

## License

[MIT](LICENSE). Cairn is decision support, not legal advice.
