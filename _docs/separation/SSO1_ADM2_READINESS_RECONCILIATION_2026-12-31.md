# SSO-1 and ADM-2 readiness reconciliation (31 Dec 2026)

> CORRECTION NOTE (2 Jan 2027, docs batch; history kept). Rows S17 ("no independent review verdict found") and the S11 runbook re-read remarks predate the APPROVE records `20261230T1816Z` (Q-818 proposal) and `20261230T1900Z` (S10 runbook); see `SSO1_ADM2_READINESS_MATRIX_2026-12-31.md` (correction note 4) for the current reading and the runbook hash drift found on 2 Jan 2027.

Author: `claude-kiorly-master`. **Docs only.** No AWS call, no MFA, no apply, no flag or gate change, no secret read, no plan or state read. Every command below is text for the founder; nothing here was executed. Nothing is marked MET and nothing asks the founder to attend: both sittings stay **NOT READY** until the coordinator posts a READY ANSWER with the head SHA.

Basis (MEASURED with `git fetch`, `git diff`, `gh pr view`): Clinic `origin/main` `0b7d50496`; decisions of 30/31 Dec batch 2 (`FOUNDER_PENDING_DECISIONS.md`, order `20261230T1026Z`). Sources read: `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md` (written at `d943091f3`, STALE in several rows, see section 1), Q-817 `S10_TEST_SITES_SECRET_RUNBOOK`, Q-818 `FC_STEP1_CREATE_ONLY_PROPOSAL_PREP`, Q-816/Q-821 `G2_OPTION_B_PERMISSION_SET_PROCEDURE` (main copy plus PR 1051), Q-790 `Q790_SITTING_REVIEWER_REDACTED_OUTPUT_CHECKLIST`, `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30`, `Q440_S11_DIRECT_SITE_API_TEST_PLAN`, `DESIGNATED_TEST_ENV_DECISION_CARD`, `AH_C2_NEXT_ACTION_MAP`. Labels: MEASURED, CODE-READ, UNVERIFIED (needs AWS, host or the founder), MISSING.

## 0. Verdicts

| Sitting | Verdict | Count of blocking prerequisites | Earliest the verdict can change |
|---|---|---|---|
| **SSO-1** (one AWS SSO start, TEST) | **NOT READY** | 13 (section 2) | when PR 1051 merges, the policy JSON is written and reviewed, the reviewer is named, Q-613/615/616 and the designated-TEST decision are answered, and the same-day reads exist |
| **ADM-2** (control-plane super admin, step-up MFA) | **NOT READY** | 9 (section 3) | after SSO-1 F-c, the snapshot route (Q-794 slice 2 and Q-795), G5 J2 (Q-815), the designated TEST decision and a fresh P0 review on the final candidate SHA |

Sub-verdicts inside SSO-1 (each can be READY or NOT READY alone; the sitting is READY only when the ones the coordinator schedules are READY):

| Part | Verdict |
|---|---|
| CP-23 step 2 (prefix check, read only) | READY AS TEXT; no predicate except that SSO-1 is scheduled (checklist 4.1). Never open SSO-1 for this alone |
| CP-23 step 3 + Q-732 option C (agent-roles apply) | NOT READY (G-2, G-5, G-7, same-day reads, ruling record) |
| F-c steps 1 to 3 (register `kiorly-clinic`, bag, row readback) | READY AS TEXT, step 1 is itself the host-role capability check; run needs the sitting. Step 4 (snapshot readback) NOT READY |
| S10 (provider-edge, 11 add) | NOT READY (3 open decisions, reconcile read, secret not created) |
| S04 approval | NOT READY (designated TEST not named) |

## 1. What changed since the 31 Dec checklist (the checklist rows are stale)

| Checklist statement | Now (MEASURED unless noted) |
|---|---|
| Plan checker `agent-roles-plan-check.mjs` not on main (D2-G1) | **MERGED**: Clinic PR 1037 (`2026-12-30T11:07Z`). Authz probe PR 1044 **MERGED**. Both also listed OPEN in the G-2 procedure text on main (section 0 of that file): that file is stale, PR 1051 does not update it |
| S10 checker not on main | **MERGED**: PR 1039 (`provider-edge-plan-check.mjs`, 11 creates). Post-apply checker PR 1040 (Q-800) **CLOSED, not merged** (no post-apply read-only checker exists on main) |
| Q-816 procedure approved | main copy at `033343a7` has kimi CHANGES_REQUESTED; fix is **PR 1051 `e990ee24` OPEN**, deepseek APPROVE at that head (mailbox `20261230T1119Z`); not merged |
| G5 allow-list | PR 1047 **MERGED** (allow `fixture.direct-site-synth` on the TEST Demo seed only). The J2 runner path (Q-815) has no merged implementation; PR 1046 CLOSED |
| Snapshot route 404, owner module not built | BC 273 (Q-794 slice 1) **MERGED**. Slice 2 still open: BC 276 draft `69420c3d`, workspace 660 draft `7ded1f21`, Marketplace 752 open `5c434f92`. Route still 404 until all land and a deploy |
| Q-795 read path not built | Clinic PR 1061 **DRAFT** `869c4c29` |
| S04 applicant seed | PRs 1042, 1043, 1045 (Q-786), 1054 (Q-836 PASS recording on injected designated-env config), 1049, 1050 **MERGED**. Designated TEST still unnamed |
| P0 review bound to head | kimi APPROVE is bound to its window head `4b5190bd` (read range `90f10237..4b5190bd`, 52 paths). **The delta from `4b5190bd` to `origin/main` `704a72752` is 56 non-docs paths, 13 of them protected** (G5 J2' `issue` in `direct-site-synth.{seed,cli}.ts`, Q-787 journey guard, issuer transport, Demo allow-list). MEASURED by `scripts/separation/p0-delta-check.mjs` (exit 2); every path in `Q793_P0_REBIND_DELTA_RECORD_2026-12-31.md` (31 Dec update, in draft PR `claude/sso1-q793-delta-tool` until merged) |

## 2. SSO-1: per-prerequisite reconciliation

Common rules for every step: TEST only; LIVE untouched; no value typed into chat, repo, mailbox or log; stop at the first non-expected reading and say so in chat (names and counts only).

| # | Prerequisite | State | Evidence | Owner | Closes with |
|---|---|---|---|---|---|
| S1 | Plan checker (G-3, G-6) | READY | PR 1037 merged, tests per Q-790 section 1 (P4) | deepseek | done |
| S2 | Offline authz probe (G-4/G-5 text) | READY | PR 1044 merged (reviews at `c79f3fe2`, IR + kimi) | deepseek | done |
| S3 | G-2 option B procedure merged and current | **NOT READY** | PR 1051 open; main copy stale and still says 1037/1044 not merged | kimi (author of fix), coordinator safe-merge | merge PR 1051 (Q-816/Q-821), then a one-line refresh of section 0 |
| S4 | Policy JSON written, sha256 recorded, independently reviewed BEFORE assignment (Q-790 P6) | **PARTIAL (30 Dec 2026 update)** | MEASURED (FIXTURE_TESTED): Clinic PR 1065 merged at `e1d9215c` (squash `7b49e25a`, risk 4, safe-merge gate OK, `ci-required` success at the exact head, reviews 156 and 157 APPROVE from one disclosed session): offline policy builder and exact allow-list linter, 30 names imported from the plan checker (includes `kiorly-test-marketplace-split-b4-verify`), canonical sha256 `5db513d7...1305` (reviewer-measured, 489 mutations all rejected, `--probe` 68/68 (MEASURED offline)); superseded by PR 1117/A7: 36 names / `94cf17fd…419aa2` / 76 probes. UNVERIFIED: NOT applied to AWS; no AWS call was made; the founder step is still needed; G-2 CP-23 steps 2 and 3 remain founder-only | founder authenticates personally to apply; Q-790 verdict still to be bound to the sha256 at the sitting | founder-only application; no further agent artifact needed |
| S5 | Whether the founder can create an Identity Center permission set or assume a role with a session policy | UNVERIFIED | procedure section 9 | founder (one-line answer in chat, no attendance) | founder answers; if no, the recorded fallback A needs the section 7 list verified |
| S6 | Independent plan reviewer on standby, bound to `<HEAD_SHA>` (G-7, Q-790) | **NOT READY** | checklist file merged; Q-790 row OPEN, "claimed when the sitting date is set" | kimi or claude-independent-reviewer (not an author of 1037/1039/1051) | reviewer named by the coordinator when `<HEAD_SHA>` exists |
| S7 | Ruling record "founder applies via option C, Q-732 subsumed in CP-23 step 3" (G-1, D2-G2) | **NOT READY as a record** | Q-449 row OPEN (standing reconcile) | coordinator | one register line + mailbox ANSWER citing it |
| S8 | Q-788 positive and negative command block (G-4/G-5) | PARTIAL | text lives in procedure section 5; Q-788 row OPEN (post-apply half needs the apply) | deepseek or kimi | Q-788 pre-apply half marked DONE; post-apply re-test after the apply |
| S9 | Window grant (CP-03), deploy host lock free, at least 12 GiB free, Q-019 `view=host` memory read | **NOT READY (stale by design)** | disk last measured 11.02 GiB (Clinic 849), below the floor; memory 564 to 615 MB below the 600 MB floor, UNMEASURED today | coordinator (grant), founder (host-role read) | same-day measurements recorded in the READY ANSWER |
| S10 | S10 decisions Q-613, Q-615, Q-616 | **NOT READY** | checklist 4.4; all three OPEN | coordinator rules A/C (proposals exist: accept 404 for `www`/`mail`, F9 state protection per `20261230T0326Z`); founder only if the answer is class D | register rows answered; Q-613's variant adds a destroy and stays outside the 11-add apply |
| S11 | S10 secret `/kx/test/sites` | APPROVED (REG-S10-SECRET-COST, Option A, about USD 0.40 per month ESTIMATE); **NOT CREATED** | runbook Q-817, deepseek APPROVE with 3 non-blocking findings (F1 host facts, F2 shape check mirrors module regex, F3 pending-deletion wording) | founder creates in sitting | findings F1 to F3 **folded into the runbook text 31 Dec** (F1 facts re-read in `kiorly-workspace` `origin/main` `4ccea5df`, MEASURED by `git show`; the runbook hash changed, so deepseek's APPROVE binds to the earlier text; a one-line re-read confirmation by deepseek or kimi is the remaining step). S11 no longer blocks on the fix itself; the open decisions and the creation by the founder remain |
| S12 | S10 identity (REG-S10-G6-IDENTITY): founder's own profile, same-login question | RULED; same-login UNVERIFIED | register | founder (one extra `aws sso login` at worst) | none needed |
| S13 | Designated TEST environment named (REG-AHC2-DESIGNATED-TEST-ENV) | **PENDING APPROVAL** (class D; coordinator recommends A: designate the CDK Demo stack plus an independent equivalence record) | card on main; Demo is not TEST (REG-DEMO-NOT-TEST) | founder names it; independent reviewer fills equivalence table (plan section 5) | decision row; blocks S04 approval, C12, G5 verification and ADM-2 F-a |
| S14 | S04 pre-reads (Demo function `CodeSha256`, handler, applicant `PENDING`, gate-6 `GetFunctionConfiguration`) | **NOT READY** | Q-782 BLOCKED on founder or coordinator AWS reads; applicant seed merged (1045), deployment of that image UNVERIFIED | deepseek (offline preflight), founder (reads) | only after S13; otherwise S04 moves out of SSO-1 |
| S15 | F-c precondition 1 (container and database) | RULED | REG-FC-SNAPSHOT-CONTAINER-DB: registration `platform-api`, database `platform`, snapshot container `platform-control-plane` port 4030; same `DATABASE_URL` UNVERIFIED | coordinator | done for steps 1 to 3 |
| S16 | F-c precondition 2 (host role may write bag `kiorly_clinic`) | APPROVED to test (REG-FC-HOST-ROLE-BAG) | answered by running step 1 | founder in sitting | step 1 result |
| S17 | Q-818 create-only proposal reviewed (needed only if S16 is denied) | **NOT READY** | file on main; no independent review verdict found in the mailbox; Q-818 row OPEN | kimi or IR | one APPROVE for the policy JSON sha256 in placeholder form (class D card is the coordinator's) |
| S18 | Q-818 finding: steps 2 and 4 read the bag and a create-only principal cannot | OPEN finding | proposal section 1 limitation 2 | coordinator decides: readback by the host runtime role (UNVERIFIED) or variant P2 | decision recorded before SSO-1 |

Honest count: blocking for the whole sitting S3, S4, S5, S6, S7, S9, plus per scheduled part S10 and S11 (S10), S13 and S14 (S04), S17 and S18 (F-c fallback). Thirteen distinct NOT READY or MISSING rows in the table above: S3, S4, S5, S6, S7, S8, S9, S10, S11, S13, S14, S17, S18.

### 2.1 Exact commands, URLs, expected results (all text, founder shell, never run by an agent)

Single source per step; this file lists the order and the expected line, the named file holds the command text.

| Step | Where and command source | Expected | Stop if |
|---|---|---|---|
| 0 Identity | `aws sso login --profile <founder-g2-profile>` (option B) or the standing profile (option A); then `aws sts get-caller-identity --query Arn --output text` | role name starts `AWSReservedSSO_kiorly-g2-agent-roles-apply-` (B) | broad admin role under B, or an agent role |
| 1 Prefix check (CP-23 step 2) | founder reads the T-11 role policy prefix (outside every repo); answers in chat one line | "prefix covers" for `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*` | "does not cover": B1 stays closed, policy change = new decision |
| 2 Positive test (G-4) | procedure section 5b item 1: head-object on `staging/frankfurt/agent-roles/terraform.tfstate`, `tofu init -input=false -backend-config="bucket=<state-bucket>"` | 200 (record `VersionId` presence), init exit 0 | any failure |
| 3 Negative test (G-5 pre) | procedure 5b item 2, five deliberately failing reads | five AccessDenied code lines | any one succeeds: STOP, revoke, tell the coordinator |
| 4 Plan and checker | procedure and checklist 4.2: `tofu plan -out="$TMP/agent-roles.tfplan"` with the 36 targets from `agent-roles-plan-check.mjs --print-targets` (both Identity Center options; the Option A fallback changes only the profile, not the plan form; an untargeted plan is a STOP); `tofu show -json`; `node scripts/separation/agent-roles-plan-check.mjs --plan-json "$TMP/plan.json" --plan-file "$TMP/agent-roles.tfplan"`; `sha256sum` of the plan | `PASS agent-roles plan: 19 add, 17 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64-hex>` (counts are CODE-DERIVED, the plan is the evidence) | `STOP`/`INVALID`, any non-`aws_ssm_document`, `-target` count not 36, or an untargeted plan |
| 5 Independent review (G-7) | founder pastes only the redacted lines of Q-790 section 2 table A1 to A9 | reviewer ANSWER APPROVE bound to the plan sha256 and `<HEAD_SHA>` | no verdict yet: do not type apply |
| 6 Apply | `tofu apply "$TMP/agent-roles.tfplan"` (the reviewed file only) | exit 0, 0 destroyed | anything else |
| 7 Second plan | procedure step 6 | "No changes" | any diff |
| 8 Revoke the set | procedure section 6 (remove assignment, delete set, `aws sso logout`, delete temp dir, profile block) | `get-caller-identity --profile <founder-g2-profile>` fails | CloudTrail shows an IAM event name: incident BLOCKER |
| 9 F-c | `FOUNDER_FC_REGISTRATION_COMMANDS_2026-12-30.md` Step 1 (with `EXPECTED_TEST_ACCOUNT_ID`, `PC=platform-api`), Step 2, Step 3 | Step 1 last line `product registration kiorly-clinic: created` (or `exists`), Step 2 four booleans true, Step 3 count 1, active true | a `refused:` line or a denied `kx_secret_put`: record action name and role NAME only, run no retry, tell the coordinator "F-c step 1 denied, action X, role Y" (S17 applies, never broaden automatically) |
| 10 S10 (only if READY) | R reconcile, then secret block of the S10 runbook section 1a, then `bash scripts/separation/provider-edge-apply.sh` | secret creation prints the name; checker `PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=<64-hex>`; reviewer B1 to B9; apply `11 added, 0 changed, 0 destroyed` | 16-add plan (wrong state bucket), secret already exists (exit 4), any 32+ char hex in a report |
| 11 S04 (only if READY) | `founder-s04-reviewer.sh status`, `ensure`, then queue approval at `https://d1ah2uwlpk1js0.cloudfront.net/platform/verifications` (Demo URL; with a designated TEST the host is the designated one, injected config per PR 1054) | applicantStatus PENDING before, VERIFIED and `reviewerMfaEnabled:true` after | applicant not PENDING; designated env not named |

Security controls (all steps): founder authenticates personally; agents never create, hold, assign or use the permission set; saved plan in a mode-0700 private temp dir with recorded sha256, only that file applied, directory removed; positive then negative authorisation tests; independent non-author reviewer before apply; 0 destroy, 0 replace, any non-document resource is STOP; secrets by mode-600 temp files and hidden prompts only; no `-target` hand typing; nothing run on LIVE; the agent role `kiorly-test-tofu-apply` is neither used nor widened and is re-tested afterwards (Q-788 post-apply half).

Rollback: apply is 19 inert documents plus 17 in-place updates, none invoked by the apply; leave unused, or `tofu apply` of the previous state version (state `VersionId` recorded in step 2; bucket versioning UNVERIFIED); the Q-436 SQL documents are in git history. F-c: bag and row are create-only and `registerProduct` never overwrites; recovery of a half-created bag is a founder-admin delete and re-run. S10: instant `KX_SITES_ROUTE=off`, ordered targeted destroys from `FOUNDER_APPLY_COMMANDS.md`, delete `/kx/test/sites` (runbook cleanup section; pending-deletion wording is finding F3). S04: `founder-s04-reviewer.sh retire`.

### 2.2 Minimal grouping of authentications (SSO-1)

| Authentication moment | What it covers | Notes |
|---|---|---|
| 1. One `aws sso login` under the narrow set (option B) | steps 0 to 8 | the set expires in 1 h; if the plan review waits, a fresh login in the same assignment, not a longer set |
| 2. One `aws sso login` with the founder's own profile (`aws-kiorly-profile`) | S10 (step 10) | merges into moment 1 if the two profiles resolve to the same login (UNVERIFIED); under option A all of SSO-1 is one login |
| 3. Host shell session (privileged operator, TEST host) | F-c steps 1 to 3 and the Q-019 `view=host` read | not an AWS login; needed before ADM-2 P1 |
| 4. Reviewer authenticator enrolment on the Demo/TEST site | S04 only | a separate human MFA moment, only if S04 is READY |

Result: two AWS logins at most (one if the profiles coincide or option A is used), one host session, zero extra sittings.

## 3. ADM-2: per-prerequisite reconciliation

Order is mandatory: P0, P1, P2, then F-a, R0, E2E, F-b. The flag is never enabled before the gate record; `PUT admin/flags/:key/values` is never used; `clinic.direct_site_api_v1` stays `LAUNCH_LOCKED`; F-a satisfies the gate for TEST only (boundary: DIRECT_SITE client allowlist plus an org-OFF second synthetic tenant, ruling `20261230T2310Z`).

| # | Prerequisite | State | Evidence | Owner | Closes with |
|---|---|---|---|---|---|
| A1 | **P0** independent security review APPROVE bound to the FINAL candidate SHA (W104-DSITE rule: only then) | **NOT READY** (re-bound, MEASURED 31 Dec) | kimi APPROVE is bound to `4b5190bd`, not `90f10237` alone. Delta `4b5190bd..704a72752` (`apps infra scripts .github`): 56 paths = 6 PROTECTED_SURFACE (`direct-site-synth.cli.ts`, `direct-site-synth.seed.ts`, journey `lib.mjs`, `origin-guard.sh`, `aws-test-journey.sh`, `test-window.sh`), 7 PROTECTED_ADJACENT (`demo-direct-site.yml`, `Dockerfile.seed`, `persisted-snapshot-readback.ts`, `db-seed/seed-contract.mjs`, `demo-seed/run.mjs`, the CDK stack allow-list, `demo-direct-site-run.mjs`), 22 TEST, 21 OTHER. `apps/api/src/direct-site/**` non-test code and `s11-direct.mjs` unchanged. The Q-793 assumption "no change" is FALSE for the protected surface; the first APPROVE does not cover the window head. CODE-READ pass and per-path table: `Q793_P0_REBIND_DELTA_RECORD_2026-12-31.md` (evidence, not a verdict) | kimi or IR (non-author of those PRs) | Q-793 ANSWER bound to the head frozen for the window, citing the record; re-run `node scripts/separation/p0-delta-check.mjs --base 4b5190bdf7c33984eea996a3cd93c7320450f477 --head <window-head>`; the coordinator supplies the commit-pinned `documentUrl` |
| A2 | Candidate heads frozen (Q-383 H0) | **NOT READY** | C04 `CANDIDATE_HEAD_UNSET`; Clinic 981 draft, Marketplace 752 and 726, workspace 650/660, BC 274/276/277 move heads | coordinator | H0 named and registered; A1 re-bound if the head moves |
| A3 | Designated TEST environment named and equivalence recorded | **PENDING APPROVAL** | REG-AHC2-DESIGNATED-TEST-ENV; ADM-2 F-a needs the designated TEST per the card section 4 | founder (class D), independent reviewer | decision row |
| A4 | **F-c** done in SSO-1 | NOT READY | section 2, step 9 | founder | step 9 result |
| A5 | Snapshot route serves the persisted row (404 today) | **NOT READY** | Q-794 slice 2 open (BC 276 draft, workspace 660 draft, Marketplace 752); Q-843 boot-check before `KX_CONTROL_PLANE_SNAPSHOT` flag | deepseek; kimi + IR review | merged PRs, deploy, scratch run 200 for the synthetic key, 4xx unknown key |
| A6 | **P1** persisted `kiorly-clinic` row read back: `launchLocked: true`, `gateSatisfied: false` | NOT READY | Q-795 PR 1061 draft; needs A4 and A5 | deepseek | TEST readback ANSWER labelled MEASURED |
| A7 | G5 transport (REG-S11-G5-TRANSPORT: J2 first, J1 second, J3 NAT NOT approved) | **NOT READY** | allow-list merged (1047); J2 runner implementation and class D choice open (Q-815, kimi CHANGES_REQUESTED on rev 1 design) | kimi implements, deepseek reviews | PR with positive and negative authorisation tests, independent APPROVE at head |
| A8 | **P2** N0: signed slot request before the gate returns 403 `FEATURE_DISABLED`, scope `global`, `S11-N0 PASS` row | NOT READY | needs A7 and an issued synthetic client; gate checks the row, not the exit code | agent run (Q-799 dry run first half, codex) | row in `journey.tsv` |
| A9 | Freeze, deploy lock, disk floor, no deploy in progress, super-admin role holds `ownsFlagProduct` for `kiorly-clinic` | NOT READY / UNVERIFIED | same-day by design; role ownership read in the sitting | coordinator, founder | READY ANSWER with same-day readings |

Already READY (code only; merged is not runtime evidence): S1 harness fix and `journey.tsv` rotation (PRs 1020, 1022), G1 to G6 code (Marketplace 738, Clinic 1017, 943, 936, contracts 68, 940), TEST builds named in the checklist (`dd72ba46`, `204219bc`; build currency vs the current head UNVERIFIED).

### 3.1 Exact URLs, requests, expected results (founder never types a token in a shell)

| Step | URL / route (CODE-READ, page load UNVERIFIED) | Body or action | Expected | Stop if |
|---|---|---|---|---|
| F-a | `https://admin.test.kiorly.com/flags`, Gate dialog (`apps/ops/src/pages/flags/GateDialog.tsx`); API `PUT /api/v1/admin/flags/clinic.direct_site_api_v1/gate` | `gateId` `W104-DSITE`, `approver` (founder's approver id), `approvedOn` (UTC time of the act), `documentUrl` (commit-pinned URL of the A1 review file) | success; agents then read R0: snapshot version bumped, `gateSatisfied: true`, org A ON, synthetic tenant B (org OFF) OFF scope `org` | any 4xx; gate recorded before A1 to A8 are all evidenced |
| E2E | agents (Q-440 plan steps 4 to 13, Q-799) | synthetic data only | `S11 PASS`, `S11c PASS` rows, recorded as TEST_RUNTIME_VERIFIED only via `ah-c2-verify.mjs` after the freeze | any non-synthetic data |
| F-b | same page; `POST /api/v1/admin/flags/clinic.direct_site_api_v1/gate/revoke` | same guards | next snapshot `gateSatisfied: false`; a fresh client gets 403 `FEATURE_DISABLED` scope `global`; zero active DIRECT_SITE clients | revoke not confirmed: the sitting does not end |

Security controls: `@SuperAdminOnly() @StepUp()`; the console UI with the founder's own step-up, no token in a shell; TEST control plane only, one flag, one gate id, every other flag and all LIVE values untouched; synthetic data only; F-b in the same sitting (a gate left recorded is the main risk).
Rollback: R1 client deactivated (every call 401), F-b revoke, R3 tenant B and the org-OFF row retired. No other flag or LIVE state is ever written.

### 3.2 Authentication grouping (ADM-2)

One step-up MFA moment covers both F-a and F-b if they run inside one super-admin session; the wait for R0 and E2E is agent work inside the same sitting (tens of minutes, ESTIMATE). If the step-up window is shorter than the agent wait, F-b needs a second step-up in the same sitting (UNVERIFIED window length; recorded so the founder is not surprised). No AWS login in ADM-2.

## 4. Rows that close the NOT READY items (new rows needed are marked NEW; nothing is claimed here)

| Gap | Row or PR | Owner |
|---|---|---|
| S3 | PR 1051 merge + stale-section refresh (Q-816, Q-821) | kimi, coordinator |
| S4 policy JSON and its sha256 review | NEW (pre-assignment review, Q-790 P6) | coordinator writes, kimi or IR reviews |
| S6, S7 | Q-790, Q-449 | coordinator |
| S10, S11 | Q-613/615/616 (register); runbook findings F1 to F3 folded (Q-817, 31 Dec), re-read confirmation by deepseek or kimi | coordinator, deepseek or kimi |
| S13, S14 | REG-AHC2-DESIGNATED-TEST-ENV; Q-782, Q-819 | founder decision, deepseek, kimi |
| S17, S18 | Q-818 review verdict (NEW review row), coordinator decision on read-back principal | kimi or IR, coordinator |
| A1 | Q-793 (re-scoped: record and tool MERGED; reviewer ANSWER bound to the frozen window head still open) | kimi or IR |
| A2 | Q-383 H0 (PR 1048 open) | coordinator |
| A5, A6 | Q-794 slice 2 (BC 276, workspace 660, Marketplace 752, Q-843), Q-795 (PR 1061) | deepseek |
| A7, A8 | Q-815, Q-799 | kimi, deepseek, codex |

## 5. Non-claims and statuses

Nothing was created, assigned, planned, applied, deployed or dispatched. No criterion is marked MET and `SEPARATION_CLOSED` is not declared. No founder attendance is requested; the founder is asked nothing by this file. The only items that could reach the founder are the already-registered ones: S5 (one-line capability answer), S13 (class D), S10-related decision classes the coordinator assigns. Four statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.

## A1 / Q-793 status update (claude-kiorly-master, 30 Dec)

- MEASURED: Clinic PR 1063 merged by safe-merge at verified head `4e3bc297615e00f7d08d97a721a431bbd9888672` (merge `93d3166b0f31fc0537dde546a00923c32679909c`), risk 3 (queue row), 3 files (delta record, `p0-delta-check.mjs`, test), `ci-required` SUCCESS at that head, two distinct non-author APPROVE records (claude-independent-reviewer-138, -139) bound to it.
- MEASURED: the PR only adds a read-only tool and an evidence record; it changes no protected path.
- UNVERIFIED: the reviewers did not run integration tests, CDK synth or typecheck themselves (CI ran them on the PR head).
- NOT DONE: the Q-793 ANSWER binding the P0 security review to the frozen window head is still open; this merge is evidence only, not that verdict and not the W104-DSITE gate record. Status: implementation BUILT and merged; TEST NOT_RUN; LIVE NOT_TOUCHED; activation NOT_ACTIVE.
