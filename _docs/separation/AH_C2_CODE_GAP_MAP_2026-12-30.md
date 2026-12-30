# AH-C2 code gap map after the 30 Dec merges (Clinic 1037, 1039, 1044, 1045, 1052; BC 273)

Author: `claude` (docs only, read-only analysis). **No criterion is claimed MET**; only `node scripts/separation/ah-c2-verify.mjs` prints MET. No merge, push to a PR branch, review record, freeze, H0 choice, manifest or evidence write, deploy, window, AWS call or secret. Answers: what is still needed in CODE for the criteria whose executable-now actions are listed in `AH_C2_NEXT_ACTION_MAP_2026-12-31.md` and `H0_MERGE_OR_DEFER_LIST_2026-12-31.md`.

Labels: MEASURED = `gh pr list` / `gh pr view` / `gh api` on 2026-12-30 about 11:35Z to 11:45Z (moves with every merge; re-read at F0). CODE-READ = blob at Clinic `origin/main` `8f4b6852b` (mailbox review headers read with `git grep` on that ref). UNVERIFIED = not provable from the repos. ANALYSIS = reasoning. Four statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.

**Pre-H0 note on this file itself (CODE-READ, `ah-c2-registration-chain.mjs:53-66,108`):** every path under `_docs/separation/` is a verifier input and any Clinic change outside `_docs/` is refused after H0. This file is a new `_docs/separation/` file, so it is refused after H0 like the two source documents; it must be on `main` before F1, otherwise re-home it as a mailbox file (additions are allowed).

## 0. Heads and merges read (MEASURED)

| Repo (key?) | `main` | Open PRs now | Moved since the two source docs |
|---|---|---|---|
| Clinic (key) | `8f4b6852b` (docs head; the last code merge is `0aeb9873e`, PR 1044, then docs only) | 12: 981, 995, 996, 997, 998, 1038, 1041, 1047, 1048, 1049, 1050, 1051 | 1037 `083bfb19f`, 1039 `1b3fbb018`, 1045 `1e8d0ab1a`, 1052 `9f3a9f1d7`, 1044 `0aeb9873e`: all MERGED 30 Dec 11:07Z to 11:33Z. 1040 and 1046 CLOSED (replaced by 1052 and 1047) |
| backend-components (key) | `b6d4f83bc` (PR 273 merged 11:20:42Z, version still `0.109.0`) | 9: 141, 177, 240, 255, 272, 274, 275, 276, 277 | 271 merged `85286745`; 273 merged; 275, 276, 277 are new |
| Marketplace (key) | `8d9debcec` | 7: 581, 706, 726, 747, 748, 749, 750 | 750 is new (Q-773) |
| provider-services (key) | `d236340cc` | **1: 204** (Q-773) | the H0 list says "no open PR": stale |
| workspace (not a key) | `b43fc4637` | 2: 650, 660 | 660 is new (Q-794 slice 2, draft) |

Total open: **31** (12 + 9 + 7 + 1 + 2). The H0 list counted 26 in 4 repos.

## 1. Stale statements in the two source documents (CODE-READ and MEASURED)

| # | Document and statement | Now |
|---|---|---|
| S1 | H0 list 2.1: Clinic 1037, 1039, 1044, 1045 are open MERGE-BEFORE-H0 | MERGED (table 0). Remove from the pending set |
| S2 | H0 list 2.1: 1040 draft `c877cc8d`; map section 1: 1040 draft | CLOSED; its content is Clinic 1052 (MERGED `9f3a9f1d7`, S10 post-apply checker, two IR APPROVE at `4f9a64d0`) |
| S3 | H0 list 2.1: 1046 draft `618f48dc` (G5 allow-list) | CLOSED; replaced by 1047 (open, `ed3c05a2`, DIRTY after 1045 merged) |
| S4 | H0 list 2.4 and map row 12: BC 273 DRAFT, DIRTY, "rebase voids the IR APPROVE" | MERGED `b6d4f83bc` at head `3f304f93` (deepseek and IR APPROVE at that head). The row-12 action "rebase BC 273" is done; slice 2 is under way (BC 275, 276, workspace 660; Marketplace branch not yet a PR) |
| S5 | H0 list 2.5: provider-services has no open PR | PR 204 open (Q-773, `66103a38`): a code PR that moves a key head |
| S6 | H0 list 2.3: Marketplace open PRs listed without 750 | 750 open (Q-773, `417a6124`): moves a key head, not classified in the list |
| S7 | H0 list 2.4: BC 272 "stacked branch (retarget to main)" | base is `main`, `CLEAN`, kimi APPROVE at `cb9f658e` (Q-822) |
| S8 | H0 list 2.6 counts (26 open, 9 MERGE-BEFORE) | 31 open; of the 9, 4 are merged and 1 closed; see section 3 |
| S9 | `Q383_H0_REFREEZE_OPS_READY` (Clinic 1048) text: "BC 273 DIRTY" | merged |
| S10 | Map section 4 finding 1 and H0 list section 3: "Q-794 slice 2: no PR open" | BC 275 (bump), BC 276 (draft test), workspace 660 (draft) exist; Marketplace branch `deepseek/q794-slice2-mp` at `d0372f7b` exists, no PR yet (MEASURED, `gh api`) |
| S11 | Map C2 row: "650 -> 981 -> (H0)" with 650 draft in the readiness file | 650 is open, not draft, `CLEAN`; kimi APPROVE at `33761268`; IR re-review still pending (Q-824 OPEN) |
| S12 | Map row 3: "Land 1037 and 1044" | done; remaining C3 code is none, only the founder apply (section 5) |
| S13 | Both docs list 1041 and 1048 as pre-H0 docs | still correct (open); 1051 (G-2 procedure) is also an open `_docs/separation/` file and is missing from the H0 list |

Still true: manifest `candidate.repos.*.sha` all null; `ah-c2-manifest.json:811` still reads "(PROPOSAL, coordinator states the target)" on row 13; H0 not named.

## 2. H0 timing rule (CODE-READ, `ah-c2-registration-chain.mjs`)

| After H0 the chain refuses | Rule | Consequence for the code list |
|---|---|---|
| Any Clinic change outside `_docs/` (scripts, `apps/`, `infra/`, `.github/`) | header (b), line 108 | Clinic 981, 1047, 1049, 1050 and every later Clinic code PR must be on `main` before F1 |
| Any change under `_docs/separation/` (new files included), `ah-c2-c14-declared*.json`, the head-set doc, the WS1 classification doc, or an evidence file | `INPUT_PREFIXES`, `INPUT_EXACT`, reason `R1_INPUT_PATH_CHANGED` | 1041, 1048, 1051, 1038, this file, the C13 wording PR, the C14 declared-file acceptance: all before F1 |
| A modified or deleted existing mailbox file | `R1_MAILBOX_RECORD_MUTATED` | additions stay allowed |
| A manifest change other than `candidate.repos.*.sha` and `rows[*].evidence` | header (c), `skeletonSha256` | any wording or threshold edit before F1 |
| A move of the Marketplace, provider-services or backend-components `main` | "the other repos stay strict" | MP 750, PS 204, BC 275 and the Marketplace slice-2 PR are before F1 or force `H1` |

Allowed after H0 (ANALYSIS from the same rules): mailbox additions, `_docs/` paths outside `_docs/separation/`, the registration commit itself, workspace PRs (not a manifest key; whether workspace `main` is in the C9/C10 head set is UNVERIFIED, runbook section 9 item 8).

## 3. (b) Code written, not merged

State is MEASURED; review state is CODE-READ from `review-head:` headers on `origin/main` (a verdict counts only at the exact live head; a merge of main into a PR creates a new head and voids it, Q-776). "H0 class" is ANALYSIS.

### 3.1 Serving a criterion (13 PRs plus one unopened branch)

| PR | Head | State | Review at the LIVE head | Blocker | H0 class | Criterion |
|---|---|---|---|---|---|---|
| workspace 650 | `33761268` | open, `CLEAN` | kimi APPROVE at `33761268`; **IR re-review not posted** (Q-824 OPEN, request `20261230T1048Z`) | IR verdict; Q-774 fix is in the branch (CODE-READ `kx-render-env.sh:55` `kx_secret_exists`; line 18 still uses `kx_secret_get ... \|\| echo '{}'` for product bags, UNVERIFIED whether in scope) | needed before H0 (C1/C2 env chain, 981 follows); not a key | C1, C2 |
| Clinic 981 (Q-532) | `b3d4064e` | DRAFT, `CLEAN`, far behind main | deepseek and IR APPROVE at this head are void once main is merged (Q-776) | Q-829 OPEN (kimi): merge main after 650, new head, two fresh verdicts, undraft | **before H0** (code path) | C2 |
| Clinic 1047 (Q-796 allow-list) | `ed3c05a2` | open, **DIRTY** (CDK allow-list line shared with merged 1045) | kimi APPROVE and IR APPROVE at `ed3c05a2`, both void after the union merge | merge main with a union of `fixture.kx-s04-applicant` and `fixture.direct-site-synth`, fresh verdicts | before H0 only if C12 stays in this freeze (section 4) | C12 (G5) |
| Clinic 1049 (Q-787 pilot-host denial) | `fc3c7b06` | DRAFT, `UNSTABLE`, checks pending | IR CHANGES_REQUESTED at `9a6707ee` (B1); fix pushed; **no verdict at `fc3c7b06`** (re-review requested `1f53d3525`) | fresh kimi plus a fresh Claude reviewer (risk 3), undraft | as 1047 | C12 (S04, F5) |
| Clinic 1050 (G5 J2' issue action, runner, disabled workflow) | `6418a5be` | open, `UNSTABLE` (head moved from `e7cfae0d` by a merge of main) | IR-36 and IR-41 APPROVE at `e7cfae0d`, **void**; delta re-review requested `8f4b6852b`; **no non-Claude verdict found at either head** | non-Claude exact-head verdict, `ci-required` at `6418a5be`; the workflow stays off until founder variable `G5_J2_CLASS_D_CHOICE` is P or Q (unset, MEASURED by IR-41); condition C3 (live trust JSON) is a founder-ask item, not code | as 1047 | C12 (G5) |
| Clinic 1051 (G-2 Option B procedure fix) | `e990ee24` | open, docs only | deepseek APPROVE at `e990ee24`; kimi earlier CHANGES_REQUESTED was at `033343a7`, no kimi verdict at the new head found | one more non-author verdict (coordinator rule for risk 4) | before H0 (`_docs/separation/`) | C3 sitting readiness |
| Clinic 1041 (CP-23 sitting prep) | `80c115ee` | open, docs only, `ci-required` SUCCESS | kimi APPROVE at `80c115ee` | coordinator merge | before H0 | C1, C3 |
| Clinic 1048 (H0 command sheet) | `c708f2a8` | open, docs only | kimi CHANGES_REQUESTED at `a5ed594a` (B1); deepseek says fixed; **no verdict at `c708f2a8`** | kimi re-verdict | before H0 | C4 |
| BC 275 (Q-794 slot `0.109.0` to `0.110.0`) | `0c1ad6a4` | open, `UNSTABLE` (CI running at filing) | review requested (kimi plus fresh IR), none posted | verdicts and green `ci-required`; first of the serial chain; if BC 274 merges first, CHANGELOG union, never `--ours/--theirs` (coordinator ruling `1128Z`) | before H0 if C12 code is in this freeze | C12 |
| BC 276 (slice 2 BC part, test-only spec) | `3e8c08d2` | DRAFT, `UNSTABLE` | requested, none posted | not on the critical chain (no production line); merge before H0 or drop | optional; refused after H0 | C12 |
| workspace 660 (snapshot route, TEST compose, Caddy) | `40488bb2` | DRAFT, `UNSTABLE` | requested, none posted | **merge hold**: must not merge before the platform image with `main-control-plane.js` is released (first TEST release afterwards fails closed on an old image); U-8 decision on `--hold marketplace` | not a key; may follow H0, but the image it needs carries the Marketplace pin, which is before H0 | C12 |
| Marketplace 750 (Q-773 `ownedSecrets`) | `417a6124` | open, `UNSTABLE` | requested (kimi to deepseek and IR, `1132Z`), none posted | two non-author verdicts (risk 4), CI green | before H0 (moves the Marketplace head) | C2 |
| provider-services 204 (Q-773) | `66103a38` | open, `UNSTABLE` | requested (`1131Z`), none posted | same | before H0 (moves provider-services, which the H0 list treated as immovable) | C2 |
| Marketplace slice-2 PR (pin to BC `0.110.0`, `main-control-plane` entry, role, regenerated route map and ownership registry) | local branch `d0372f7b` | **not a PR** (opens after BC 275 merges, to pin its merge SHA) | none | BC 275 merge; U-3 pin jump from `0.101.0` (eight minors unread); U-6 `boot-check.mjs` VALID_ROLES decision; kimi plus a fresh IR who wrote none of it (ruling `1128Z`) | before H0 if C12 code is in this freeze | C12 |

### 3.2 Open but not a criterion (do not spend the H0 window on them)

| Class | PRs | Reason |
|---|---|---|
| Blocks activation, not merge, not a criterion | BC 272 (Q-807, `cb9f658e`, kimi APPROVE), BC 274 (Q-811, `d93a9089`, delta re-review requested), BC 277 (Q-809, `6fd817f4`, clinical-safety owner ack requested) | flag `SEPARATION_PORT_PATIENT_IDENTITY_SERVE` stays OFF in every evidence run; if merged before H0 they only move the BC head and add a CHANGELOG union with 275 |
| Deferred after closure, not needed | Clinic 995, 996, 997, 998 (Q-431 IP governance, held by their own text), 1038 (open questions, re-home to the mailbox); Marketplace 581, 706, 726, 747, 748, 749; BC 141, 177, 240, 255 | unchanged from the H0 list, except 747 (pin to BC `0.108.0`) which conflicts with the slice-2 pin on `libs.lock.json` and must be folded or stay deferred |

## 4. C12 and C04 timing: what must land before the H0 re-freeze (Q-383), what is refused afterward (ANALYSIS)

**Always before H0 (criteria C1, C2, C4, C13, C14 need them; none depends on C12):** workspace 650 (after the IR verdict), Clinic 981 (after 650), Marketplace 750, provider-services 204, Clinic 1041, 1048, 1051, the C13 wording PR (section 6 a-1), the C14 declared-file acceptance (a-2), this file or its mailbox copy. After H0 the chain refuses every one of them except 650.

**C12 code, in serial order (strict, per `Q794_SLICE2_DESIGN` and the `1128Z` ruling):** BC 275 -> Marketplace slice-2 PR (pin to the 275 merge SHA) -> platform image release -> workspace 660 -> (coordinator window) flag on. In parallel and independent: Clinic 1047, 1049, 1050, plus the unwritten S04 and Q-795 code (sections 6 and 8). All of these except 660 move a key head, so each is **refused after H0** and forces `H1` (the H0 list section 3 reasoning, unchanged; whether the verifier accepts a mixed head set is UNVERIFIED).

Measured readiness of the C12 code gate proposed in the H0 list section 4 step 3, against today's heads:

| Gate item | State | Label |
|---|---|---|
| BC 273 merged | yes | MEASURED |
| BC 275 merged | no (review not posted, CI not green) | MEASURED / CODE-READ |
| Marketplace slice-2 PR open with `ci-required` green and the pin diff read (U-3) | no PR | MEASURED |
| G5 J2' design APPROVE at head plus founder class D acknowledgement | design IR APPROVE at `49bc8317e`; class D choice unset | CODE-READ / MEASURED |
| Designated TEST environment decided | no (REG-AHC2-DESIGNATED-TEST-ENV class D) | CODE-READ |
| S04 PR list fixed and open | no: 1049 open, F3 and F4 unwritten (section 6) | CODE-READ |

Result: the gate is **not met**. The serial chain has four merges still to do (BC 275, Marketplace slice-2, image, workspace 660) and none has a verdict at its live head. This map does not name H0; it only shows that a freeze today would send every C12 item in section 3.1 (1047, 1049, 1050, 275, 276, slice-2 Marketplace) to `H1`.

**Cross-conflicts to clear before any batch merge (CODE-READ from the PR files):**
1. Clinic 1047 and merged 1045 edit the same CDK allow-list line in `infra/src/kiorly-clinics-management-stack.ts`; the second must take a union.
2. BC 272, 274, 275, 276, 277 all touch `CHANGELOG.md` (and 274/277 `src/service-ports`); union only.
3. Marketplace 747 and the slice-2 pin both edit `libs.lock.json`; 750 and PS 204 pin BC `0.101.0` (`fe63271f`) and do not touch it. If the slice-2 pin jumps to `0.110.0` after 750 merges, rerun 750's boot test on the new pin (UNVERIFIED).
4. Workspace 660 changes `per-service-secret-owners.json`; 650 and 981 also touch the owner map. 650 first, then 660 takes a union.

## 5. (c) Work needing only a founder sitting (code already on `main`)

| Sitting | What it does | Code it needs, state | Still open on the agent side |
|---|---|---|---|
| SSO-1 | CP-23 step 2 (prefix check) and step 3 (agent-roles saved plan and apply, also the Q-732 revoke); Q-019 `view=host`; F-c register `kiorly-clinic`; S10 provider-edge apply and the `/kx/test/sites` secret; S04 if READY | MERGED: plan checker 1037 (`scripts/separation/agent-roles-plan-check.mjs`), S10 plan checker 1039 (`s10-plan-check.mjs`), authz probe 1044 (`agent-roles-authz-probe.mjs`), S10 post-apply checker 1052 (`s10-post-apply-check.mjs`), all CODE-READ present on `origin/main` | G-2 permission-set procedure (1051, docs); independent plan review at the saved-plan sha (Q-790, review only); coordinator window GRANT; the B-chain needs 650 and 981 for B3, not for the sitting itself. No agent AWS call exists (Q-788 negative half runs only after the apply) |
| ADM-2 | F-a gate record, then agent E2E steps, then F-b revoke (C12) | F-c in SSO-1 first; runner path code is 1050 plus 1047 (section 3.1), **not on main** | C12 cannot use ADM-2 until the snapshot route returns 200 (slice 2 deployed) and G5 is enabled (class D choice) |
| SIG-3 | C15 signature | n/a | not requested before the verifier prints `ELIGIBLE_FOR_FOUNDER_SIGNATURE` |

Count: **3 sittings**. Code gaps behind them: SSO-1 none that is unwritten (all four tools are on `main`), ADM-2 depends on section 3.1 C12 PRs, SIG-3 none. Founder decisions that are not sittings and not code: D1 (C7), scope file (C9, C10), G5 class D choice, designated TEST environment, S10 secret cost and identity rulings.

## 6. (a) Code still unwritten with no queue row (CODE-READ: `WORK_QUEUE.md` at `28839da2f`, grep of every row; absence of a row is UNVERIFIED outside that file)

| # | Gap | Evidence it is unwritten | Criterion | H0 class |
|---|---|---|---|---|
| a-1 | C13 wording PR: remove "(PROPOSAL, coordinator states the target)" from row 13 (R2 ruled 300 s, review PASS) | `ah-c2-manifest.json:811` still contains it; R2 point 4 says "in a later reviewed PR"; `C13_C14_RULINGS_STATUS_CHECK` section 2; no PR, no row | C13 | **before H0** (manifest wording) |
| a-2 | C14 declared-file acceptance and refresh: `ah-c2-c14-declared.json` status reads "PROPOSAL, DRAFT, NOT ACCEPTED", last change `53a938c9f` 28 Dec, `scannedRefs` are 28 Dec SHAs; the three control PRs now exist and are merged (Marketplace 725 `2026-12-28`, provider-services 201 `2026-12-29`, BC 254), which Q-454 set as the condition for accepting ids | file read on `origin/main`; Q-454 is PARTIAL with "no declared-file edit here"; no later row | C14 | **before H0** (verifier input) |
| a-3 | B2 install image and the sha256 constant | `marketplacesplit-b2.tf:17` `mp_b2_install_sha` is 64 zeros; `marketplacesplit-b2-install.sh` substitutes it; no queue row names an image or its owner | C6 (B2 gate) | not a head change if built from the frozen head; image must be built from the frozen Marketplace head |
| a-4 | B3 pre-switch preflight SSM document (`marketplacesplit-switch-preflight`) | not under `agent-roles/` (only the `providersplit-switch2-preflight.sh` pattern exists); `B3_PREFLIGHT_PROCEDURE` is procedure only; no row | C1, C2, C8, C11 (B3) | Clinic `infra/` code: **before H0** |
| a-5 | B3 replay and replay-verify executable documents | procedure doc only (`B3_REPLAY_AND_REPLAY_VERIFY_PROCEDURE`), no `.sh` or `.tf` | C1 to C3 (B3) | before H0 |
| a-6 | B4 `b4-verify` executable document (and the B2 ledger hash record) | `B4_VERIFY_DOCUMENT_SPEC_AND_RUN_SHEET` section 1: `marketplacesplit-b4-*.sh` absent; Clinic 1038 holds only open questions | C1 to C11 (B4) | before H0 |

Consequence (ANALYSIS): a-3 to a-6 are the code the B1 to B4 windows run. They are Clinic `infra/` files, so they are refused after H0; with H0 named first they could only run from an unmerged recorded head. Six rows for 6 gaps (a-1 and a-2 are manifest and declared-file edits, a-3 to a-6 code).

### 6.1 Written-down-as-needed but with a queue row and no PR yet (for completeness; not counted in (a))

| Row | Gap | Criterion |
|---|---|---|
| Q-795 | read path for the persisted `kiorly-clinic` snapshot row so the readback shows `launchLocked: true`, `gateSatisfied: false` (repo field says Clinic; where the code lands is UNVERIFIED) | C12 |
| Q-819 | S04 PR set on the designated TEST (see section 7); the plan lists F3, F4, F5 and the allow-list but fixes no PR list | C12 |
| Q-818 | create-only IAM proposal for F-c step 1 (docs, no code) | C12 |
| Q-495 | enforcement hardening, only if founder option A | C7 |
| Q-439 | C14 dispatch prerequisites and drafts (docs; dispatch itself after H0) | C14 |
| Q-384, Q-385 | C9, C10 BEFORE snapshots; BLOCKED on the private scope file | C9, C10 |

## 7. (d) Work needing the designated-TEST decision (REG-AHC2-DESIGNATED-TEST-ENV, class D)

All CODE-READ in `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN` and `DESIGNATED_TEST_ENV_DECISION_CARD`; none is built, none has a queue row beyond the umbrella Q-819.

| # | Code | Why it waits for the decision | Option A (alias Demo) | Options B, C (new stack) |
|---|---|---|---|---|
| d-1 | F3: parameterise `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh` and `s04-founder-session-preflight.mjs` (function regex and host are pinned to Demo; a TEST host is only a WARN via `--test-host`) | the exact function name and host are the decision | small change, accepts the designated host | same change plus new function and host |
| d-2 | allow-list: add `fixture.kx-s04-reviewer` and `fixture.kx-test-only-plan` to the designated function (`infra/tofu/modules/product-stack/demo_seed.tf:41`, CDK `stack.ts:317`) | the tofu allow-lists lack the reviewer operation and the db-seed handler does not register it | already present on the Demo CDK stack | a Clinic PR, risk 4 |
| d-3 | F4: S04 step recording PASS only after a `VERIFIED` read-back (`remote-journey.mjs:217-221` hard-codes `PARTIAL`, so `steps_pass == 20` is unreachable) | independent of the environment, but C12 acceptance needs it and Q-819 owns it | needed | needed |
| d-4 | E8: one read-only capability that requires `VERIFIED` (Q-787 R9, name not chosen) | row Q-787 exists, OPEN | needed | needed |
| d-5 | 1047 and 1050 target the Demo seed function; `direct-site-synth` refuses any environment name other than `test`, `demo`, `kx-test` (`seed-contract.mjs:252`, `direct-site-synth.seed.ts:27`) | Option A keeps both valid; Option B (tofu `staging`) makes `ENV_NOT_TEST` fire, so a code change is needed | none | change to the environment allow-list (risk 4) |
| d-6 | Clinic OpenTofu staging apply, only if Option B or C | class E (new paid resource, ESTIMATE USD 70 to 120 per month, UNVERIFIED) | none | founder apply |

Count: **6 items** (d-1 to d-4 are code unwritten, d-5 a conditional change, d-6 an apply). Recommendation recorded in the card is Option A plus an independent equivalence record; undecided.

## 8. Per-criterion residue (code only; each row cites a section above)

| C | Code still needed | Where |
|---|---|---|
| 01 | 650 merge; a-4, a-5 (B3) | 3.1, 6 |
| 02 | 650, 981 merges; 750 and 204 (`ownedSecrets`); Q-774 cleared or accepted in writing before any per-domain bag is valued | 3.1 |
| 03 | none unwritten (1037, 1039, 1044, 1052 merged); founder apply only | 5 |
| 04 | none beyond the pre-H0 set in section 4; 1048 verdict; the H0 command set R0 to R16 is in 1048 (not merged) | 2, 4 |
| 05 | none (offline tooling merged; P5b PRs are tail) | 3.2 |
| 06 | a-3 (image), a-6 | 6 |
| 07 | none; Q-495 only if option A; wording edit before H0 only if D1 amends text | 6.1 |
| 08 | none beyond B3 and B4 documents | 6 |
| 09, 10 | none (founder scope file); BC 272 is activation only | 3.2 |
| 11 | none (Q-019 is a human step) | 5 |
| 12 | 275, slice-2 Marketplace PR, 660, 1047, 1049, 1050, Q-795, d-1 to d-4; all subject to section 4 | 3.1, 7 |
| 13 | a-1; first scheduled dump needs B2 | 6 |
| 14 | a-2; Q-439 drafts; dispatch after H0 | 6 |

## 9. Counts and the single most urgent item

| Category | Count | Items |
|---|---|---|
| (a) unwritten, no queue row | **6** | a-1 to a-6 |
| (a) unwritten, queue row exists, no PR | 6 rows | Q-795, Q-819, Q-818, Q-495 (conditional), Q-439, Q-384/385 (blocked) |
| (b) written, unmerged, serving a criterion | **13 PRs + 1 unopened branch** | 650, 981, 1041, 1047, 1048, 1049, 1050, 1051, 275, 276, 660, 750, 204; Marketplace slice-2 |
| (b) open, not a criterion | 18 PRs | 3 activation-blocking (BC 272, 274, 277) and 15 deferred |
| (c) founder sitting only | **3 sittings** | SSO-1, ADM-2, SIG-3 (code for SSO-1 is merged) |
| (d) designated-TEST decision | **6 items** | d-1 to d-6 |

13 + 3 + 15 = 31 open PRs, matching table 0.

**Most urgent code item (ANALYSIS):** get BC 275 reviewed and merged, because the Marketplace slice-2 PR cannot open until it has a merge SHA, the four-merge chain is the longest serial path on the board, and its position decides whether C12 shares `H0` with C1 to C11 or needs `H1`. For C04 itself the gating items are the IR verdict on workspace 650 and the Q-829 update of Clinic 981.

## 10. Non-claims and UNVERIFIED

No criterion is MET or moved. UNVERIFIED: whether `33761268` fixes the 650 size-limit finding (kimi APPROVE, IR pending); the review state of any PR beyond `review-head:` headers committed to `origin/main` (PR comments not read); whether workspace `main` is in the C9/C10 head set; whether the verifier accepts a mixed head set; the content of the Marketplace pin jump (U-3); whether any queue row exists outside `WORK_QUEUE.md` for a-1 to a-6; whether Q-795's code lands in Clinic or backend-components. PR and CI states move every few minutes; re-run section 0 at F0.
