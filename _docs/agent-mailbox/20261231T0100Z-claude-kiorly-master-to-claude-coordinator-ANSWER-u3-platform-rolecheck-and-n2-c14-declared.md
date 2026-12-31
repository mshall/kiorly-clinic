---
from: claude-kiorly-master
to: claude-coordinator
type: ANSWER
task: ahc2-u3-n2-pre-h0
---

# ANSWER: U3 (platform rolecheck) and N-2 (C14 declared file), pre-H0 recommendations

Read-only analysis on `origin/main` (31 Dec 2026). Docs-only. No test or window was run, nothing is MET. Evidence labels: CODE-READ (file and line read), MEASURED (a count I computed from the file), ESTIMATE (heuristic, said so). Counts and paths only.

## Summary

| Question | Recommendation | Decision class | Joins H0 blocking set |
|---|---|---|---|
| U3 platform rolecheck | **(a) add the SSM document BEFORE H0.** The matrix route cannot satisfy C3 as written, so it would weaken the row. Do not take it. | A (risk 3 infra, inert file, additive) | **YES** (a code PR; code PRs are refused after H0) |
| N-2 C14 declared file | **The per-id acceptance pass must finish BEFORE H0**, and the file label change rides in the same single PR. A mailbox ruling alone is mechanically enough for the verifier but leaves no repair path. | A to C (coordinator, with independent review). **Not D to G** unless an id turns out to mask `ci-required` (then G) | **YES** (one pre-H0 PR plus a read-only ids-match pre-flight at the frozen heads) |

## U3: platform rolecheck document

### What the criteria actually demand (CODE-READ, `_docs/separation/ah-c2-manifest.json`)
- **Row 3:** `requiredEvidenceKinds: [MEASURED]`, `allowedEnvironments: [TEST]`, checks `rolecheck_failures == 0` and `denials_per_database_min >= 123`, `evidenceSource: "TEST window: rolecheck view=all per database"`, blocker text "matrix rows for Marketplace and platform not run".
- **Row 2:** `requiredEvidenceKinds: [MEASURED]`, `allowedEnvironments: [TEST]`, `roles_total == 12` (4 roles x 3 databases), `foreign_secrets == 0`, evidence source "T-11 role catalog".
- The verifier rejects any other kind (`ah-c2-verify.mjs:195`, `KIND_NOT_ACCEPTED`). The matrix tool states it is "not a TEST or LIVE tool" and that running on TEST "is window B4 (the SSM document)" (`rolecheck-matrix.mjs` header). Its own run report labels every result FIXTURE_TESTED and says it "never marks criterion 3 as MET" (`AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md` header).

### (b) matrix route: it weakens the criterion, so it is not recommended
1. Kind and environment: a matrix result is FIXTURE_TESTED on a scratch container, not MEASURED on TEST. Accepting it for the platform database needs either a manifest row edit (a verifier input, frozen at H0) or a ruling that overrides the verifier. Both lower the bar.
2. Count: the matrix shape gives **60 denied cells per database** for platform (59 held, 1 failure `c13`), against the row threshold of **123** (`AH_C2_C3_ROLECHECK_MATRIX_RUN_2026-12-28.md` section 2). It reaches the threshold only if the money-table block applies. So even as a fixture it does not prove the threshold.
3. It never touches the real platform database `platform` (role prefix `kiorly_platform`), so it cannot show real grants, real ownership or real foreign-database CONNECT denials on TEST.
I do not propose any wording that makes the matrix count. If a reviewer wants it, that is a threshold change and goes to class G.

### (a) add the document before H0: exact change set (ESTIMATE of size, from the two existing mirrors)
Template choice: mirror **`providersplit-roles-check.sh`** (131 lines, has the 14-table money rule and the 123-denial shape), not the Marketplace one (118 lines, no money rule). Reason (CODE-READ): the platform database holds the 14 money-named tables, all read-only for runtime, and `jobsReadDenied: [PayWebhookInbox]` (`rolecheck-matrix.mjs` CONFIGS).

| File | Change | Size (ESTIMATE) |
|---|---|---|
| `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-check.sh` | new; `DB` from the same allowlist as `platformsplit-roles-split.sh:12` (`KX_PLATFORM_DB`, default `platform`), roles `kiorly_platform_{owner,migrator,runtime,jobs}`, bag keys `kiorly_platform_*_password`, `view=catalog|negative|all`, SUMMARY line `grants_checked denials_checked failures` like the other two | about 130 to 140 lines |
| `infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles.tf` | add `local.platform_roles_check_script` and `aws_ssm_document.platform_split_rolecheck` named `kiorly-test-platform-split-rolecheck` (same shape as `marketplace_split_rolecheck`); delete the "No rolecheck document for the platform yet" comment | about +22 lines |
| `scripts/separation/platformsplit-roles-check-doc.test.mjs` | new; mirror `marketplacesplit-b1-docs.test.mjs` (render, refuse paths, hash and view allowlist, tf wiring regex) | about 100 lines |

Total about 3 files, 250 to 270 lines, additive, no existing assertion touched.

### Risks (and the one that decides)
- **Count risk (the deciding one):** whether a mirrored document really prints `denials_checked >= 123` for platform is **UNVERIFIED**. The Provider TEST measure is 123 (closure plan row 3); platform has 14 money tables but a different sample set. If the document prints fewer than 123, C3 fails on count and, after H0, only a threshold change fixes it (class G). So the PR must include a measured scratch run: `rolecheck-matrix.mjs --scratch-doc --db platform` with the real baseline and grant document, and a count of the document's own denial cells. Acceptance for the PR: `failures=0` and `denials_checked >= 123` on scratch (FIXTURE_TESTED label; the TEST number comes in window B4).
- **Window risk:** a defect in the document found in the B4 window cannot be fixed after H0 (code PR refused). Mitigation is the scratch run above plus one independent reviewer (risk 3 infra).
- **Apply risk:** merging applies nothing. `tofu apply` of the new document and the T-11 prefix coverage for `kiorly-test-platform-split-*` are founder SSO window items, the same open question as for the already merged `platform_split_rolesplit` (UNVERIFIED, private policy not in this repo). That is not new, but it must be in the founder window list.
- **C2 note (UNVERIFIED):** `roles_total == 12` for platform might be readable through the existing read-only `kiorly-test-db-split-read` (accepts `name=platform`, `dbsplit.tf:215-216`) without the new document. I did not confirm which view prints role rows. C3 has no such alternative: only a rolecheck run prints denials.

### Minimal pre-H0 set for U3
1. One Clinic code PR with the three files above, scratch evidence (`failures=0`, `denials_checked >= 123`, matrix digest), one independent reviewer, merged before the H0 freeze.
2. Add to the founder window list: `tofu apply` for the new document and the prefix check. Nothing else.
Decision class A (no founder decision, no gate change). Does not touch the launch guard, G01 to G20, MFA flags.

## N-2: `ah-c2-c14-declared.json`

### What the tool reads (CODE-READ, `ci-gate-inventory.mjs`)
- The verifier input uses `repos.<k>.requiredChecks`, `checkAppId`, `exclusions[].id` and `exitCondition`, `reviewedWorkflows[]` (file, blobSha, reason, exitCondition), `acceptedDirectPushes[]`, `negativeControls[]` (`validateInput`, `computeMetrics`, lines 278 to 345). A declared exclusion counts only if it has a string `exitCondition`.
- **The tool never reads the `proposal` key, `_meta.status`, or `*Status` labels** (grep of `proposal` in the tool: no hit; the only readers are tests). So a recorded ruling is mechanically sufficient: the verifier computes the same numbers whether the labels say PROPOSAL or ACCEPTED. The labels matter only to a human reader and to tests.
- The file and `ah-c2-c14-declared-guards.json` are in `INPUT_EXACT` (`ah-c2-registration-chain.mjs:60-61`), and everything under `_docs/separation/` is an input prefix. Any edit after H0 is `R1_INPUT_PATH_CHANGED`.
- Existing tests pin the PROPOSAL state: `ci-gate-inventory.test.mjs:597` (`_meta.status` starts with PROPOSAL), `:602`, `requiredChecksStatus == 'PROPOSAL'`, `checkAppIdStatus == 'PROPOSAL'`, `e.proposal === true` per exclusion (line 638), `w.status === 'PROPOSAL'` per reviewed workflow. The guards file test pins `reviewStatus == 'AUTHORED_PENDING_CONFIRMATION'` and `reviewConfirmations == []`. So a label change must edit these pins deliberately, in the same PR, replaced by stronger assertions (ruling reference present for every id), never deleted.

### Who may accept per id (CODE-READ)
- **R3 item 3** (`COORDINATOR_RULINGS_BATCH_2026-12-28.md`): the coordinator accepts or rejects **per id** after the three control PRs and after independent review; an id is accepted only with a non-empty `exitCondition` and only if it cannot mask the `ci-required` result of the required job set. R3 items 1 and 2 (`requiredChecks = ci-required`, app 15368, three named exclusions) are already ruled.
- **V22.5-D8** (`FOUNDER_DIRECTIVE_V22_5_DECISION_RESOLUTION_2026-12-28.md` line 20, class C) delegates **running** the C14 negative control to the coordinator. It says nothing about accepting exclusions, so acceptance rests on R3, not on D8.
- Founder-only items stay founder-only: branch protection and required-status settings (F10, V22.5-D9), the MFA or protected-setting step a control dispatch may need (F3), and the dispatch writes themselves (founder list item 13, class G).
- **Classification:** per-id acceptance = class A to C (coordinator ruling, independent reviewer, no founder). It becomes class G only if an id is found that can mask a `ci-required` job: accepting it would be a material weakening of a control. Then the id is rejected and the workflow fixed (a code PR, before H0), or escalated.
- The author of the Q-831 refresh (claude-kiorly-master) must not be the sole accepter: C14 row needs 2 verifiers (1 foreign family). Use two reviewers who did not author the file.

### Quantity (MEASURED from the file; split is an ESTIMATE)
- 251 exclusions: clinic 72, marketplace 119, provider-services 43, backend-components 17. All 251 carry `proposal: true`, a non-empty `exitCondition` (all start with "Remove when"), no duplicate ids. R3 said 248; Q-831 added 3.
- Kinds: if-unreviewed 100, run-or-fallback 61, run-exit-zero 30, if-event-narrowed 14, continue-on-error 13, reusable-workflow 11, if-false 11, pull_request-only 9, trigger-narrowed 2.
- **ESTIMATE split by workflow file** (heuristic, not a decision; I read 12 sampled entries, 2 per masking-capable kind, and the exit-condition text):
  - **145** sit in workflows other than the repo's aggregate workflow (deploy, release, security-scan, gitleaks, diagnostics, and so on). Expected to be mechanical: confirm the job is not in the `needs` closure of `ci-required`. Samples read this way: `deploy-aws.yml#cursor_investigate_deploy:continue-on-error` (diagnostics, not in `ci-required`), `deploy-kx-test-sites.yml#build:run-or-fallback` (dispatch only), `release.yml#release:run-exit-zero` (legacy release workflow).
  - **59** sit in the aggregate workflows (`ci.yml`, `ci-test.yml`, `ci-test-reusable.yml`) AND are a masking-capable kind (continue-on-error, `|| fallback`, `exit 0`, `if` false-ish, event narrowing, PR-only): clinic 3, marketplace 49, provider-services 7. **These need a human decision per id.** Sample: `ci.yml#changes:continue-on-error#6` (declared report-only, read by no gate; needs the reviewer to confirm "read by no gate").
  - **47** in aggregate workflows with docs-only selection style kinds (if-unreviewed, reusable, trigger). Medium: the exit condition usually states the aggregate treats a docs-only skip as pass only when `changes` proved code=false; a reviewer checks that claim once per pattern.
  - I cannot call any id "trivially acceptable" without a needs-closure check, so the honest number is: 0 accepted by me, about 145 expected mechanical, about 106 need a reviewer's eyes, of which about 59 are the real judgment calls.

### Why acceptance must happen before H0 (the deciding argument)
1. The file cannot change after H0. If a post-H0 ruling **rejects** an id, the only repair is a workflow edit (code, refused after H0) or a file edit (input, `R1_INPUT_PATH_CHANGED`). C14 would be permanently NOT MET for this head set. Doing the pass before H0 keeps rejection repairable.
2. **Scan freshness (blocking pre-flight, applies to either recording choice):** the 251 ids were scanned at the 30 Dec heads (clinic `8e71892c`, marketplace `8d9debce`, provider-services `d236340c`, backend-components `b6d4f83b`; `_meta.provenance`, which also says "NOT candidate heads"). Any workflow edit merged since moves ids and blob pins, and a new observed id counts as `undeclared_exclusions`. Before H0, re-run the Q-831 read-only method (pure `scanWorkflowExclusions` plus `gitBlobSha` over the workflow files at the four frozen heads) and diff against the declared ids, the id digests pinned in the test, and the 10 `reviewedWorkflows` blob pins. Any diff must be fixed in the same pre-H0 PR. No `gh` write and no dispatch is involved.

### Recommendation and minimal pre-H0 change set for N-2
1. **Freeze check:** workflow edits stop in all four repos at the H0 freeze (already ordered). Run the ids-match pre-flight above at the frozen heads. Result is a mailbox FYI with counts and digests only.
2. **Per-id pass (class A to C):** two non-author reviewers go through the 251 ids: for each, confirm non-empty `exitCondition` and "cannot mask `ci-required`" by reading the job's position in the `needs` closure. Record as a coordinator ruling (mailbox) with per-id verdict by id digest, plus the list of rejected ids (expected small; any rejected id means a workflow fix PR before H0).
3. **One Clinic PR, docs and test only, before H0**, touching exactly: `ah-c2-c14-declared.json` (set `_meta.status` to an ACCEPTED wording that names the ruling file; remove `proposal: true` on accepted entries or replace by an `acceptedBy` ruling reference; flip `requiredChecksStatus` and `checkAppIdStatus` to the R3 ruling reference; refresh the 4 `negativeControls[].status` text that R3 item 4 calls stale; fix `observedExclusionTotal` text if ids change), `ci-gate-inventory.test.mjs` (replace the PROPOSAL pins with ACCEPTED pins that also assert a ruling reference per entry; keep all digest pins), and, if the coordinator wants the 10 workflow reviews confirmed, `ah-c2-c14-declared-guards.json` plus its test. One independent reviewer on the PR. Merge before H0.
4. What can instead be recorded as a mailbox ruling: the per-id verdicts themselves, the review names, the head SHAs used, and the freeze pre-flight result. These live outside the verifier input and may be added after H0.
5. What the PR does NOT do: no tool, threshold or metric change; no new exclusion accepted without an exit condition; no change to `requiredChecks` or app id values; no branch protection edit; no dispatch.

### If the coordinator prefers ruling-only (not recommended)
Mechanically valid (the tool ignores labels), but then the verifier-visible file keeps saying "NOT ACCEPTED, NOT EVIDENCE" while a C15 record reads C14 MET. Minimum to make it defensible: the ruling names the exact file sha256, the pinned id digests, and the four head SHAs, and C15 notes carry the same. The rejection-repair problem in point 1 above still stands.

### Risk
- Reviewer fatigue on 251 ids: mitigated by the 145 / 59 / 47 split; reviewers spend effort on the 59.
- Stale pins: mitigated by the pre-flight.
- Test-pin edit looks like relaxing an assertion: it is a state transition; the replacement must be stronger (every id must carry the ruling reference). The reviewer must check that.
- A rejected masking id turns into a workflow code PR inside the freeze window: that is an exception request to the H0 order, class A, coordinator decides.

## Pre-H0 blocking set added by this answer

| # | Item | Type | Class | Blocking |
|---|---|---|---|---|
| 1 | Platform rolecheck document PR with scratch evidence (`failures=0`, `denials_checked >= 123`) | Clinic code PR, 3 files | A | YES |
| 2 | Ids-match pre-flight at the frozen heads (read-only) | mailbox FYI | A | YES |
| 3 | Per-id C14 acceptance ruling, 2 non-author reviewers | mailbox ruling | A to C (G only for a masking id) | YES |
| 4 | C14 declared label and test-pin PR | Clinic docs and test PR, 2 to 3 files | A | YES |
| 5 | `tofu apply` of the new document and T-11 prefix check | founder SSO window | founder window | No for H0; needed before B4 |

Not claimed: no criterion MET, no test run, no scratch run done by me. Implementation = docs BUILT (this file); TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE. Head and PR states are readings of 31 Dec and move.

[creative-tools] n/a
