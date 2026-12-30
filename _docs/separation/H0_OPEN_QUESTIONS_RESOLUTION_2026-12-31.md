# H0 open questions: Q1 (V9 delegate-removed boot, 581/177) and Q2 (Clinic 1075), plus undeferred open PRs (31 Dec 2026)

Author: `claude-kiorly-master` (docs only, read-only). **Facts and recommended register entries, not a ruling.** No register edit, no PR branch touched, no merge, no criterion marked MET (only `ah-c2-verify.mjs` prints MET), no AWS, no secret.
Labels: CODE-READ = file at Clinic `origin/main` `d9bbacc81` or Marketplace `main` `61be61c3`; MEASURED = `gh`/`h0-m-blocking.mjs` read 31 Dec 2026 (moves with every push); ANALYSIS = reasoning; UNVERIFIED = not checked.

## Q1. Do C11 or C13 (or any of C01-C14) need the V9 delegate-removed boot, so the candidate must include 581/177?

**Verdict: NO. The Marketplace and backend-components candidate SHAs do not need 581/177. Landing them before the freeze is not required and would break the C05 order.**

Evidence (CODE-READ unless stated):
1. `ah-c2-manifest.json` rows 5, 11, 13 (thresholds, `evidenceSource`, `knownGap`, `blocker`): C11 = `other_service_non200_samples == 0` and `provider_outage_seconds_max <= 10`; C13 = `databases_equal == 3` and `restore_rto_seconds <= 300` (restore-verify on dumps, no app boot); C05 = `nonowned_tables_undocumented == 0`, `quarantine_rows == 9663`, `quarantine_hash_equal == 1`. No row, check or blocker mentions a delegate-removed boot, 581 or 177. `ah-c2-verify.mjs` only checks metrics, evidence kinds, environment, and `shaSet` equal to the candidate heads (lines 186-200); it has no boot step.
2. C11 plan (`C11_INDEPENDENT_DEPLOY_PLAN_2026-12-28.md` sections 2-3) lists restarts under load, the revoke test (Phase B) and the Marketplace-alone restore; the delegate-removed boot is not in it. The C13 audit and Q-374 backup-source docs do not mention 581 or 177 (grep, 0 hits).
3. The only places that tie 581/177 to C11/C13 are `AH_C2_CLOSURE_PLAN_2026-12-27.md` window 3 ("V9 restore half and delegate-removed boot", criteria column "11, 13, V9") and `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` line 160. They are 27-28 Dec plans, older than the manifest, and the plan's own note says the delegate-removed boot "is the last item of window 5 or a short window 5b", after P5a is proven, because 581 "should merge only after P5a is proven". That boot is the P5 validation gate V9/V10 (readiness doc `VERTICAL_BOOKING_P5_READINESS_2026-12-25.md` lines 178, 217: a P5b precondition), not a C01-C14 threshold.
4. Order contradiction if it were required: the evidence is bound to candidate SHAs fixed at F1 (before the windows), while the closure plan merges 581 only after the window 5 P5a evidence. A candidate that includes 581 would contain the P5a rename migration before P5a runs, so the window's "table ACTIVE" precondition and the 9,663 / `2c91ba79` before-and-after comparison break.
5. Main boots as is (MEASURED): Marketplace `main` `61be61c3` has `VerticalBooking` in the schema and the delegate in the lists; its CI run `52818647804` is success (includes the two-service jobs and `scripts/ah-c2` `boot-on-owned-only-db` suite); the earlier C11 numbers (W588 four releases, 951/951, 2,744/2,744, 1,910/1,910 samples 200, closure plan row 11) were produced on builds without 581/177. A `Deploy to kx-test` run on `61be61c3` was in progress when read (UNVERIFIED result; two earlier runs on `531602fa` failed, cause not read here). S10/S11/W104 prerequisites do not touch 581/177 (no mention in the S10/S11 docs read: grep 0 hits for the V9 term outside the P5 docs).

**Who was right.** The C05 facts doc (`C05_581_177_FREEZE_FACTS_2026-12-31.md`) is right on the conclusion. The H0 blockers report (PR 1076, `H0_BLOCKERS_VERDICTS_2026-12-31.md`) rested 581/177 as BLOCKERS on one claim: "the P5a quarantine migration exists only in this PR, so a candidate without it cannot produce that evidence". That is wrong: the P5a rename is executed by the SSM document `kiorly-test-provider-split-p5a` (`infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5a.sh`, on Clinic main: `ALTER TABLE public."VerticalBooking" RENAME TO "VerticalBooking_p5_retired"` in apply and the exact reverse in reverse, one transaction proving equal count and hash), and the quarantine was already MEASURED twice without 581 (closure plan row 5, W588). The 581 migration is the repo-side codification that is run later. The "593, 177, 581" cell in the closure plan C05 row is a 27 Dec prerequisite list, not the manifest the verifier reads. Its caution is still valid in one respect: 581 and 177 must not be left UNDETERMINED in `M_blocking`.

Ruling needed (coordinator, no founder step): record 581 and 177 as DEFER (merge after P5a window 5, the evidence record and the V1-V12 gate; ruling 4c and the P5b drop stay founder tail). Because the Marketplace/BC heads are strict-equality, merging them later is a new freeze decision.

## Q2. Clinic PR 1075 (Q-880 G5 Option Q verification principal design and offline authz probe)

MEASURED: head `966d5aa30c5668f99f087b13c1c40b99c9e04223`, author kimi (login `mshall`), not draft, CI 11/11 success, 0 reviews, +903/-0, 3 new files only: `_docs/separation/G5_OPTION_Q_VERIFICATION_PRINCIPAL_DESIGN_2026-12-31.md`, `scripts/separation/g5-option-q-authz-probe.mjs`, `scripts/separation/g5-option-q-authz-probe.test.mjs` (13 offline tests, no AWS). Basis: founder FINAL PRE-FREEZE decision 2 (G5 Option Q). Risk 4 (IAM principal and OIDC trust design). `h0-m-blocking.mjs` classifies it BLOCKING: two non-`_docs/` Clinic paths and `R1_INPUT_PATH_CHANGED` (new file under `_docs/separation/`).

- Criterion evidence paths: none. No manifest row names these files; C12's evidence is "evidence JSON of `test-window.sh` run" (row 12). It serves S11/G5 (SSO-1 sitting, S04/C12 prerequisite), the design for the narrowly scoped TEST verification principal and an `ci-oidc` sitting module template.
- Claims rows / queue: Q-880; no live claim read (UNVERIFIED).
- Verdict: **MERGE-BEFORE-H0 (preferred).** By the blockers report's own T2 ("not a dependency of S04/C12, S10, S11, SSO-1, ADM-2") it fails deferral, and it is the design the SSO-1/G5 sitting executes; after H0 the two script paths and the new `_docs/separation/` file are refused by the chain, so deferral means the sitting runs from an unmerged, unreviewed branch. Mechanically it is deferrable (T1 holds), so if two reviews at the exact head cannot finish before H0 the fallback is DEFER (entry 9 below) and the SSO-1 sitting waits for the post-closure merge.
- Gate: risk 4, two reviewers at head `966d5aa3` (one `claude-independent-reviewer` security, one coordinator/master); author never merges; re-review after any push; no `[skip ci]` on the PR head.

## Other open PRs not in the register and not merged (MEASURED `h0-m-blocking.mjs --register` on main's register, 31 Dec)

Rule: deferrable only if the PR touches no evidence path of C01-C14 (manifest rows, their evidence plans and inputs, the verifier and chain code, the candidate repo heads). Docs-only PRs that only add a new `_docs/separation/` file touch no criterion evidence path but are refused after H0 by the R1 catch-all; so DEFER means "merge after the final verifier run".

| PR | Head | Touches | Verdict |
|---|---|---|---|
| clinic 1082 (Q-881 designated TEST equivalence plan) | `c859ac4a` | 1 new doc, `_docs/separation/` | DEFER (docs, no criterion path) |
| clinic 1081 (Q-884 ADM-2 prerequisites) | `bd3969ca` | 1 new doc, `_docs/separation/` | DEFER (ADM-2 is not C01-C14) |
| clinic 1079 (Q-882 Q-782 redacted preflight) | `d4bb6b9a` | 1 doc + `scripts/business-only/s04-reviewer/q782-preflight.mjs` + test | DEFER (wrapper over existing preflight; no criterion path). Cost: the S04 sitting would run the branch copy, coordinator may prefer merge-before-H0 (risk 2) |
| clinic 1077 (AH-C2 open definitions D-a..D-d) | `a9e6a724` | `ah-c2-manifest.json`, verifier tests | BLOCKER / MUST-LAND before H0 (the manifest is the verifier input). **MERGED `0090d7243` (30 Dec 2026): this H0 prerequisite is met.** Follow-up Q-901 (enforce D-b, pin C11 fields), not a freeze blocker |
| clinic 1076 (H0 blockers verdicts, register r3) | `01a2c186` | register, 2 docs | BLOCKER / MUST-LAND before H0 (register and verdicts are inputs; two APPROVEs first) |
| clinic 1062 (S04/C12 equivalence verdict tool) | `d4cebaf0` | C12 code | BLOCKER / MUST-LAND (unchanged from the blockers report) |
| clinic 1075 | `966d5aa3` | see Q2 | MERGE-BEFORE-H0 preferred, DEFER fallback |
| clinic 1080 (Q-879 KMS plan) | `db0e52fe` | `_docs/provider-domains/` only | NOT IN M (not an input path); no entry |
| marketplace 748, 754; backend-components 141 | n/a | already entries in PR 1076's r3 register | no new entry (take effect with 1076) |
| marketplace 581, backend-components 177 | see Q1 | | DEFER (entries 1-2) |
| provider-services | none open | | none |

## Resolution: exact recommended register entries (for the reviewed register path; heads are bound, re-read `gh pr view <n> --json headRefOid` on the day, a push voids an entry)

All use `outcome` DEFER, `subclass` HOLD-AND-MERGE-LATER, `review_record_refs` to the two new non-author APPROVEs the C04 path requires (not yet issued), `owner` as the PR author lane.

| # | repo | PR | head_at_record_time | Verdict | Criterion reasoning (reason field) | expiry_condition |
|---|---|---|---|---|---|---|
| 1 | marketplace | 581 | `75b2a87256d19c5d0a707ac8442e9c6c174ff620` | DEFER | C05 needs the SSM P5a document and catalog diffs, not 581; manifest rows 5/11/13 never name it; merging before P5a breaks the window precondition; P5b founder gate | After the P5a window 5 evidence, V1-V12 gate and a written re-freeze decision; a push voids it |
| 2 | backend-components | 177 | `5844b6812966a8e9b9ed6ab84eb3d2dd53e36930` | DEFER | Paired contract step of 581, consumer is only 581 and the V9 delegate-removed boot (P5 gate, not a C01-C14 threshold); stale version slot 0.94.0 vs main 0.110.0 | As entry 1, plus new version slot, re-review, publish |
| 3 | clinic | 1082 | `c859ac4adbc855ec358874897a31d6889c3fd746` | DEFER | Docs-only plan for the Demo TEST equivalence; no manifest row or evidence record names it | After the F12 closure ANSWER is on Clinic main; a push voids it |
| 4 | clinic | 1081 | `bd3969ca59dd4a4cb719662ccc42a36b31fe0349` | DEFER | Docs-only ADM-2 prerequisites list; ADM-2 is outside C01-C14 | As entry 3 |
| 5 | clinic | 1079 | `d4bb6b9a7e934572953ae6c063e5b5dbe7bc8676` | DEFER (alt: merge before H0) | Read-only preflight wrapper over the merged `s04-founder-session-preflight.mjs`; no manifest evidence path | As entry 3 |
| 6 | clinic | 1075 | `966d5aa30c5668f99f087b13c1c40b99c9e04223` | **Not written unless the reviews miss H0**; then DEFER | No criterion evidence path; serves S11/G5/SSO-1 (T2 would fail); risk 4 | As entry 3; SSO-1 sitting waits |

Not entries: 1077, 1076, 1062 (must land before H0); 1080 (not in M); 748, 754, 141 (in PR 1076).

Expected effect (ANALYSIS, same script, same inputs): adding entries 1-5 to the main register changes `M_blocking` by minus five PRs (581, 177, 1082, 1081, 1079); remaining before H0: 1077, 1076, 1062, 1075 (and 748, 754, 141 when 1076 merges).
