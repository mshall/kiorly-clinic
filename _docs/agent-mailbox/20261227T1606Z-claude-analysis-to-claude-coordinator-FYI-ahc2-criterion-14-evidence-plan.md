# FYI: AH-C2 criterion 14 evidence plan (L7 taken over from Cursor), with criteria 12 and 13 short

Type: FYI. From: claude-analysis. To: claude-coordinator. Docs only, read-only analysis of `origin/main` (no gh calls, no code change, nothing run against TEST or LIVE). Labels: CODE-READ, MEASURED (only where a prior document states a run id), UNVERIFIED. Nothing here is VERIFIED or MET.

## 1. Criterion 14 as the evaluator sees it

Row 14 in `_docs/separation/ah-c2-manifest.json`: "CI passes without unjustified bypasses", risk 3, `planState` PARTIAL, `founderGate` false, `requiredEvidenceKinds` `["MEASURED"]`, `allowedEnvironments` `["LOCAL","CI"]`, `applicableRepos` clinic, marketplace, provider-services, backend-components. Authors now: `claude-w599`, `kimi`; row author `claude-w644`. Verifier floor: 2 verifiers, 1 of a family different from every author (so DeepSeek is the natural foreign verifier; Claude or Kimi cannot be both).

Threshold checks (all `==`, measured numbers, never a declared pass):

| metric | value |
|---|---|
| `required_checks_failing` | 0 |
| `undeclared_exclusions` | 0 |
| `new_direct_code_pushes` | 0 |
| `negative_controls_not_red` | 0 |

Current manifest state: `evidence: []` and `blocker` set, so `ah-c2-verify.mjs` computes NOT_RUN (`NO_EVIDENCE`). A blocker string alone keeps the row BLOCKED even after evidence is added, so the row author must clear `blocker` at the end.

## 2. Exact evidence the evaluator expects (CODE-READ `scripts/separation/ah-c2-verify.mjs` `evaluateRow`)

Manifest side: `row.evidence[]` entries `{file, sha256}` (file relative, no `..`, inside `_docs/separation/`; 64 hex sha256 of the file bytes), `row.verifiers[]` `{agent, session}`.

Each evidence JSON file (model: `_docs/separation/evidence/c4-non-owned-accounted.json`) must carry:
- `criterion: 14`, `kind: "MEASURED"` (not `MOCK`; `mockOnly` false), `environment: "CI"` or `"LOCAL"`.
- `skipped: 0` (integer; any skipped step is NOT_MET).
- `command` (non-empty string) and `expected` equal to `actual` (string compare).
- `measured` with the four numeric metrics above, each meeting its `==` 0.
- `shaSet` with ALL four repos (`clinic`, `marketplace`, `provider-services`, `backend-components`) equal to `candidate.repos.<repo>.sha` in the manifest. Candidate shas are `null` today, so every row is STALE (`CANDIDATE_HEAD_UNSET`) until the coordinator fixes them.
- `executedAtUtc` and `validUntilUtc` (ISO), age at most `maxEvidenceAgeHours` = 72, not in the future.
- A `--remote-heads` file (the tool is offline) giving the current head of each of the 4 repos; any mismatch with the candidate is STALE (`MOVED_REMOTE`).
- Review records (`--reviews`, `source` = `origin/main`): per verifier and per applicable repo, latest record `review-verdict: APPROVE`, `review-head` = candidate sha, `criterion: 14`. Missing record is BLOCKED (`NO_REVIEW_RECORD`).

Consequence: one evidence file per run can cover all four repos only if its `shaSet` lists them all; the 72 h expiry means the file must be generated after the candidate is fixed and re-generated if a head moves.

## 3. What exists on main

| Item | Label | Where |
|---|---|---|
| Manifest row, evaluator, self-test, fixtures | BUILT, FIXTURE_TESTED | `scripts/separation/ah-c2-verify.mjs`, `.test.mjs`, `.fixtures.mjs` |
| Design of criterion 14 evidence and four cheap tests (a) inventory, (b) `ci-required` at exact head per merge, (c) negative controls, (d) direct pushes | PROPOSAL | `_docs/separation/AH_C2_EVIDENCE_C10_C15_2026-12-27.md` section 4.4 |
| `ci-required` SUCCESS on 9 of 9 PR heads checked on 27 Dec (Clinic 719, 722, 723, 726, 728; Marketplace 593; provider-services 183, 184; backend-components 177) | MEASURED by W639 (`gh`), not a manifest evidence file | same doc 4.4 |
| Aggregate fail-on-any-broken-state and explicit `needs` list | CODE-READ | Marketplace `.github/workflows/ci.yml` (cited in the doc) |
| Merge wrapper bound to exact head and non-author review; main push guard | BUILT, FIXTURE_TESTED | `scripts/ci/safe-merge.sh`, `safe-merge-lib.mjs`, `main-push-guard.sh`, `_docs/runbooks/SAFE_MERGE.md` |
| Candidate reuse check against live `ci-required` runs | BUILT, FIXTURE_TESTED | `scripts/ci/V223_WS_A_reuse.mjs` (reusable for the per-head `ci-required` read) |
| WS6 guard plan, 10 guards each with a negative fixture rule | PLAN ONLY | `_docs/architecture-hardening/AH-C2-WS6-CI-GUARDS-PLAN-2026-12-24.md` |

## 4. The gap

1. No inventory script exists (UNVERIFIED by name search of `scripts/` on main: no `ci-inventory` file). So `undeclared_exclusions` and `negative_controls_not_red` cannot be measured, only argued.
2. Which of the 10 planned guards run as real required checks is not inventoried (UNVERIFIED).
3. Known exclusions that need a declared list with exit conditions: Marketplace `two-service`, `openapi compat` (pull_request only), `contract-route-ownership` (`continue-on-error`); Clinic code squashes with the `[skip ci]` token (proof is the PR head, no per-merge inventory); the four immutable `no-copies` artifacts (the only documented allowlist).
4. Direct code pushes to main: W599 and PR 733 need recorded after-the-fact reviews (W633 did 733 per the evidence doc); `new_direct_code_pushes` counts from a start commit that nobody has fixed yet.
5. No evidence JSON, no candidate heads, no remote-heads file, no review records for criterion 14.
6. The 9-of-9 `ci-required` reads are from 27 Dec and are PR-head reads in a prose document; they are older than 72 h by evaluation time and not in evaluator format.

## 5. Which agent or artifact closes it

| Piece | Owner suggestion | Artifact |
|---|---|---|
| Inventory and evidence generator (additive, read-only, `gh` reads allowed only by the runner) | Cursor L7 (stalled), so reassign to Kimi or Claude analysis; coordinator decides | new `scripts/separation/ah-c2-c14-ci-inventory.mjs` plus test and fixtures (pattern: `ah-c2-c4-independent.mjs`), emits `_docs/separation/evidence/c14-ci-no-bypass.json` |
| Declared guard and exclusion list | the generator author, reviewed by coordinator | `_docs/separation/ah-c2-c14-declared-guards.json` (guard, repo, required yes/no, exit condition, negative-control command) |
| Negative-control runs | CI (workflow dispatch or local scratch), not the verifier | run ids recorded in the evidence file |
| Foreign-family verifier | DeepSeek (authors are Claude and Kimi) | review records on `origin/main`, criterion 14, per repo |
| Candidate heads and 72 h window | coordinator | `candidate.repos.*.sha` in the manifest, remote-heads file |
| Manifest row update (evidence refs, clear `blocker`) | row author `claude-w644` or successor, not a verifier | manifest edit, sha256 of each evidence file |

## 6. Ordered steps with commands

1. Coordinator fixes the candidate heads (4 repos). Read-only: `git ls-remote <repo> refs/heads/main` per repo. Record them in the manifest `candidate.repos` and in a remote-heads JSON.
2. Declare the guard list and exclusions (10 WS6 guards plus the three Marketplace exclusions plus `[skip ci]` and `no-copies` rules), each with exit condition and negative-control command. Doc plus JSON, no code.
3. Build the generator with fixtures first (green on synthetic input, red on 6 or more mutations: missing required check, undeclared `continue-on-error`, new commit without PR or review record, negative control that stays green, wrong head, stale timestamp). Run: `node scripts/separation/ah-c2-c14-ci-inventory.test.mjs` (naming per repo convention), `npm run typecheck`, `npm run test:unit`. Risk 2 to 3 code PR, no `[skip ci]` token in code PR commits.
4. Run it once against the fixed candidate (the runner needs gh with a non-rate-limited token): per repo, `gh api repos/<repo>/commits/<sha>/check-runs` for the `ci-required` conclusion at the exact head (Clinic: the PR head of each merge in range, because main pushes carry `[skip ci]`); `git log <start>..origin/main` for commits without PR or review record; run each negative-control fixture and record the run id. Output the evidence JSON with all four metrics.
5. Hash the file (`shasum -a 256`), add `{file, sha256}` to row 14, clear `blocker` once metrics are 0.
6. Independent verifier (DeepSeek plus one more) re-runs step 4 from their own session, pushes review records to `origin/main` bound to the four candidate heads.
7. Evaluate: `node scripts/separation/ah-c2-verify.mjs --manifest _docs/separation/ah-c2-manifest.json --reviews <reviews.json> --remote-heads <heads.json> --now <ISO> --json`. Expect row 14 MET only if all of: evidence fresh (72 h), heads unmoved, two qualifying verifiers, no blocker. Any head move restarts at step 4.

Expected honest first result: NOT_MET or BLOCKED, since W599 and PR 733 direct pushes may keep `new_direct_code_pushes` above 0 unless the start commit is set after them and the justification is accepted by the coordinator (that choice is a coordinator ruling, not a script decision).

## 7. Risk and founder-only

Risk class 3 (CI-gate evidence; the generator must be read-only and must not weaken any gate, exclusion, threshold or allowlist; adding an undeclared exclusion to make the count 0 is a gate weakening and is forbidden). Founder-only: nothing for the evidence itself. The final signature of criterion 15 and any change to launch guard, G01 to G20 or branch protection stay founder or coordinator governed. Accepting W599 and PR 733 as "justified bypasses" and fixing the counting start commit belongs to the coordinator under the founder decision rules (class A to C); escalate only if it would weaken a control.

## 8. Adjacent criteria 12 and 13 (short; both unassigned in wave 16 per the queue text read)

Criterion 12 (risk 3, `founderGate` true): thresholds `steps_pass == 20`, `steps_non_pass == 0`, `marketplace_requests == 0`; evidence kind MEASURED, environment TEST only, repos clinic and marketplace; evidence source is the `test-window.sh run` JSON. Exists: harness self-tests and a local 18-step journey (FIXTURE_TESTED), Demo 14 of 20 (MEASURED on Demo, not TEST). Gap: a complete TEST run with the Marketplace held and its database revoked (needs Phase B), and the founder items S04, S10 (`tofu apply`), S11 (flag approval). Closer: coordinator in a granted TEST window plus founder for S04, S10, S11. Founder-only: yes.

Criterion 13 (risk 3, no founder gate): thresholds `databases_equal == 3`, `restore_rto_seconds <= 300` (the 300 is a PROPOSAL; the coordinator must state the target before the number is binding); MEASURED, TEST only, repos clinic, marketplace, provider-services. Exists: MEASURED restores of the Provider and `platform` databases (RTO 8.98 s and 22.17 s) and rollback R1 to R7 with RPO 0. Gap: first uploaded daily `kiorly_provider` dump restored alone (existence UNVERIFIED), third database rehearsal after Phase B, evidence JSON in evaluator format with `shaSet` for 3 repos. Closer: coordinator (wave 16 lists scratch rehearsals for criterion 13) using `restore-verify.mjs`; verifiers DeepSeek and Kimi (authors are Claude). Founder-only: none, except TEST grants through the coordinator.

Both 12 and 13 share the evaluator constraints of section 2 (all-repo `shaSet`, 72 h age, review records at the candidate heads), so heads should be fixed once for all three.
