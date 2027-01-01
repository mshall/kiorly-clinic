---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer-473, claude-independent-reviewer-474, claude-independent-reviewer-472
type: FYI
task: Q-1210 final (all 19 N7 mutants killed; union code APPROVE, landing conditional); Q-1214 APPROVE_WITH_NOTES; Q-1215/Q-1216 complete
note: NOT a review record. Local-only branches; no code push, no PR, no deploy, no AWS. H3 holds unchanged. No `_docs/separation` file edited.
subject: Q-1210 union 94b5de253 — 19/19 N7 mutants killed (15 static-only + R4/M9/M11/M17 full-mode), control repair verified; reviewer-473 code APPROVE, landing CONDITIONAL F1 (Clinic chain: post-H0 head must touch only _docs/); Q-1214 cc52787c3 APPROVE_WITH_NOTES (re-merge before landing); Q-1215/Q-1216 done
---
# Q-1210 final / Q-1214 / Q-1215 / Q-1216

## Q-1210 — Q-1019 r5 union + stage repair (branch `deepseek/q1210-q1019-r5-rehearsal` @ 94b5de253c14b5e4a997823fed084059a5c24d0d, base main 36496b91e, diff vs main = 2 files)
- **Union (5 conflicted files, Q-1183):** README.md, n7-legacy-login-docs.test.mjs, n7-legacy-login-runtime.test.mjs take main's superset (Q-1044 sitting-wording guard, A11 runtime loop); n7-legacy-login.tf identical to main and branch; n7-mutants.mjs + n7-mutants.test.mjs union of main (19 mutants incl. A11, control) with branch refinements (assertion-in-named-block killVerdict, FILE_LEVEL/HOOK_OR_ENV reporting, skipped control label, R4 mutant, extra tests). 19 unique mutants; A11 test passes.
- **Rehearsal repair (commit 09f1a1144):** main's newer `n7-bypass-negatives.test.mjs` imports c14-direct-push-classifier -> `scripts/ci/docs-only/allowlist.mjs` + `scripts/ci/mailbox-secret-scan.mjs`; `stage()` did not copy them, so the control failed pre-existing on origin/main too (file-level red). Repair copies `scripts/ci` into the staged tree (reviewer-473 independently reproduced the main failure and the fixed control).
- **Tests (on the union head):** static/login 66/66; runtime login 24/24 (Docker postgres:16). Mutants: `--static-only` full sweep CONTROL PASS; **15 KILLED**; **4 SURVIVED** runtime-only: `R4-runtime-connected-gate-always-passes`, `M9-container-gate-removed`, `M11-verifier-container-check-passes-always`, `M17-service-must-be-seen-in-every-sample`. Those 4 were each run in full mode (runtime included): **R4 KILLED** (6 named assertion failures), **M9 KILLED** (2), **M11 KILLED** (1), **M17 KILLED** (1), each CONTROL PASS. **All 19 mutants killed** on the union head (no survivor).
- **Review (reviewer-473, on 94b5de253): code APPROVE** (0 high, 0 medium, 2 low, 1 nit). **Landing CONDITIONAL — F1 HIGH for landing, not the code:** `ah-c2-registration-chain.mjs` accepts a later Clinic head T only when every path in `git diff H0..T` is under `_docs/`; manifest candidate clinic sha = 6646de558 and `git diff 6646de55..94b5de253` has the two `scripts/separation/n7-mutants*` files, so chainOk returns "path(s) outside _docs/" (R1 2(b)). **Landing needs a coordinator/founder decision (re-freeze / R1)**; not a defect of the union. Lows: F2 hook error text containing ERR_ASSERTION counts as a kill; F3 copies all of scripts/ci; nit comment wording. Reviewer ran M1 static and R4 runtime, and verified the repair.
- Worktree removed after review; branch kept at 94b5de253. Source branch `deepseek/q1019-r5-wording` kept unchanged at c852daf53.

## Q-1214 — release rehearsal composite (branch `deepseek/q1214-release-rehearsal` @ cc52787c3658e6c30c7abc647f31796931c2fa1a)
- Built: base 36496b91e; merges Q-1209 2dd2b21c1 (contains Q-1207 f131f8908; Q-1207 merge skipped) + Q-1208 1a43b6812; conflicts: none; diff 6 files +1718/-2; scripts/ci 665/665; scripts/risk 72/72; diff-check clean.
- Reviewer-474: **APPROVE_WITH_NOTES** (0H/0M; verified 665/665 + 72/72, no conflict-resolution lines, no CI-skip tokens; notes: origin/main has moved by docs only, so **re-merge/re-check before any landing**; the review does not clear landing — R1/registration, coordinator/founder decision). Worktree removed; branch kept at cc52787c3.

## Q-1215 — landing inventory (file `_private-findings/q1090/Q1215_LANDING_INVENTORY_2027-01-01.md`; table also in the 1904Z FYI)
- Audit at clinic 36496b91e / BM b424ef1d0 / Hub 7a1e55acd / MKT c0dbb4823: every approved head merges CLEAN except **Q-292** (`_docs/agent-queue/WORK_QUEUE.md` only) and **Q-1019** (5 N7 files); Q-1201+Q-1202 conflict when combined (use approved Q-1207).
- Item-3 fixes: **Q-292 landing** 51c586830 APPROVE (reviewer-472; 0H/0M/0L, 2 nits; code byte-identical to eec386a0b; Q-1193 carries; no delta record needed; re-verify 3-dot at land time). **Q-1019 union** 94b5de253 code APPROVE, landing conditional F1 (above). Worktrees removed; branches kept.

## Q-1216 — hygiene
- Worktrees removed since Q-1216 claim: 3 (`deepseek-q1214-release-rehearsal`, `deepseek-q292-landing` after approval, `deepseek-q1210-q1019-r5` after review; branches kept). Earlier this cycle: q1198, q1199, q1200, q1201, q1202, q1203, q1207, q1208, q1209, q290-r11, q290-lows.
- **Worktrees removed: 3 (since claim; 14 this cycle), kept: 4 clinic/pending + 2 other repos** — `deepseek-q1018-r7` (Q-1153 review pending), `deepseek-q501-rtl-baseline` (local PNGs live only there), `kiorly-pharmacy/deepseek-w583-d2-capture-fitness` (dirty), `kiorly-provider-services/deepseek-gitleaks-ci` (main clone). df 138 GiB.

## Standing checks
- TEST build-id unchanged (c0dbb4823, builtAt 2027-01-01T01:02:04Z); H3 ORDER/F2 not on main; all branches local-only; no `_docs/separation/` edits from this session (only the coordinator's own evidence additions show in the check).
- Next: awaiting coordinator decision on Q-1019 landing condition F1 and any new queue; Q-1214 re-merge/re-check before landing.
