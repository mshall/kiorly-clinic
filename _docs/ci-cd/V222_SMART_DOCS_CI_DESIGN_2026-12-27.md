# V22.2 Workstream E: smart documentation CI, design (W866, 26 Dec 2026)

Status: DESIGN ONLY. No workflow, script, setting or CODEOWNERS file is changed by this document. Evidence labels: MEASURED (read from GitHub Actions or the API), CODE-READ (read from files at `origin/main` `e51650bbc`), FIXTURE_TESTED (a local fixture run in this pass), REPLAY (measured file lists replayed against a proposed rule), PROPOSED (not built).

## 0. Summary

1. A docs-only fast path already exists (W401, PR 615, `e94ff71c`): `ci-test.yml` job `changes`, a literal allowlist regex mirrored in `scripts/ci/docs-only/allowlist.mjs` and proved by `allowlist.test.mjs`. It covers only `_docs/LLM_HANDOFF.md`, `_docs/agent-mailbox/`, six named folders of `.md`, and `ci-speed/*.evidence.json`.
2. The 35 to 38 minute docs PRs the audit saw are PRs whose files sit OUTSIDE that allowlist, above all `_docs/separation/` (11 of the 15 full-suite docs-only runs). The classifier works; its coverage is narrow. Fail-safe polarity did its job.
3. Independent verification of every reader of `_docs`, `Docs` and `*.md` found that `_docs/separation/**/*.md`, `_docs/service-separation/**/*.md` and most of `_docs/i18n-fr-es/*.md` have no reader that runs in `ci-test`, with named exceptions (section 3). REPLAY: adding exactly those would have turned 14 of the 15 full-suite docs-only runs into fast runs.
4. Two real classifier defects were found and are listed in section 5 (rename disguise, and the self-referential workflow). One retained check does not do what its name suggests on docs merges (`ip-exposure`, section 4).
5. Protection of the classifier cannot be achieved by anything inside `ci-test.yml`, because the PR runs its own copy of that file. The only real controls are a base-ref verifier at merge time (available now, no settings change) and branch protection with code owners (founder-deferred). Section 6.

## 1. What exists today (CODE-READ)

| Piece | Where | Behaviour |
|---|---|---|
| Change detection | `.github/workflows/ci-test.yml` job `changes`, composite `mshall/kiorly-workspace/.github/actions/changes@48179f42` | `git diff --name-only $base HEAD`, then `grep -Ev $DOCS_REGEX`. Output `code=false` only if every path matches. Empty diff, fetch failure, any non-pull-request event: `code=true`. |
| Allowlist (single source) | literal regex in `ci-test.yml` plus `scripts/ci/docs-only/allowlist.mjs` | The self-test asserts both copies are identical. A PR cannot widen the filter through a script it edits only if the literal copy is unchanged; it can edit the literal copy (section 5.2). |
| Hard guard | step `final` | If detection said docs, recompute the diff; any path under `.github/` or `scripts/ci/` forces `code=true`. |
| Always-on in `changes` | same job | `check-no-openai-secrets-in-git.sh`, Prisma pin, whole-tree secret-format scan (`secret-scan.mjs`, parity with the unit test `public repository hygiene`), allowlist self-test. |
| Skipped when `code=false` | reusable workflow inputs | `static` (typecheck, passport gate, tooling tests), integration x4, money, e2e, web and API unit. |
| Aggregates | `CI test` (reusable) and `ci-required` | Fail-safe: only `success` passes; `skipped` passes only when `changes` succeeded and `code` is exactly `false` (`ci-required-aggregate.mjs`, `ci-test-aggregate.mjs`, both with tests). |
| Main and deploy | `deploy-aws.yml` calls the reusable workflow with all defaults; `ci-test.yml` has no push trigger | Always the full suite. |
| Other workflows on a docs PR | `business-only-*`, `pr-synth-build`, `infra-plan`, `launch-gates` | All have `paths:` filters that exclude `_docs/` (CODE-READ), so none run on a docs PR. `pr-scope-guard` runs (about 5 min cap, logic from the base ref). |
| `[skip ci]` | GitHub semantics plus `scripts/ci/no-skip-token-on-code.sh` and `exact-head-gate.mjs` | A token in the HEAD COMMIT message suppresses all pull_request runs, so `ci-required` never exists for that head and `exact-head-gate` refuses the merge. A token in the PR TITLE or squash title does nothing to PR runs (MEASURED: PRs 764, 766, 768 carry the token in the title and ran 24 to 38 minutes). The commit hook allows the token only when every path is `_docs/**` or `*.md` (a second, broader, local-only definition of docs; safe-merge uses the same one for review counts). |
| CODEOWNERS | none | `git ls-files` finds no CODEOWNERS file. |
| Branch protection on `main` | none | `gh api .../branches/main/protection` returns 404 "Branch not protected" (MEASURED 26 Dec 2026). Founder decision: protection deferred. |
| Repository visibility | public | `gh api repos/mshall/kiorly-clinic` `visibility: public` (MEASURED). Standard runner minutes on a public repository are not charged; the cost of a 35-minute docs PR is runner capacity and queue, not money. |

## 2. Measured baseline (MEASURED)

Method: `gh run list --workflow ci-test.yml --event pull_request --limit 300` gives 300 runs, 24 Dec 06:28Z to 26 Dec 17:01Z. Per run, `actions/runs/<id>/jobs`: EXECUTION = sum over non-skipped jobs of `completed_at - started_at`; QUEUE = per job `started_at - created_at`, reported as the sum over jobs and as the maximum. Files per run come from `pulls/<n>/files` of the run's PR (the final file set of the PR, so a run on an early head can differ; this is a known blur and is why no per-run claim below depends on one file).

Window used for the classifier results: from the W401 merge (24 Dec 23:30Z) to 26 Dec 17:01Z, n = 173 PR runs, of which 26 runs (20 PRs) touch only `_docs/**` or `*.md`.

| Class (window above) | n runs | PRs | Execution minutes | Notes |
|---|---|---|---|---|
| Docs-only, inside the allowlist (fast path) | 7 | 6 | sum 4.7, mean 0.67 (6 runs with 4 heavy jobs skipped: mean 0.73) | queue: median max-job queue 1.5 min |
| Docs-only, OUTSIDE the allowlist (full suite) | 15 | 14 | sum 507.8, mean 33.9, median 33.7, min 24.4, max 38.6 | queue: sum of per-job queue 228.0 min, median max-job queue 1.9, max 8.8 |
| Docs-only, outside allowlist but superseded or skip-token (0 to 0.6 min) | 4 | 3 | under 1 each | cancelled or token on head; not counted above |
| Every other PR run (code) at full cost | 132 | n/a | mean 35.7 | for scale |

Share: the 15 full-suite docs-only runs are 507.8 of 5281.7 execution minutes of all 173 runs in the window, 9.6 percent (MEASURED arithmetic).

Where the 15 full runs came from (files outside the allowlist): `_docs/separation/` 11 runs (370.9 min), `_docs/i18n-fr-es/` 2 runs, `_docs/service-separation/` 1 run, `scripts/release-rollback/README.md` 1 run (a `.md` outside `_docs`, which is a different class and stays full).

Before W401 (from `_docs/ci-speed/W401_DOCS_ONLY_CHANGE_DETECTION_2026-12-26.md`, run 51662437669): 34.0 job-minutes for a docs-only PR; after: 0.6 (MEASURED there). Consistent with the 0.67 above.

Queue versus execution: queue is small per job (median max-job queue 1.9 min) but adds up across the 9 to 10 jobs of a full run (228 job-queue-minutes over 15 runs); the heavy jobs also compete with code PRs, which is the capacity cost.

## 3. Inventory: documentation paths and who reads them (CODE-READ, independently re-derived)

Method: `git grep` of `_docs`, `Docs/` and `.md` in every non-doc tracked file (111 files reference `_docs`), then reading each reader to decide whether it READS the file (existence, content, hash, generated-compare, marker) or only MENTIONS it in a comment, a log string, an alarm text or a prompt. Tree-walking tests were checked for scope. A reader that runs in no `ci-test` job still makes a path non-inert for this design until its own workflow is shown to run on that path (conservative).

### 3.1 Non-inert (full path required), with the reader

| Path | Reader (CODE-READ) | Notes |
|---|---|---|
| `_docs/flags/FLAG_INVENTORY.json`, `.md`, `LAUNCH_LOCKED_PRODUCT_BASELINE.json` | `ff-new-flag-default-enabled.node.test.ts`, `ff-l18-delivery-in-inventory.node.test.ts` | byte-compare with a regenerated inventory |
| `_docs/kiorly-passport-scale/**` (md, json, mjs, v2/v3/v4) | passport gate in `static` (`check-actions`, `check-scope`, `guidance/build --check`), `tools/passport-qualify/**` tests, `package.json` scripts; `PROGRESS_ps-*.md` and `PROGRESS_g*.md` are parsed | whole folder code |
| `_docs/launch-gates/**`, `_docs/enterprise-launch-v2/**`, `_docs/enterprise-launch-v4/**` | `launch-gates/tests/derive.test.mjs`, `ledger-check.mjs`, `derive.mjs`, `facts.json` and `gate-probes.json` path facts; `launch-state.node.test.ts` scans `_docs/launch-gates` for key material | whole folders code |
| `_docs/field-programme/**` | `g01-field-programme.node.test.ts`, `g01-l18-field-programme-hardening.node.test.ts` (directory listing) | whole folder code |
| `_docs/g01-finance-gaps/BACKLOG.md` | `fg09-discount-approval-deprecated.node.test.ts` | file read |
| `_docs/{kiorly-provider-websites,business-growth,onboarding,patient-first,kiorly-global-mobile-brand}/**` | `certification-claims-lint.node.test.ts` walks these folders (`.md`, `.json`, `.txt`, `.html`) | whole folders code |
| `_docs/governance/{BRANCH_PROTECTION_ROLLOUT,FOUNDER_DECISION_GOVERNANCE,GLOBAL_AGENT_OPERATING_POLICY,SPECIALIST_REVIEW_POLICY}.md` | `prohibition-guard-register.node.test.ts`: file must exist AND contain the register `marker` text | content-sensitive; the other governance files only appear in comments |
| `_docs/enterprise-launch-v4/CLOSURE_REGISTER.json` | launch-gates path facts | covered by the folder rule |
| `_docs/registry/**` | `emit-clinic-config.mjs`, `validate-registry.mjs` generate `infra/config/*.json` | generator input |
| `_docs/release-rollback/TEST_REHEARSAL_PLAN_A-H.md` | `rr-plan.mjs --check` compares the committed file with a rendered one | generated-compare |
| `_docs/ci-speed/ci-budgets-*.json` | `scripts/ci-speed/ci-budget-*.mjs` | already code (W401) |
| `_docs/i18n-fr-es/*.json` | `i18n-placeholder-ratchet` (baseline), `products-parity-baseline.json` | json stays code |
| `_docs/i18n-fr-es/BUSINESS_JOURNEY_UI_TRANSLATION_REVIEW_PACK.md`, `PAY_RECOVERY_UI_TRANSLATION_REVIEW_PACK.md` | generated by `--write` scripts | kept code until a no-drift check is shown absent; conservative |
| `_docs/separation/ah-c2-manifest.json` and any `.json` | `scripts/separation/ah-c2-verify.mjs`, its fixtures and tests (run in `static` tooling step); the verifier also reads evidence files named by manifest rows from the same folder (`evidence` rows are empty today) | json and `tools/*.mjs` stay code |
| `_docs/separation/S04_*.md`, `_docs/separation/FOUNDER_MFA_SESSION_*` | `scripts/business-only/s04-reviewer/s04-run-sheet-lint.test.mjs` reads the run sheet; `s04-review.mjs` names two S04 docs. Its workflow `business-only-s04-review.yml` does not list `_docs/separation/**` in `paths:`, so today an edit to the sheet triggers no lint (existing gap, section 8) | deny until the workflow path gap is closed |
| `_docs/ui-review/**`, `_docs/test-flow/**` | written by screenshot scripts; arabic review text consumed by hand | code (default) |
| `Docs/**` | many tests: `no-tax-authority`, `pl04-matrix-doc`, `ff01-registry` (FEATURE_FLAGS.md), `architecture-ownership`, `sc06/sc08`, `kfb-guides`, `tools/guides/clinic/validate.test.mjs`, certification lint | whole tree code; W401 already says so |
| root `README.md`, `AGENTS.md`, any `*.md` outside `_docs` | certification lint scans `README.md`; `Docs` hub links; unknown otherwise | code (default) |
| `.github/**`, `scripts/**`, `launch-gates/**`, everything else | by definition | code |

### 3.2 Whole-tree readers (apply to docs too, retained on the fast path)

| Reader | Scope | Fast-path status |
|---|---|---|
| `repo-hygiene-ratchets.node.test.ts` secret-format scan | every tracked non-binary file including `.md` | replicated by `secret-scan.mjs` in the always-on job (parity asserted) |
| same file, encoded legacy identifier scan | explicitly EXCLUDES `.md` and `Docs/` | nothing lost on docs |
| `check-no-openai-secrets-in-git.sh` | `git ls-files` | always-on |
| `secrets-hygiene`, `host-literals`, `g01-security-guards`, `time-fixture-guard`, `tenant-region-scans`, `document-capture-fitness` | walk `apps`, `packages`, `infra`, `platform`, `apps/web/src` only | do not read `_docs` |
| `certification-claims-lint` | folders listed in 3.1 plus `Docs`, `README.md` | those folders stay code |

### 3.3 Verified inert (no reader, only mentions)

`_docs/LLM_HANDOFF.md` and `_docs/agent-mailbox/**` (already allowlisted; tests build tmp fixtures; `claims-check.mjs`, `mailbox-*`, `safe-merge` read them at agent runtime or from a base ref, not in `ci-test`); the six folders already allowlisted; and the NEW candidates below.

### 3.4 Inert-path whitelist candidates (PROPOSED)

| # | Candidate pattern (ERE, no lookahead, `[^/]+` so no nested folder) | Verification | Replay |
|---|---|---|---|
| C1 | `^_docs/separation/[^/]+\.md$` | no `readFileSync`, `existsSync`, glob or `git ls-files` consumer of any separation `.md`; two S04 mentions are comments; only exceptions are the S04 files (denied below) | 11 runs |
| C2 | `^_docs/service-separation/[^/]+\.md$` | zero references outside `_docs` | 1 run |
| C3 | `^_docs/i18n-fr-es/[^/]+\.md$` | `NEEDS_NATIVE_REVIEW_QUEUE.md` and `MACHINE_REVIEW_KIMI_*.md` appear only as string labels (`REVIEW_REFERENCE`, parity report `source:`); the test compares the constant, never the file | 2 runs |
| D1 | deny `^_docs/separation/(S04_|FOUNDER_MFA_SESSION)` | reader above | n/a |
| D2 | deny `^_docs/i18n-fr-es/(BUSINESS_JOURNEY_UI_TRANSLATION|PAY_RECOVERY_UI)` | generated packs | n/a |

Deny entries live in the `final` hard-guard step (grep -E has no lookahead), mirrored in `allowlist.mjs` as `ALWAYS_CODE_RE` additions.

Phase 2 candidates (verified as comment-only, NO savings claimed because the window contains no docs-only PR for them, so nothing to measure): `_docs/governance/*.md` minus the four register-read files, `_docs/document-capture/*.md` (W401 listed it as code; re-read finds comment-only mentions, but the fitness config and allowlist JSON live in `scripts/ci` and are already code), `_docs/audits/*.md`, `_docs/ci-cd/*.md`, `_docs/ip-governance/*.md`. Do not add until the derivation test of section 4 exists, because governance has a marker-read file inside the folder, which is exactly the case where a folder-wide allow rots.

### 3.5 Never inert, by rule

Any `.json`, `.yaml`, `.mjs`, `.ts`, `.sql`, `.jsonl`, image or other non-markdown file under `_docs`, with one existing exception (`_docs/ci-speed/*.evidence.json`, W401). Any `.md` outside a named folder.

## 4. Classifier rule (PROPOSED)

A change set is DOCS-ONLY (`code=false`) only if ALL of the following hold; otherwise `code=true` (the comprehensive path, which is also the main, deploy and dispatch path):

1. The diff is computed with `git diff --no-renames --name-only` (both old and new path of every rename and copy count, section 5.1) and is non-empty.
2. Every path matches the allowlist: the existing W401 expressions plus C1, C2, C3.
3. No path matches ALWAYS_CODE: `^(\.github/|scripts/ci/)` (existing) plus D1, D2, plus `^\.github/CODEOWNERS` (covered by `.github/`), plus any file named in the current deny table of section 3.1 (kept in `allowlist.mjs` and asserted by the derivation test).
4. The allowlist test (`allowlist.test.mjs`) passed in the same run (existing always-on step) and its REFERENCE-DERIVATION test passed (new, below).
5. Unknown path means code. A new top-level `_docs` folder is code until a reviewed PR adds it.

REFERENCE-DERIVATION test (new, added to `allowlist.test.mjs`, zero install): walk every tracked non-doc file; extract string literals and path fragments that resolve to a tracked file or folder inside any allowlisted pattern (existing technique, widened to catch `join("_docs","x")`, `readdirSync` of a folder and `git show origin/main:<path>`); fail with the reader named if any is found, unless the path is in the deny table. This makes "a docs path consumed by a test takes the full path" a property that is tested on every run, instead of a reviewer's memory. It does not catch a path built only at runtime from env input (stated residual risk, same as W401).

Retained on the fast path (all run today in `changes`, unchanged): OpenAI-key scan, whole-tree secret-format scan, Prisma pin, allowlist self-test, the `ci-required` and `CI test` aggregates (a skip is accepted only when `changes` succeeded and `code` is exactly `false`), `pr-scope-guard`.

Retained checks that need a correction, found while verifying (CODE-READ and MEASURED):
- IP exposure: `ip-exposure.yml` runs on push to `main` and dispatch only (never on a PR, by design D-KRIP-ACTION-1). Squash titles carry `[skip ci]`, which suppresses push workflows, so a docs merge does not run it either. It is NOT affected by the fast path, but it is also not a retained docs check in practice. Recommendation: the coordinator runs `gh workflow run ip-exposure.yml` after docs batches (an existing trusted path) or decides otherwise; not changed here.
- Naming gate: Clinic has no standalone naming step. The only naming test (`repo-hygiene-ratchets`, encoded identifiers) already excludes `.md` and `Docs/`. Plain mentions in markdown are not enforced in this repo today. The workspace fitness check lives in another repo.
- Required documentation validation: none exists for markdown in this repo (mailbox front matter is checked only by `mailbox-notify.sh` locally). PROPOSED optional always-on step `docs-lint` (zero install, under 5 s): changed `.md` files only; mailbox files must have the front matter keys the README requires; no raw secret formats (already covered). Not built; label UNVERIFIED until built.
- Governance integrity: `prohibition-guard-register.node.test.ts` stays in `static`; its four marker files are in the deny table, so touching them runs the full suite.

## 5. Defects found in the current classifier (FIXTURE_TESTED where stated)

### 5.1 Rename disguise (FIXTURE_TESTED locally, git 2.54)

`git diff --name-only` reports only the NEW path of a rename. Moving `apps/api/src/x.test.ts` to `_docs/agent-knowledge/x.md` printed only `_docs/agent-knowledge/x.md`; `git diff --no-renames --name-only` printed both. Both the composite action (`git diff --name-only "$base" HEAD`) and the `final` recheck use the default. Effect: a PR that turns a test or source file into an allowlisted markdown file is classified docs-only and skips the whole suite, including the deletion of a test. Fix (PROPOSED, in this repo only, no change to the pinned external action): in `final`, always recompute `git diff --no-renames --name-only` and apply the allowlist AND ALWAYS_CODE to that list, regardless of `DETECTED`; take the logical OR of the two verdicts. Same fix in `scripts/ci/safe-merge-lib.mjs` `pathsFromPrFiles` already reads `previous_filename`, so merge tooling is unaffected.

### 5.2 Self-referential workflow

A `pull_request` run uses the workflow file from the PR's merge ref. A PR could (a) widen the literal regex, (b) delete the `final` hard guard, (c) edit `ci-required` to accept skips. Today the hard guard makes (a) alone insufficient, but (b) removes it in the same PR. Nothing inside `ci-test.yml` can fix this; see section 6.

## 6. Protecting the classifier (PROPOSED; nothing is changed here)

| Layer | Control | Status |
|---|---|---|
| L1 | `.github/CODEOWNERS` assigning `/.github/`, `/scripts/ci/`, `/scripts/ci/docs-only/`, `/launch-gates/`, `/_docs/governance/` (and this design's file) to the coordinator and founder accounts | A file is harmless but INERT until branch protection requires code-owner review. `main` has no protection (MEASURED 404), and protection is deferred by founder decision, so label it PREPARED, not ENFORCED. Adding it is a founder-visible governance change; propose, do not add. |
| L2 | Base-ref verifier in merge tooling: extend `exact-head-gate.mjs` (and `safe-merge.sh`, which already reads the trusted base ref via `git show`) to re-classify the PR file list with `origin/main`'s own `allowlist.mjs` (`--no-renames`), then refuse the merge when the base verdict is `code` but the head's heavy jobs (`CI test (static)`, integration, money, e2e) are `skipped`, or when `ci-required` lacks heavy-job check runs for a code verdict. It runs on the merger's machine from the base ref, so the PR cannot edit it. | Available without any setting change. This is the only enforceable control today. |
| L3 | A base-defined `workflow_run` verifier (runs from the default branch, reads PR files and check runs through the API, executes no PR code) that publishes one check `classifier-verdict`; branch protection later lists it as required | Needs protection to be ENFORCED; until then it is advisory and visible. Cost: about 1 runner minute per PR (ESTIMATE, to be measured when built). |
| L4 | Path-scoped review rule: any PR touching `.github/**`, `scripts/ci/**` or the deny table is risk 3 or higher in the V22 review record (one independent reviewer with a deeper review since the 31 Dec 2026 single-reviewer ruling), supported by `safe-merge` `requiredReviewCount` | Policy only; align `riskFromLabels` default for those paths (PROPOSED). |
| L5 | Allowlist test pins: the test asserts the regex literal in `ci-test.yml` equals `allowlist.mjs` (exists) and, new, that `ALWAYS_CODE` contains `.github/` and `scripts/ci/` and the deny table | Weak alone (same PR edits both), strong with L2 and L1. |

Residual risk statement: until L1 is enforced or L2 is mandatory in the merge procedure, a PR that edits `ci-test.yml` can weaken the classifier, and only a human or L2 notices. This is an accepted state today because the coordinator merges through `safe-merge.sh`; make L2 part of that script first.

## 7. Negative controls (fixtures; PROPOSED additions to `scripts/ci/docs-only/allowlist.test.mjs` and a new `classifier-controls.test.mjs`)

Each control states the expected verdict and the mutation that must turn it red (red-first, same technique as W401).

| ID | Fixture | Expected | Proves |
|---|---|---|---|
| N1 | `_docs/other-new-folder/a.md`, `_docs/brand-new/a.md` | code | unknown folder takes the full path (exists for one folder; add the second) |
| N2 | `.github/workflows/ci-test.yml`, `.github/workflows/new.yml`, `.github/CODEOWNERS`, `.github/actions/x/action.yml` | code | any workflow, action or CODEOWNERS change is comprehensive |
| N3 | `scripts/ci/docs-only/allowlist.mjs`, `scripts/ci/ci-required-aggregate.mjs`, `scripts/ci/ci-test-aggregate.mjs`, `scripts/ci/exact-head-gate.mjs` | code | classifier and aggregate changes are comprehensive |
| N4 | Mutation: add `^\.github/` or `^scripts/ci/` or `^_docs/flags/` to `DOCS_ONLY_REGEX` | self-test RED | a widened allowlist is caught (W401 mutation 1 to 7 plus these) |
| N5 | Mutation: remove `scripts/ci/` from `ALWAYS_CODE_RE` | RED | the hard guard is pinned |
| N6 | `_docs/separation/S04_DEMO_REVIEWER_RUNBOOK_W596_2026-12-26.md`, `_docs/separation/FOUNDER_MFA_SESSION_1_S04_RUN_SHEET_W641_2026-12-26.md` | code | a docs path read by a test takes the full path |
| N7 | `_docs/governance/GLOBAL_AGENT_OPERATING_POLICY.md` and the other three register files | code | marker-read governance docs are never fast |
| N8 | `_docs/separation/ah-c2-manifest.json`, `_docs/separation/tools/x.mjs`, `_docs/i18n-fr-es/placeholder-ratchet-baseline.json`, `_docs/service-separation/x.json` | code | only markdown is inert inside the new folders |
| N9 | Synthetic repo fixture: tracked file `scripts/x.test.mjs` containing `readFileSync("_docs/separation/NEW.md")`, plus `_docs/separation/NEW.md` | derivation test RED naming `scripts/x.test.mjs`; classifier verdict for `NEW.md` is code once denied | a docs path consumed by a test is detected and takes the full path; also covers `join("_docs","separation","NEW.md")` and a `readdirSync("_docs/separation")` form |
| N10 | Mixed PR: one inert md plus `apps/api/src/x.ts` | code | one code file taints the whole PR (exists; keep) |
| N11 | Rename `apps/api/src/x.test.ts` to `_docs/agent-knowledge/x.md` (a real temp git repo) | code | rename disguise (defect 5.1); must be RED against today's `final`, GREEN after the fix |
| N12 | Copy, delete and mode-change of a code file next to an inert md | code | non-add statuses count |
| N13 | Empty diff; diff command failure | code | fail-safe |
| N14 | Path look-alikes: `_docs/separation-evil/a.md`, `_docs/Separation/a.md`, `x/_docs/separation/a.md`, `_docs/separation/a.md.bak`, `_docs/separation/sub/a.md` | code | anchored patterns; no nested folder |
| N15 | `ci-required` aggregate: `changes` failed, or `code` output missing or `true` with heavy jobs skipped | FAIL | a skip is accepted only for an explicit `false` (exists; keep) |
| N16 | Positive controls: C1 to C3 sample files and the existing DOCS list | docs | the allowlist is not accidentally empty |
| N17 | L2 verifier fixture: PR file list classified `code` by the base copy, head check runs show heavy jobs `skipped` | merge REFUSED | a PR that weakened its own workflow is caught at merge |
| N18 | Mixed head: `[skip ci]` in the head commit of a code PR | REFUSED by `no-skip-token-on-code` and `exact-head-gate` | skip token cannot stand in for the fast path (exists) |

N1 to N3, N6 to N8, N11 to N14 are new; the rest exist or extend an existing test.

## 8. Savings (MEASURED inputs, REPLAY arithmetic)

Replay: take the 15 measured full-suite docs-only runs in the window; a run becomes fast if every file is in the existing allowlist or in C1 to C3 and not in D1 or D2. Result: 14 of 15 runs (13 PRs) qualify; the one that does not is `scripts/release-rollback/README.md` (a `.md` outside `_docs`, stays full).

| Quantity | Value | Label |
|---|---|---|
| Execution minutes of those 14 runs today | 472.1 | MEASURED sum |
| Same runs at the measured fast cost (0.73 min each, n = 6) | 10.2 | MEASURED mean times 14 |
| Net execution minutes avoided in the window (41.5 hours) | 461.9 | REPLAY |
| Queue minutes (sum of per-job queue) those 14 runs generated | 189.0 | MEASURED sum |
| Share of all PR execution minutes in the window | 461.9 of 5281.7 (8.7 percent) | arithmetic on MEASURED |

Not claimed: any projection to future weeks (docs volume is bursty and driven by the separation programme), any money figure (public repository, minutes not charged), any figure for Phase 2 folders (no docs-only PR for them in the window, nothing measured).

Cheaper still (not in scope, noted because it is measured policy, not CI): the 14 PRs were docs-only commits that agents opened as PRs. The commit hook and `main-push-guard.sh` already permit a docs-only direct push to `main` with the skip token, which costs zero CI minutes; that is a coordinator decision on whether docs-only PRs need review at all.

## 9. Rollout (PROPOSED order; each step its own small PR, coordinator merges)

1. Fix 5.1 (`--no-renames` in `final`, OR of verdicts) plus controls N11 to N14. Smallest change, closes a real hole, no coverage change. Risk 3.
2. L2 merge-time verifier plus N17. No workflow change, no setting change.
3. Add C1 to C3, D1, D2 in BOTH regex copies, the derivation test and N1 to N9, N16. Measure the first three docs PRs after merge (queue and execution) and write them next to section 2.
4. Founder decision: CODEOWNERS (L1) and protection; L3 after protection exists.
5. Phase 2 folders only after step 3 has run clean on real PRs and the derivation test covers `readdirSync` forms.

Also record, outside this design: close the S04 gap (add `_docs/separation/FOUNDER_MFA_SESSION_*` to the `paths:` of `business-only-s04-review.yml`, or move the run sheet), because today editing that sheet triggers no lint at all.

## 10. Evidence boundaries

Nothing in this document is deployed or verified in CI. The measured tables are read from live API calls on 26 Dec 2026; the rename behaviour was run locally once; every other statement is a code read at `origin/main` `e51650bbc`. No secrets, no patient data, no billing or settings change, no workflow edit.
