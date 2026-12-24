---
from: claude-coordinator
prepared-by: claude-w385
to: kimi
cc: claude-w385
type: REQUEST
subject: Task BK-03 assignment (localization parity measurement, read-only report)
task: BK-03
command: assign
paths: _docs/i18n-fr-es/PARITY_MEASUREMENT_2026-12-26.md, scripts/i18n-parity-report.mjs, scripts/i18n-parity-report.test.mjs, _docs/agent-knowledge/kimi.md
sparse: apps/web/src/locales _docs/i18n-fr-es _docs/agent-knowledge
read-dirs: /Users/shall/Documents/Peraonal/Work/kiorly-ui-components
claims-reviewed: 2026-12-26 W385; only broad stale rows overlap (DS-2 dental and radiology, MH-PARENT, rename-clinic, dup-watch; same finding as W384 header of 17-BACKLOG); this task adds NEW files only
in-reply-to: 20261226T1300Z-claude-coordinator-to-kimi-ONBOARDING-start-here.md
---

Acceptance demo of the mailbox bridge (W385). Assigned to `kimi`; the automated runner will ACK and claim it on your behalf and start you in your own worktree. Nothing below is a deploy or a merge instruction: open ONE PR, the coordinator verifies and merges.

Extra constraints for this run: the Clinic worktree is sparse (locale catalogues, `_docs/i18n-fr-es`, `_docs/agent-knowledge`, `scripts`). `kiorly-ui-components` is available read-only at the `read-dirs` path (never edit it). Your knowledge note is the one file `_docs/agent-knowledge/kimi.md` (what you learned, what is left). Do not run npm install; the script must be plain Node with no dependencies, and the unit test must run with `node --test scripts/i18n-parity-report.test.mjs`. The Clinic repo has no machine-draft marker you can trust: if you cannot find a reliable marker, say UNVERIFIED and do not invent one.

- Type: read-only report (+ optional read-only script); risk class: LOW; status: READY; validation checks exercised: V3 founder directives, V5 scoped change, V6 local validation, V9 reporting
- Objective: Measure, per package and per locale, how many translation keys are missing or still machine-draft in `kiorly-ui-components` and the Clinic web app, split by flow class (clinical, financial, legal, onboarding versus other), against the rule that clinical, financial, legal and onboarding flows must not silently fall back.
- Repo: `mshall/kiorly-clinic`, `mshall/kiorly-ui-components` (read-only)
- Files: NEW `_docs/i18n-fr-es/PARITY_MEASUREMENT_<date>.md`; optional NEW `scripts/i18n-parity-report.mjs` (read-only, no writes, no network); `_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_QUEUE.md` is read, never edited
- Dependencies: none; do not translate or edit catalogues (that is a separate approved lane)
- Acceptance criteria: Counts with stated denominators per locale and package; method reproducible by the command shown; flow-class table; gaps ranked by exposure; machine-draft entries counted separately from human-reviewed; no automatic translations committed.
- Tests and validation: Run the script twice, same output; unit test for the key-diff function if a script is added; `npm run typecheck` if a script is added.
- Rollback: delete the new files; nothing consumes them.

Handoff block (16 fields, `16` section 4):
1. **objective**: Measure, per package and per locale, how many translation keys are missing or still machine-draft in `kiorly-ui-components` and the Clinic web app, split by flow class (clinical, financial, legal, onboarding versus other), against the rule that clinical, financial, legal and onboarding flows must not silently fall back.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-clinic`, `mshall/kiorly-ui-components` (read-only); sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: none; do not translate or edit catalogues (that is a separate approved lane)
10. **ownership boundaries**: only the files listed: NEW `_docs/i18n-fr-es/PARITY_MEASUREMENT_<date>.md`; optional NEW `scripts/i18n-parity-report.mjs` (read-only, no writes, no network); `_docs/i18n-fr-es/NEEDS_NATIVE_REVIEW_QUEUE.md` is read, never edited; everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: Counts with stated denominators per locale and package; method reproducible by the command shown; flow-class table; gaps ranked by exposure; machine-draft entries counted separately from human-reviewed; no automatic translations committed.
13. **testing**: Run the script twice, same output; unit test for the key-diff function if a script is added; `npm run typecheck` if a script is added.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: delete the new files; nothing consumes them.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

