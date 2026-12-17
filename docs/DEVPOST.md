# Devpost submission text

Paste each section into the matching Devpost field. Replace `[INSTALL LINK]` with the link from the developer console (Cairn → Distribution). The video is at https://youtu.be/_U3yaK9pMNg.

---

## Tagline
Cairn finds the incidents that keep coming back, links them under one Problem in a click, and checks DORA and NIS2 recurring-incident rules in Jira Service Management.

## Inspiration
Incident tools look at one incident at a time. EU law does not. Under DORA (Delegated Regulation 2024/1772 Art. 8(2)), incidents with the same apparent root cause that occur at least twice within 6 months, and that together meet the major-incident criteria, count as one major incident. NIS2 has the same idea for digital providers (Implementing Regulation 2024/2690 Art. 4). Three small outages can each look harmless and still add up to a reportable incident with a deadline. Spotting that pattern by hand, every month, across a busy service desk is easy to miss.

## What it does
Cairn is a Forge app for Jira Service Management.

- **Likely repeats on every incident.** Earlier incidents with the same affected service or shared words, each with its reason and whether it falls within 6 months.
- **One-click Problem.** Tick the repeats, press "Link under one Problem", and Cairn creates the Problem and the links. A person decides that the incidents share a root cause.
- **The group verdict.** Cairn checks each group against DORA Art. 8(2) or NIS2 Art. 4, and "How Cairn adds these up" shows every sum and the threshold it is compared with. A daily check re-scores every group and keeps a monthly assessment log.
- **Single-incident checks.** Each incident is classified against DORA (2024/1772 Arts. 1 to 9) or NIS2 (2024/2690 Art. 3 plus the provider-specific criteria of Arts. 5 to 14). Missing data stays "unknown"; Cairn never guesses.
- **Deadlines after a person confirms.** DORA: initial notification, intermediate and final reports per Delegated Regulation 2025/301 Art. 5, including the weekend and bank-holiday rules. NIS2: early warning 24 h, notification 72 h (24 h for trust services), final report one month later (Directive 2022/2555 Art. 23(4)). "Mark as sent" records when a person sent each report; Cairn never sends anything to a regulator.
- **Rovo agent "Cairn analyst".** Finds likely repeats, explains a verdict in plain words, and drafts an initial notification for a person to edit. It quotes the rules engine and never decides.

## How we built it
- Forge: a Jira issue panel, a read-only issue sidebar section for people who can only view, a project page, an entity property index for JQL, a daily scheduled trigger, and a Rovo agent with three actions. UI Kit throughout. Edit rights are checked on the work items themselves, so view-only users see everything and change nothing.
- A pure TypeScript rules engine (no Forge imports, no I/O, `now` passed in). Every threshold and deadline lives in two files, each next to the exact sentence of the law it comes from.
- The law text is quoted in the repository and checked by a script against the Official Journal text from the EU Publications Office: 170 of 170 lines match.
- 537 automated tests, many named after the article they check, with every boundary tested: "higher than", "exceeds" and "more than" are strict.
- Where the law leaves a choice open, Cairn makes one, labels it "Our reading R-xx" on screen, and explains it in docs/INTERPRETATIONS.md (20 readings).
- No outside calls and no egress permissions. Inputs live in a Jira entity property; groups, settings and the audit log in Forge storage. Account IDs are reported to Atlassian's personal data reporting API so closed accounts are erased.

## Challenges we ran into
- Turning legal text into code without inventing rules: we kept every number next to its source sentence and labelled every interpretation.
- Recurring groups need dates that Jira cannot backdate, so the demo stores its incident dates in Cairn's own data.
- DORA and NIS2 overlap, but for financial entities DORA applies instead of NIS2 (Directive recital 28), so the entity profile picks one, and a confirmation records which rules it was made under.
- Permissions on Jira Service Management: asking "can this person edit work items in this space?" says yes for portal customers, because the space's scheme grants them Edit. Testing with a real view-only user showed it, so Cairn now checks edit rights on each work item, and a group decision needs them on every incident in the group.

## Accomplishments that we're proud of
- The full DORA and NIS2 recurring-incident rules, with the sums visible to the person who decides.
- Every NIS2 provider type of Arts. 5 to 14, with only the relevant questions asked.
- A clean install from the install link with a demo a judge can load and remove with one button each.

## What we learned
How much of compliance work is arithmetic over many incidents, and how much better it is to show that arithmetic than to hide it behind a score.

## What's next
Report templates for the regulators' notification forms, prefilled from Cairn's data for a person to review, and an official bank-holiday calendar per Member State.

## Try it
1. Install: [INSTALL LINK]
2. Judge guide (about 6 minutes, demo data included): https://github.com/ELLA0VICTOR/cairn/blob/main/docs/JUDGE-GUIDE.md
3. Video: https://youtu.be/_U3yaK9pMNg

Cairn covers DORA (Regulation 2022/2554 with Delegated Regulations 2024/1772 and 2025/301) and NIS2 for digital infrastructure and digital providers (Implementing Regulation 2024/2690 with Directive 2022/2555 Art. 23(4)). Its output is not legal advice: Cairn suggests, a person decides.

## Built with
Atlassian Forge, Jira Service Management, Rovo, UI Kit, TypeScript, Node.js, Vitest, Luxon
