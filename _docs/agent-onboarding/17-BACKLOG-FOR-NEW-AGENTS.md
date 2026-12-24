# 17 Backlog for new agents (UNOWNED, low-risk, independent)

- Owner: `claude-coordinator` (prepared by W384; content owners are the source files below)
- Last verified: 2026-12-26 (founder-register date; machine clock 2026-12-25) against `origin/main` 7538edac
- Scope: Eight real items that no agent holds on 26 Dec 2026. Any new agent system may take them. They are the validation set (`VALIDATION_CHECKLIST.md`) and also real delivery.
- Sources (path@last-commit SHA): `_docs/kuxf/WAVE_PLAN.md`@a13f1e81; `_docs/kuxf/EXECUTION_TRACKER.md`@33ded9b7; `_docs/LLM_HANDOFF.md`@7538edac; `_docs/kuxf/OWNERSHIP_AND_FILE_MAP.md`@123cd60c
- Status: READY. Ownership checked with `scripts/claims-check.sh` on 26 Dec 2026: package paths clean; the three Clinic docs paths overlap only a DONE-phase W353 claim and a stale broad `_docs` claim from MH-PARENT, handled by REQUEST below. Rows are mirrored as READY in `_docs/kuxf/EXECUTION_TRACKER.md` section 5 (the existing tracker; no new tracker).
- Superseded by: none. Where a linked source and this file disagree, the source wins; tell the owner through the mailbox.
- Rule: this folder points, it never copies. No competing source of truth.


## How to take an item (atomic claim)
1. Re-run `scripts/claims-check.sh` on the item's paths (state may have changed). 2. Add your claim row (`16` section 1). 3. Change the item's tracker status from READY to ASSIGNED in the same push. 4. Send your ACK (`16` section 3). 5. Work in your own worktree. A new agent may hold several LOW items at once; BK-05 to BK-08 each touch the business-mobile vendoring hotspots, so take at most ONE of them until your first PR is merged, and follow the hotspot queue.

## Excluded on purpose
V20.2 critical-path files, any migration, anything in W381, W379, W380 or W383 claims, Aesthetics, money paths, identity and Passport, production data, deploys, and the founder-only list.

## Suggested order for a brand-new agent
BK-01 and BK-02 first (read-only or docs, quick evidence of understanding), then one of BK-03 or BK-04, then one package item (BK-05 to BK-08). This is a suggestion, not a barrier.

## BK-01 Voice dictation data-handling note (KUXF-13 first step, CAP-12)
- Type: docs; risk class: LOW; status: READY; validation checks exercised: V3 founder directives, V4 repo inspection, V5 scoped change, V9 reporting, V10 security handling
- Objective: Write the verification note that WAVE_PLAN requires before any voice engine is considered: what data a dictation flow produces, on-device versus cloud recognition requirements, Arabic and four-language support facts, consent and retention rules, the mandatory human-confirm step. No code.
- Repo: `mshall/kiorly-clinic`
- Files: NEW `_docs/kuxf/VOICE_DATA_HANDLING_NOTE.md` (folder `_docs/kuxf` is held by the W353 phase-1 claim, which says PHASE 1 DONE: send a REQUEST to the coordinator and use this single new file after the 4-hour default deadline); own `_docs/agent-knowledge/<agent>.md`
- Dependencies: none (read-only research is pre-authorised; generic queries only)
- Acceptance criteria: Every platform or vendor statement cites an official document URL and fetch date, otherwise it is marked UNVERIFIED; no vendor is selected; hard rules from `WAVE_PLAN.md` section 1 are linked not copied; open questions listed for the founder; reviewed by a different agent system.
- Tests and validation: `scripts/docs-doctor.sh` clean; links resolve; no secrets or real audio references; claims-check exit 0 for the one file.
- Rollback: revert the docs commit; nothing depends on the file.

Handoff block (16 fields, `16` section 4):
1. **objective**: Write the verification note that WAVE_PLAN requires before any voice engine is considered: what data a dictation flow produces, on-device versus cloud recognition requirements, Arabic and four-language support facts, consent and retention rules, the mandatory human-confirm step. No code.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-clinic`; sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: none (read-only research is pre-authorised; generic queries only)
10. **ownership boundaries**: only the files listed: NEW `_docs/kuxf/VOICE_DATA_HANDLING_NOTE.md` (folder `_docs/kuxf` is held by the W353 phase-1 claim, which says PHASE 1 DONE: send a REQUEST to the coordinator and use this single new file after the 4-hour default deadline); own `_docs/agent-knowledge/<agent>.md`; everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: Every platform or vendor statement cites an official document URL and fetch date, otherwise it is marked UNVERIFIED; no vendor is selected; hard rules from `WAVE_PLAN.md` section 1 are linked not copied; open questions listed for the founder; reviewed by a different agent system.
13. **testing**: `scripts/docs-doctor.sh` clean; links resolve; no secrets or real audio references; claims-check exit 0 for the one file.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: revert the docs commit; nothing depends on the file.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

## BK-02 Independent verification of KUXF tracker CI_VERIFIED claims
- Type: read-only report; risk class: LOW; status: READY; validation checks exercised: V4 repo inspection, V6 local validation, V8 acknowledgement, V9 reporting
- Objective: For every KUXF tracker row that claims BUILT or CI_VERIFIED with a PR and exact-head SHA, re-verify from GitHub: merged state, merge SHA, exact-head `ci-required` conclusion, tarball checksum recorded, package folder present on main. Output a MATCH, MISMATCH or UNVERIFIED table with the command used for each cell.
- Repo: `mshall/kiorly-clinic` (report); reads `mshall/kiorly-business-mobile` and `mshall/kiorly-contracts`
- Files: NEW `_docs/agent-onboarding/evidence/BK-02-kuxf-verification.md` (new file in the onboarding folder; claim the exact path)
- Dependencies: none; GitHub API budget: at most 40 calls total, reuse one `gh pr view --json` per PR, no polling
- Acceptance criteria: All CI_VERIFIED and BUILT rows covered or listed as not covered with reason; each MISMATCH has the exact row, the claim and the measured fact; no row edited by the verifier (the owner fixes its own rows); counts only, no percentages.
- Tests and validation: Commands reproduce on a second run (spot check 3 rows); report lists the denominators.
- Rollback: revert the report commit.

Handoff block (16 fields, `16` section 4):
1. **objective**: For every KUXF tracker row that claims BUILT or CI_VERIFIED with a PR and exact-head SHA, re-verify from GitHub: merged state, merge SHA, exact-head `ci-required` conclusion, tarball checksum recorded, package folder present on main. Output a MATCH, MISMATCH or UNVERIFIED table with the command used for each cell.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-clinic` (report); reads `mshall/kiorly-business-mobile` and `mshall/kiorly-contracts`; sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: none; GitHub API budget: at most 40 calls total, reuse one `gh pr view --json` per PR, no polling
10. **ownership boundaries**: only the files listed: NEW `_docs/agent-onboarding/evidence/BK-02-kuxf-verification.md` (new file in the onboarding folder; claim the exact path); everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: All CI_VERIFIED and BUILT rows covered or listed as not covered with reason; each MISMATCH has the exact row, the claim and the measured fact; no row edited by the verifier (the owner fixes its own rows); counts only, no percentages.
13. **testing**: Commands reproduce on a second run (spot check 3 rows); report lists the denominators.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: revert the report commit.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

## BK-03 Localization parity measurement ar/en/fr/es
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

## BK-04 CI pressure baseline per merged change (Clinic repo)
- Type: read-only measurement; risk class: LOW; status: READY; validation checks exercised: V4 repo inspection, V6 local validation, V9 reporting, V10 security handling (no tokens in output)
- Objective: Produce the measured baseline the founder requires before adding another agent system: queue wait, P50 and P95 duration, runs per merged change, retry and failure rate, for `kiorly-clinic` over a stated window, using the existing methods in `_docs/ci-speed/` where possible.
- Repo: `mshall/kiorly-clinic`
- Files: NEW `_docs/ci-speed/CI_PRESSURE_BASELINE_<date>.md` and `.evidence.json` (names new; the folder holds other agents' dated files, do not edit them)
- Dependencies: shared GitHub API budget: one `gh run list --json` call with a fixed limit plus at most 10 detail calls; no loops; reuse `CI_BASELINE_2026-12-22.evidence.json` and `CI_COST_CAPACITY_MODEL_2026-12-25.evidence.json` as inputs
- Acceptance criteria: Window, sample size and denominators stated; every number traceable to a command or an input file; estimates labelled; nothing about throughput gains claimed; the file says it is a BEFORE baseline.
- Tests and validation: Re-run the extraction on the same window and compare; evidence JSON parses; docs-doctor clean.
- Rollback: revert the docs commit.

Handoff block (16 fields, `16` section 4):
1. **objective**: Produce the measured baseline the founder requires before adding another agent system: queue wait, P50 and P95 duration, runs per merged change, retry and failure rate, for `kiorly-clinic` over a stated window, using the existing methods in `_docs/ci-speed/` where possible.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-clinic`; sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: shared GitHub API budget: one `gh run list --json` call with a fixed limit plus at most 10 detail calls; no loops; reuse `CI_BASELINE_2026-12-22.evidence.json` and `CI_COST_CAPACITY_MODEL_2026-12-25.evidence.json` as inputs
10. **ownership boundaries**: only the files listed: NEW `_docs/ci-speed/CI_PRESSURE_BASELINE_<date>.md` and `.evidence.json` (names new; the folder holds other agents' dated files, do not edit them); everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: Window, sample size and denominators stated; every number traceable to a command or an input file; estimates labelled; nothing about throughput gains claimed; the file says it is a BEFORE baseline.
13. **testing**: Re-run the extraction on the same window and compare; evidence JSON parses; docs-doctor clean.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: revert the docs commit.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

## BK-05 `@kiorly/media-optimization` 0.1.0 (KUXF-04, CAP-06)
- Type: code (pure TypeScript package); risk class: MEDIUM (touches vendoring hotspots; follow the queue); status: READY; validation checks exercised: V5 scoped change, V6 local validation, V7 PR workflow, V9 reporting
- Objective: Pure policy package: size and quality policy, edge and byte budgets, EXIF policy, step-down loop, adapters as ports with fakes. Uses the merged Document Capture benchmark results as inputs. Never applies to clinical originals, DICOM, wound, dermatology, dental or calibrated captures (document-capture guard classes).
- Repo: `mshall/kiorly-business-mobile` (package), `mshall/kiorly-contracts` (kill switch `kuxf.<name>` as its own small PR)
- Files: NEW `packages/media-optimization/**`; vendoring and lockfile changes only in the hotspot queue order of `_docs/kuxf/OWNERSHIP_AND_FILE_MAP.md`; tracker rows INC-04-1 and CAP-06 (own rows)
- Dependencies: Interface agreement with the Document Capture lead W352 (mailbox first; benchmarks merged); no dependency on W381 files
- Acceptance criteria: Follows the merged precedent INC-07-1 and INC-14-1 (package, tests, packed tarball checksum recorded, flag PR); policy decisions are table-driven and covered by tests; no React Native or DOM import in the core; kill switch registered default ON with exemption check; four-language user-facing labels if any.
- Tests and validation: Package jest suite green; whole business-mobile suite green; exact-head `ci-required` green; mutation spot checks on budget math.
- Rollback: do not consume the package; previous pins unchanged; revert merge if needed.

Handoff block (16 fields, `16` section 4):
1. **objective**: Pure policy package: size and quality policy, edge and byte budgets, EXIF policy, step-down loop, adapters as ports with fakes. Uses the merged Document Capture benchmark results as inputs. Never applies to clinical originals, DICOM, wound, dermatology, dental or calibrated captures (document-capture guard classes).
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-business-mobile` (package), `mshall/kiorly-contracts` (kill switch `kuxf.<name>` as its own small PR); sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: Interface agreement with the Document Capture lead W352 (mailbox first; benchmarks merged); no dependency on W381 files
10. **ownership boundaries**: only the files listed: NEW `packages/media-optimization/**`; vendoring and lockfile changes only in the hotspot queue order of `_docs/kuxf/OWNERSHIP_AND_FILE_MAP.md`; tracker rows INC-04-1 and CAP-06 (own rows); everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: Follows the merged precedent INC-07-1 and INC-14-1 (package, tests, packed tarball checksum recorded, flag PR); policy decisions are table-driven and covered by tests; no React Native or DOM import in the core; kill switch registered default ON with exemption check; four-language user-facing labels if any.
13. **testing**: Package jest suite green; whole business-mobile suite green; exact-head `ci-required` green; mutation spot checks on budget math.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: do not consume the package; previous pins unchanged; revert merge if needed.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

## BK-06 `@kiorly/smart-forms` 0.1.0 (KUXF-11, CAP-07)
- Type: code (pure TypeScript package); risk class: MEDIUM; status: READY; validation checks exercised: V1 architecture understanding, V5 scoped change, V6 local validation, V7 PR workflow
- Objective: Pure package: draft store port, dirty-state tracking, autosave policy, input masks (Latin digits per the shared formatting contract), draft encryption port. Drafts are offline class C: not a record until the user submits and the server validates; never auto-final.
- Repo: `mshall/kiorly-business-mobile`, `mshall/kiorly-contracts` (flag PR)
- Files: NEW `packages/smart-forms/**`; tracker rows INC-11-1 and CAP-07
- Dependencies: `@kiorly/offline` 0.1.0 merged (INC-05-1) for the encryption port shape; first adopter (Clinic visit-record form) is NOT in this item
- Acceptance criteria: Classes A to E rules respected (class E refused); idempotent autosave; conflict never resolved by last-write-wins on clinical data; tests for each rule; port fakes; no storage or crypto implementation inside the core.
- Tests and validation: Package suite and full suite green; exact-head `ci-required` green.
- Rollback: unreferenced package; revert merge.

Handoff block (16 fields, `16` section 4):
1. **objective**: Pure package: draft store port, dirty-state tracking, autosave policy, input masks (Latin digits per the shared formatting contract), draft encryption port. Drafts are offline class C: not a record until the user submits and the server validates; never auto-final.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-business-mobile`, `mshall/kiorly-contracts` (flag PR); sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: `@kiorly/offline` 0.1.0 merged (INC-05-1) for the encryption port shape; first adopter (Clinic visit-record form) is NOT in this item
10. **ownership boundaries**: only the files listed: NEW `packages/smart-forms/**`; tracker rows INC-11-1 and CAP-07; everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: Classes A to E rules respected (class E refused); idempotent autosave; conflict never resolved by last-write-wins on clinical data; tests for each rule; port fakes; no storage or crypto implementation inside the core.
13. **testing**: Package suite and full suite green; exact-head `ci-required` green.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: unreferenced package; revert merge.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

## BK-07 `@kiorly/device-capabilities` 0.1.0, first slice (KUXF-16, CAP-16 and CAP-29)
- Type: code (pure TypeScript package); risk class: MEDIUM; status: READY; validation checks exercised: V5 scoped change, V6 local validation, V10 security handling, V11 deploy boundary
- Objective: Pure package: copy helper, user-initiated paste with validation (clipboard only on explicit user action), permission broker model, capability probe with absence-as-default. The registry's 12 identical files migration into `mobile-foundation` is NOT in this slice.
- Repo: `mshall/kiorly-business-mobile`, `mshall/kiorly-contracts` (flag PR)
- Files: NEW `packages/device-capabilities/**`; tracker rows INC for CAP-16 and CAP-29
- Dependencies: none
- Acceptance criteria: No clipboard read without an explicit user gesture in the type signatures; validation never logs clipboard content; probe returns an explicit UNKNOWN rather than guessing; tests prove each; platform claims limited to what fakes show (no device claim).
- Tests and validation: Package suite and full suite green; exact-head `ci-required` green.
- Rollback: unreferenced package; revert merge.

Handoff block (16 fields, `16` section 4):
1. **objective**: Pure package: copy helper, user-initiated paste with validation (clipboard only on explicit user action), permission broker model, capability probe with absence-as-default. The registry's 12 identical files migration into `mobile-foundation` is NOT in this slice.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-business-mobile`, `mshall/kiorly-contracts` (flag PR); sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: none
10. **ownership boundaries**: only the files listed: NEW `packages/device-capabilities/**`; tracker rows INC for CAP-16 and CAP-29; everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: No clipboard read without an explicit user gesture in the type signatures; validation never logs clipboard content; probe returns an explicit UNKNOWN rather than guessing; tests prove each; platform claims limited to what fakes show (no device claim).
13. **testing**: Package suite and full suite green; exact-head `ci-required` green.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: unreferenced package; revert merge.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line

## BK-08 `@kiorly/notification-actions` 0.1.0 (KUXF-18, CAP-18)
- Type: code (pure TypeScript package); risk class: MEDIUM; status: READY; validation checks exercised: V1 architecture understanding, V5 scoped change, V7 PR workflow, V10 security handling
- Objective: Pure package: notification category model, quiet payload builder (no PHI on lock screens, links through `@kiorly/deep-links` `build()` only), tap routing, action ids as opaque references. Merging the two existing `push.ts` copies is adoption work and is NOT in this item.
- Repo: `mshall/kiorly-business-mobile`, `mshall/kiorly-contracts` (flag PR)
- Files: NEW `packages/notification-actions/**`; tracker rows INC for CAP-18
- Dependencies: `@kiorly/deep-links` 0.1.0 merged (INC-09-1); W381 adoption lane owns the app resolvers, so no app files here
- Acceptance criteria: A test proves payloads contain no patient identifiers or free text; links built only through the deep-links package; unknown actions are refused; class B (idempotent acknowledgement) replay safe by key.
- Tests and validation: Package suite and full suite green; exact-head `ci-required` green.
- Rollback: unreferenced package; revert merge.

Handoff block (16 fields, `16` section 4):
1. **objective**: Pure package: notification category model, quiet payload builder (no PHI on lock screens, links through `@kiorly/deep-links` `build()` only), tap routing, action ids as opaque references. Merging the two existing `push.ts` copies is adoption work and is NOT in this item.
2. **business context**: Kiorly is one healthcare ecosystem of independent products; the founder wants more useful throughput from more agent systems without raising CI load or risk.
3. **product context**: KUXF universal experience framework or platform quality work; see `02` and the capability registry row named in the title
4. **repo and sources**: `mshall/kiorly-business-mobile`, `mshall/kiorly-contracts` (flag PR); sources `_docs/kuxf/WAVE_PLAN.md`, `OWNERSHIP_AND_FILE_MAP.md`, `CAPABILITY_REGISTRY.md`, `EXECUTION_TRACKER.md`, `_docs/agent-onboarding/05..08`
5. **current state**: NOT_STARTED, unowned: no active claim holds these files on 26 Dec 2026 (the only overlaps reported by claims-check are a phase-1-DONE lead claim and a stale broad claim, see the header of this file); re-check before claiming
6. **founder directives**: write once reuse everywhere; no Marketplace dependency; evidence labels only; no gate weakening; ar/en/fr/es; no real data; Aesthetics untouched (`05`)
7. **architecture constraints**: independent semver package, selective imports, lazy native init, ports with fakes, kill switch `kuxf.<capability>`, no Marketplace dependency (`03`)
8. **security and clinical constraints**: synthetic data only; no secrets, findings or PHI in any repo or message; clinical originals, DICOM and calibrated captures are never transformed (document capture guard)
9. **dependencies**: `@kiorly/deep-links` 0.1.0 merged (INC-09-1); W381 adoption lane owns the app resolvers, so no app files here
10. **ownership boundaries**: only the files listed: NEW `packages/notification-actions/**`; tracker rows INC for CAP-18; everything else read-only; V20.2 critical-path files, migrations and the Aesthetics track are out of bounds
11. **deliverables**: the files above, tracker row update (own row), knowledge note, FYI message
12. **acceptance criteria**: A test proves payloads contain no patient identifiers or free text; links built only through the deep-links package; unknown actions are refused; class B (idempotent acknowledgement) replay safe by key.
13. **testing**: Package suite and full suite green; exact-head `ci-required` green.
14. **deployment**: libraries: n/a (not deployed); docs and reports: n/a; any later TEST or LIVE step goes through the coordinator and the governed path
15. **rollback**: unreferenced package; revert merge.
16. **reporting**: FYI mailbox to `all` (generic subject) + tracker row update + knowledge note; four statuses reported separately; checkpoint line
