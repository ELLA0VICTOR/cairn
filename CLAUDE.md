# CLAUDE.md: working rules for Cairn

You are building Cairn, a Forge app for Atlassian Codegeist 2026. SPEC.md is the source of truth. docs/LEGAL-TEXT.md holds the law. Read both fully before writing code, and re-read the relevant SPEC section at the start of each phase.

## How we work
- Work one phase at a time (SPEC.md Section 14). Do not start the next phase until Victor says so.
- At the end of each phase, stop and print a **gate report**:
  1. What was built (files touched, one line each)
  2. Proof: test output, deploy output, install result, or the screenshots Victor should take
  3. Every [VERIFY] item settled in this phase, and what you found
  4. Decisions you made that SPEC.md did not settle, with the reason
  5. What is not done or not working. Say it plainly; never hide a failure.
  6. Open questions for Victor (at most 3)
- Victor sends the gate report out for review and pastes back the next instruction.
- If SPEC.md is wrong or impossible on the current Forge platform, stop and say so in a short note. Don't quietly build something else.

## Git
- `git init` before the first file. Commit after each working step with a clear message. Push to GitHub at every gate.
- `.gitignore` from the first commit: `node_modules/`, `.env*`, `*.log`, `dist/`, `coverage/`, `.forge/` caches, and any local tunnel files.
- Never commit secrets: no API tokens, no Atlassian credentials, no `.env` values. Forge CLI login stays on Victor's machine. Before every push, run `git diff --cached` and scan for anything secret-looking. If you find one, stop and tell Victor.

## Victor's steps (never do these yourself)
- Logging in to the Forge CLI (`forge login` needs his API token), and creating Atlassian sites or developer accounts.
- Accepting any terms: Atlassian developer terms, Marketplace, Devpost.
- Creating the install link in the developer console if it asks him to agree to anything.
- Recording the video and submitting on Devpost.
When one of these is next, say exactly what he has to do and wait.

## Code rules
- TypeScript everywhere. UI Kit (`@forge/react`) for screens.
- Keep dependencies small: `@forge/react`, `@forge/bridge`, `@forge/api`, `@forge/resolver`, `@forge/kvs`, `date-fns`, `date-fns-tz` (or `luxon`, pick one), `vitest`. Ask before adding anything else.
- No calls to hosts outside Atlassian. No egress permissions in the manifest.
- `src/rules/` is pure: no Forge imports, no I/O, no `Date.now()` inside rule functions (pass `now` in). This is what makes it testable and what the judges will look at first.

## Legal accuracy (the most important rule)
- Every threshold, percentage, hour count and article number lives in `src/rules/dora.ts` (and `nis2.ts`), each with a comment quoting the exact line from docs/LEGAL-TEXT.md.
- Before Phase 1 is called done, open the official EUR-Lex pages listed at the top of docs/LEGAL-TEXT.md and check each quoted line against them. Report any difference in the gate report. The NIS2 section of LEGAL-TEXT.md is a paraphrase: check it word for word before writing any NIS2 code.
- Every place where code applies an interpretation gets a `// READING:` comment, a matching entry in `docs/INTERPRETATIONS.md`, and an "Our reading" note in the UI. Never present a reading as the law.
- Comparisons follow the text exactly: "higher than", "longer than" and "exceed" are strict (>).
- Cairn suggests, a person decides. No code path classifies an incident as major or starts a clock without a person pressing Confirm.
- Never write UI text that says Cairn submits to a regulator, or that its output is legal advice.

## Testing
- `npm test` must be green before every gate from Phase 1 on. All fixtures in SPEC.md 7.6 exist as named tests citing the article.
- From Phase 2 on, test on Victor's dev site and on the second clean site with the production install link, not only `forge tunnel`.

## Windows notes
- Victor works on Windows. Give commands for PowerShell. Avoid bash-only syntax in package.json scripts (use cross-platform tools or plain node scripts).
