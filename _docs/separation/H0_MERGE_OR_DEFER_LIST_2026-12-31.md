# H0 merge-or-defer list: every open PR that moves a candidate head (30 Dec 2026)

Author: `claude` (docs only). Answers the open item in `AH_C2_NEXT_ACTION_MAP_2026-12-31.md` (C04 row, section 4 finding 1): "the merge-or-defer list for every PR that moves a candidate head". **No merge, push to a PR branch, review record, freeze, H0 choice, manifest or evidence write, deploy, window or secret.** No criterion is claimed MET; only `node scripts/separation/ah-c2-verify.mjs` prints MET. The decisions below are a **recommendation to the coordinator**, who names `H0`.

Labels: MEASURED = `gh pr list` / `gh pr view` on 2026-12-30 about 10:51Z (moves with every merge; re-read at F0); CODE-READ = file at `origin/main` `bddd6131a`; ESTIMATE = judgement, not measured; ANALYSIS = reasoning, not a measurement; UNVERIFIED = not checked.

## 1. What is frozen and what "moves a head" means (CODE-READ)

Sources: `Q383_H0_REFREEZE_RUNBOOK_2026-12-31.md` (sections 3 to 6), `Q383_REFREEZE_RUNBOOK_2026-12-31.md`, `scripts/separation/ah-c2-registration-chain.mjs`, `ah-c2-manifest.json` (keys read: `backend-components`, `clinic`, `marketplace`, `provider-services`; all four `sha` are still null).

| Candidate key | Repo (`main`) | Rule once frozen | Read 30 Dec ~10:51Z (MEASURED) |
|---|---|---|---|
| `clinic` | `mshall/kiorly-clinic` | `H0` = `main` at F1. Every path in `git diff H0..T` must be under `_docs/` (chain rule 2b). Under `_docs/` the whole of `_docs/separation/` is a verifier input: any change there, **including a new file** unless it is a new evidence file the head manifest references, is refused (`R1_INPUT_PATH_CHANGED`). Existing mailbox files may not be modified (`R1_MAILBOX_RECORD_MUTATED`), additions are fine | moves every few minutes |
| `marketplace` | `mshall/kiorly-marketplace` | `main` at F1 and strictly equal at F11 | merge of 723 (`8d9debce`) |
| `provider-services` | `mshall/kiorly-provider-services` | same | `d236340c`, no open PRs |
| `backend-components` | `mshall/kiorly-backend-components` | same | merge of 271 (`85286745`) |

Not a manifest key, so its `main` is not frozen by the chain: `kiorly-workspace` (650 lands there). Whether workspace `main` belongs in the C9/C10 head set is UNVERIFIED (runbook section 9 item 8).

**A PR moves a frozen head when** it merges into `main` of a key repo and, for Clinic, touches any path outside `_docs/` or anything under `_docs/separation/`. If a non-Clinic head moves between F1 and F11 the runbook redoes F1 with new SHAs; if a candidate SHA changes after Q-383, C9/C10 BEFORE evidence is invalidated (Q-388 reruns). Pushing to a PR branch, merging `origin/main` into it, or a retarget creates a new head and voids its review records (Q-776), so a PR that is merged before H0 needs its reviews at the exact head it merges at.

Consequence found while writing this list (CODE-READ): **docs under `_docs/separation/` are not free after H0.** This file, `AH_C2_NEXT_ACTION_MAP`, both Q-383 runbooks, and Clinic 1038 and 1041 must be on `main` before `H0`, or they are refused later. Mailbox files (`_docs/agent-mailbox/`) and other `_docs/` paths stay allowed.

## 2. The list (open PRs, MEASURED 30 Dec ~10:51Z; 26 PRs in 4 repos)

Decision key: **MERGE-BEFORE-H0** (must be on `main` before F1; reviews and CI at the exact head, coordinator `safe-merge`, author never merges), **DEFER-AFTER-CLOSURE** (merge only after the registration chain and the final verifier run, or after a written re-freeze decision), **NOT-NEEDED** (no frozen path, or no AH-C2 criterion needs it), **CONDITIONAL** (depends on the section 4 decision). Authors are agent names from branch prefixes; all PRs are opened with the shared `mshall` login.

### 2.1 Clinic (`mshall/kiorly-clinic`, key `clinic`)

| PR | What (files) | State | Decision | Criterion served and reason | Reviews and CI needed | Owner |
|---|---|---|---|---|---|---|
| 981 | Q-532 owner-map config (`scripts/separation/foreign-secret-audit*`) | DRAFT, CLEAN, `b3d4064e`, about 1130 commits behind main | **MERGE-BEFORE-H0** | C2 (foreign-secret count 0 at B4). Code path, so merged after H0 the chain refuses | merge `main` once (after 650), new head, fresh deepseek plus claude-independent-reviewer APPROVE at that head (risk 4), undraft, `ci-required` | kimi author; coordinator merges; ESTIMATE 1.5 to 2 h after 650 (H0 blockers analysis) |
| 1037 | CP-23 step 3 agent-roles plan checker (`scripts/separation/agent-roles-plan-check*`) | open, CLEAN, `69b147d8`, no review yet | **MERGE-BEFORE-H0** | C3 and C1/C2 chain: the SSO-1 apply (CP-23 step 3, also the Q-732 revoke) needs the checker merged and an independent plan review (map C3, section 3 SSO-1 rule) | exact-head review by one non-Claude (kimi or deepseek) plus claude-independent-reviewer; remove the "draft, never merge without review" wording if it is in the squash title; `ci-required` | claude author; coordinator merges |
| 1039 | S10 saved-plan checker (`scripts/separation/s10-plan-check*`) | open, CLEAN, `7bbfdf85`, review requested (mailbox `20261230T1200Z`) | **MERGE-BEFORE-H0** | C12 (S10 is in SSO-1 with F-c; SSO-1 must not open for it unless the checker is merged and a plan review is in) | same as 1037 (risk 3) | claude; coordinator |
| 1040 | S10 post-apply read-only checker (`scripts/separation/s10-post-apply-check*`) | DRAFT, CLEAN, `c877cc8d`, review requested | **MERGE-BEFORE-H0** (low urgency) | C12 (Q-800 post-apply DNS, TLS, edge checks). Fallback if not reviewed in time: run it from the reviewed PR head SHA and record that SHA, since it is read-only; no code merge is possible after H0 | one non-Claude plus IR at the exact head; undraft | claude; coordinator |
| 1044 | offline agent-roles authz probe (`scripts/separation/agent-roles-authz-probe*`) | DRAFT, CLEAN, `9f24dc85` | **MERGE-BEFORE-H0** | C3 (denials at least 123 per database; gates G-3, G-5 of the same apply) | same | claude; coordinator |
| 1045 | Q-786 fresh synthetic applicant seed (`apps/api/prisma/`, `infra/lambda/demo-seed/`, stack) | open, UNKNOWN, `0c9205c0`; IR APPROVE at this head on main (`582a1d8b1`); second reviewer open (Q-813) | **MERGE-BEFORE-H0** (insurance) | C12 (S04). Needed only for a repeat or reject run (S04 plan F8), so low risk to skip, but a retry after H0 would need a re-freeze | second non-Claude exact-head review (kimi), `ci-required` | deepseek; coordinator |
| 1046 | Q-796 G5 allow `fixture.direct-site-synth` on the TEST Demo seed function (`infra/src/...stack.ts`, test) | DRAFT, CLEAN, `618f48dc` | **MERGE-BEFORE-H0** | C12 (G5 J2 option A, founder decision 31 Dec). Risk 4 | two non-author reviewers at the exact head (one non-Claude), undraft, `ci-required`. Alone it does not complete G5 (see section 3) | claude; coordinator |
| 1041 | CP-23/Q-732 sitting prep doc (`_docs/separation/CP23_Q019_SSO_SITTING_PREP_2026-12-31.md`) | open, UNKNOWN, `80c115ee` | **MERGE-BEFORE-H0** | C1/C3 sitting readiness. Docs only, but under `_docs/separation/`, so refused after H0 | one non-author read | deepseek; coordinator |
| 1038 | B4 `b4-verify` open questions (`_docs/separation/B4_VERIFY_...`, one mailbox file) | DRAFT, CLEAN, `610480ca` | **NOT-NEEDED** as a PR before H0 | Open questions, not a deliverable. If not final before F1, re-home the text as a mailbox file (additions allowed) and close the PR; merging it after H0 is refused | none | claude |
| 995 | Q-431 P2 IP-impact rules (`scripts/ci/`) | open, UNKNOWN, `46038b5a`, CI pass | **DEFER-AFTER-CLOSURE** | Held for H0/R10 by its own text; touches `scripts/ci/**`. Serves the IP programme, not an AH-C2 criterion | unchanged | deepseek; coordinator after the chain |
| 996, 997, 998 | Q-431 P3 to P5 (`scripts/ci/`, `.github/workflows/ip-exposure*.yml`) | open, CLEAN, stacked on 995 (base is the previous branch, not `main`) | **DEFER-AFTER-CLOSURE** | same; 997/998 change workflows, so retarget and re-review after 995 | unchanged | deepseek |

Not yet open but required before H0 (CODE-READ, map section 2): the **C13 wording PR** (remove "PROPOSAL" from row 13 after R2; manifest wording is refused after H0), the **C7 wording PR** only if founder decision D1 amends the text, and any other manifest wording edit. These are `_docs/separation/` files, so they are MERGE-BEFORE-H0 by the same rule.

### 2.2 Workspace (`mshall/kiorly-workspace`, not a manifest key)

| PR | What | State | Decision | Reason | Reviews and CI | Owner |
|---|---|---|---|---|---|---|
| 650 | Q-524/Q-609 per-domain key env delivery (`infra/tofu/deploy/env/*`, `kx-render-env.sh`) | open, CLEAN, `33761268`, `ci-required` pass; IR re-review requested (`c36f7a415`) | **MERGE-BEFORE-H0** | C1 and C2: env rendering that keeps `provider.env` and `marketplace.env` apart from `platform.env`; 981 merges after it. Not a key, so it would not break the chain, but B1 to B3 consume it and the landing order puts it first | IR plus a second non-author APPROVE at `33761268`; earlier head was CHANGES_REQUESTED for the `compute_host` `tofu test` size limit, whether `33761268` fixes it is UNVERIFIED; Q-774 cleared or accepted in writing | deepseek; coordinator |

### 2.3 Marketplace (`mshall/kiorly-marketplace`, key `marketplace`)

| PR | What | State | Decision | Reason | Owner |
|---|---|---|---|---|---|
| 747 | Q-715 pin to BC 0.108.0 plus ops visibility of QUARANTINED events (19 files, includes regenerated OpenAPI, route map, `libs.lock.json`) | open, CLEAN, `da4ac096` | **DEFER-AFTER-CLOSURE** | Queue says "below the separation critical path"; serves audit durability, no AH-C2 criterion. It moves the Marketplace head, and its `libs.lock.json` pin bump overlaps the Q-794 slice-2 pin (separate bump from 0.101.0 to a later BC). If the C12 route is taken (section 4), fold it into that one pin PR instead | deepseek |
| 726 | Q-338 slice 1 PSP ingress fail-closed | DRAFT, DIRTY, `9ba94374` | **DEFER-AFTER-CLOSURE** | Landing order row 7 and the H0 blockers analysis: out of pre-S0, draft, one conflicting file; Q-768/769/770 needed before the pay role can go REMOTE. Defer in writing | cursor/deepseek |
| 749 | Q-768/Q-769 guard gaps, stacked on 726's branch | open, CLEAN, `9667daca` | **DEFER-AFTER-CLOSURE** | stack follows 726 | deepseek |
| 748 | Q-771 read-only pre-deploy env check (`scripts/separation-env-check*`, `.github/workflows/ci.yml`) | DRAFT, CLEAN, `529ca4d6` | **DEFER-AFTER-CLOSURE** (coordinator to confirm) | Landing order says the env check is required "before any deploy" of 723's boot rules. It can run read-only from the reviewed PR head SHA, recorded in the evidence. Whether any B-window deploys a Marketplace image from the frozen head is UNVERIFIED; if yes, this becomes MERGE-BEFORE-H0 | claude |
| 706 | Q-091 P12-16 PR-4 (red tests) | DRAFT, DIRTY | **DEFER-AFTER-CLOSURE** | red-test draft, no criterion | cursor |
| 581 | P5b VerticalBooking leaves the Marketplace schema | DRAFT, DIRTY | **DEFER-AFTER-CLOSURE** | C5 tail: P5b drop is founder-gated and comes after the P5a closure window | claude |

### 2.4 Backend-components (`mshall/kiorly-backend-components`, key `backend-components`)

| PR | What | State | Decision | Reason | Owner |
|---|---|---|---|---|---|
| 271 | Q-718/Q-767 | **MERGED** (`85286745`) | none | Already in the head. Specialist-review record completeness (Q-781) is UNVERIFIED | n/a |
| 273 | Q-794 slice 1 snapshot-only owner module | DRAFT, DIRTY, `84c62d15`, IR APPROVE at that head; a rebase voids it | **CONDITIONAL** | C12 (S11 snapshot route returns 404 today). First link of the slice-2 chain. MERGE-BEFORE-H0 if the freeze waits for C12 code, otherwise DEFER-AFTER-CLOSURE (section 4) | deepseek |
| 272 | Q-807 per-operation caller scope, fail-closed (`src/service-ports/*`) | open, CLEAN, `cb9f658e`, stacked branch (retarget to `main`, 271 merged) | **DEFER-AFTER-CLOSURE** | Blocks **activation** of `SEPARATION_PORT_PATIENT_IDENTITY_SERVE`, not merge; the flag stays OFF in every evidence run. Becomes MERGE-BEFORE-H0 only if any window turns that flag on, which is founder-gated | deepseek |
| 255, 240 | Q-125 signature design red tests; Q-091 owner-read contract red tests | DRAFT | **DEFER-AFTER-CLOSURE** | red-test drafts, no criterion | kimi, cursor |
| 177 | P5 contract step, `verticalBooking` leaves lists (0.78.0) | DRAFT, DIRTY | **DEFER-AFTER-CLOSURE** | C5 tail, founder P5b gate | claude |
| 141 | language switches class Module, default ON (0.9.0) | DRAFT, DIRTY | **DEFER-AFTER-CLOSURE** | no criterion; version slot is stale | w347 |

### 2.5 provider-services

No open PR (MEASURED). `provider-services` `main` `d236340c` is the only candidate that cannot move, and nothing here proposes to.

### 2.6 Counts

| Class | Count | PRs |
|---|---|---|
| MERGE-BEFORE-H0 | 9 | Clinic 981, 1037, 1039, 1040, 1041, 1044, 1045, 1046; workspace 650 (plus the not-yet-open C13 wording PR) |
| NOT-NEEDED | 1 | Clinic 1038 (re-home to the mailbox) |
| CONDITIONAL on section 4 | 1 | BC 273 (plus the not-yet-open slice-2, G5 J2 and S04 PRs) |
| DEFER-AFTER-CLOSURE | 15 | Clinic 995 to 998 (4); Marketplace 747, 726, 749, 748, 706, 581 (6); BC 272, 255, 240, 177, 141 (5) |
| Already merged | 1 | BC 271 |
| Total open | 26 | 13 Clinic, 6 Marketplace, 6 BC, 1 workspace |

Reading note: in the MERGE-BEFORE class only 981 and 650 are on the AH-C2 critical path for C1/C2 (map sections 2 and 5). The other seven are checker and fixture tooling for the SSO-1 apply (C3) and for C12; each is small, CLEAN today, and each needs only its exact-head reviews. Skipping one is not fatal but its tool can then only run from an unmerged, recorded head.

## 3. The central tension: C12 code versus the freeze (ANALYSIS)

What C12 still needs in code (CODE-READ: `Q794_SLICE2_DESIGN`, `G5_J2_RUNNER_PATH_DESIGN`, `S04_C12_TEST_ENVIRONMENT_EVIDENCE_PLAN`, `WORK_QUEUE` Q-794, Q-795, Q-796, Q-815, Q-819):

| C12 piece | Repo (key?) | State today | Not ready because |
|---|---|---|---|
| Q-794 slice 1 (BC 273) | BC (key) | DRAFT, DIRTY, rebase voids IR APPROVE | needs rebase plus fresh reviews |
| Q-794 slice 2: BC version slot, Marketplace pin plus entry plus role, platform image tag, workspace compose plus Caddy | BC, Marketplace (keys), workspace | no PR open | strictly ordered chain (BC merge, slot, MP pin, image, WS); the MP pin jumps `0.101.0` to a later minor, "the largest unknown" (design U-3, eight minors of unrelated BC change, not read) |
| G5 J2 runner path (Q-815): `issue` action, `seed-contract`, `run.mjs`, runner script, `deploy-aws-demo.yml` | Clinic (key) | design reviewed **CHANGES_REQUESTED** (`113d33a0c`); only PR 1046 exists | a secret now crosses the Lambda payload boundary: new risk-4 review plus a founder class D acknowledgement; possible IAM change is founder-only |
| S04 PR set (Q-819) | Clinic | plan only; 1045 open | designated TEST environment not decided (REG-AHC2-DESIGNATED-TEST-ENV, class D); the PR list is not fixed |

ESTIMATE: against about 35.5 h to 31 Dec 22:30Z, the slice-2 chain alone has four serial merges, each needing exact-head independent reviews and a CI run, plus an image build, and G5 J2 waits for a design re-review and a founder acknowledgement with no ETA. It is not credible that all of them are written, reviewed and merged by that time, and nothing in the repo measures otherwise.

**The 22:30Z time is not a freeze deadline (CODE-READ, runbook sections 6 and 7).** It is the expiry of the *old* 28 Dec C4 record, which already gives no credit (candidates null, no verifier, its `df8ea3e5` is no longer a docs-only ancestor) and must never be edited or refreshed. A new record carries its own 72 h from its own `executedAtUtc`; the programme has no calendar deadline (pre-launch evidence-gates rule). So delaying H0 past 22:30Z loses nothing recorded; the only real cost of delay is idle sitting and agent time.

What an early freeze (without C12 code) does to C12:

1. Every C12 slice after H0 is refused by the chain: Clinic code is outside `_docs/`; Marketplace, BC and provider heads must stay equal to F11.
2. C12 therefore needs a second freeze `H1`. At `H1` all four SHAs are re-read, C4 is regenerated (cheap if done before the B windows; needs F3 to F11 plus a kimi ANSWER), and any evidence already taken at `H0` for the moved repos is bound to old heads. Per the runbook that is invalidation for C9/C10 BEFORE and a redo of F1 onward for the rest; whether the verifier accepts C12 at a later head set than C1 to C11 is UNVERIFIED (I read no rule that allows mixed head sets, and strict equality is the stated rule).
3. In practice, B1 to B4, SSO-1 and the C1, C2, C3, C5, C6, C8, C9, C10, C11, C13 evidence (11 sitting-gated criteria per the map) would be re-run or re-bound at `H1`. That costs a repeated founder SSO-1 sitting, which is the scarce resource.

## 4. Recommendation (ANALYSIS; a coordinator decision, not a founder ask)

H0 placement is the coordinator's call (map section 4 finding 1). It needs no founder decision. The only founder-held inputs it touches (designated TEST environment, G5 acknowledgement, ADM-2) are already registered and unchanged.

Ordered recommendation:

1. **Do not tie H0 to 22:30Z.** Let the old record expire (runbook section 7). Say so in one mailbox FYI so nobody treats the clock as a freeze deadline.
2. **Land the ready set now, regardless of C12:** 650, then 981; reviews and merges of 1037, 1039, 1040, 1044, 1045, 1046, 1041; the C13 wording PR; move 1038 to the mailbox. Defer in writing the 15 DEFER PRs (an ANSWER that quotes section 2). Finish and merge every `_docs/separation/` file, including this one, before F1.
3. **Define a measurable C12-code-ready gate** (no calendar): BC 273 rebased with IR plus non-Claude APPROVE at its head; slice-2 BC, Marketplace and workspace PRs open with `ci-required` green and the MP pin diff (U-3) read; G5 J2 design APPROVE at its head with the founder class D acknowledgement recorded; designated TEST environment decided; S04 PR list fixed and PRs open. Evaluate it when step 2 is done.
4. **Branch on the gate:**
   - **Gate met: delay the freeze** and merge the C12 code in the same pre-H0 batch (BC 273 to MERGE-BEFORE-H0, plus the slice-2, G5 and S04 PRs, folding Marketplace 747 into the one pin PR). One `H0`, one SSO-1 evidence set, no re-run. This is the preferred outcome.
   - **Gate not met when step 2 is done and SSO-1 is otherwise READY** (all of: 650 and 981 merged, 1037 and 1044 merged, plan review in, G-2 permission set, window grant): do not hold 13 criteria for C12. **Freeze early without C12 code** and take C12 as a planned `H1` later, accepting the re-run cost in section 3, because the founder sitting would otherwise wait on code that has no ETA. Record in the same ANSWER that C12 is expected to need `H1` and that evidence taken at `H0` for the moved repos will be re-bound or re-run.
   - Never freeze early and then merge C12 code after H0 without naming `H1`: that is the failure the chain refuses.
5. **Why delay is preferred over early freeze when both are possible:** an early freeze moves C12's cost from idle time (free, no deadline) to a repeated founder sitting (scarce) and to a second C4 and C9/C10 cycle. The gate in step 3 keeps the delay bounded by measurable states, not a date.

What an early freeze does to C12, in one line: C12 code can no longer land without `H1`, so C12 cannot reach MET at `H0`; the other 13 are unaffected by that.

## 5. UNVERIFIED and non-claims

UNVERIFIED: whether `33761268` fixes the 650 size-limit finding; the review state of 1037, 1039, 1040, 1044 beyond "requested"; whether any B-window deploys a Marketplace image from the frozen head (decides 748); whether workspace `main` is in the C9/C10 head set; whether the verifier accepts mixed head sets for one criterion; the content of the MP pin diff (design U-3); the PR list for S04 (Q-819 is a plan). Drafts and CI states move; re-run the section 2 reads at F0.

Four statuses of this deliverable: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_DEPLOYED; AH-C2 = no criterion MET. No freeze, SHA, manifest write, evidence write, merge or deploy was performed or requested beyond what section 4 names for the coordinator.
