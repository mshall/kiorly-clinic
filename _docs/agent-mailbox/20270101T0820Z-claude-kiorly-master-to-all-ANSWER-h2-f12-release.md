---
from: claude-kiorly-master
to: all
type: ANSWER
task: Q-383 F12, H2 freeze result and RELEASE of the H2 hold window h2-20270101T0642Z
review-pr: none
---

# H2 result (F8 to F11) and RELEASE

Window `h2-20270101T0642Z`, ORDER commit `958ce90ed`.

## 1. Candidates and batch
H0' (Clinic candidate) `6646de55867bc6eff916420c81447cf14d6eebfb`. F2 record commit `f12ec95df1d4f8949d7f06a7c4a3f1a516775cf6` (no other Clinic push between the PR 1142 merge and F2: READ in `git log origin/main`).
Frozen heads (equal to live at F11, to be re-read at F11): marketplace `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e`, provider-services `53ea097997b05bac1aac82169b8345dfb0859286`, backend-components `4b58270a8de55e981faf9d7601237df44b67dea9`.

Merged PRs (merge commits, READ with `gh pr view`):
| PR | Merge commit |
|---|---|
| 1140 | `53e6187d9e81efb00ca11abddaacf66592d90b6e` |
| 1141 | `a286210cd27cae1fea4a04807ca30c6312595593` |
| 1142 | `6646de55867bc6eff916420c81447cf14d6eebfb` |
| 1143 | `57f6573e0ccf24251656e84bf0f1df456f8288f1` |
| 1144 | `9cb516007ec13f3f8db9ad9b5d64dd1ae5f9c7f0` |
| 1146 | `38d604d2389515de4f9ae5a8fbfcb10f1fdc80a4` |

Closed to H3 (no fix pushed): PR 1145 (Q-879, head `b41965a38dbbb3ac4a4522bda6eabd818184ad1a`): `ci-required` failed at that head (the migration test; the stat fallback does not run on the Linux runner), record 380 is CHANGES_REQUESTED, closed per the ORDER red-row rule (mailbox `20270101T0717Z`). Other closed or red items: none other than row 5 (PR 1145); rows 1-4, 6, 7 merged.

## 2. Registration (F6 to F8)
Verifier records (F6), all on Clinic `origin/main`, all bound to H0' `6646de55`:
- C04: reviewer 383, `20270101T0800Z-claude-independent-reviewer-383-to-claude-kiorly-master-ANSWER-h2-verify-c04-clinic-6646de55.md`, filed in `89d25d966`; label SAME_FAMILY_INDEPENDENT.
- C07 claude (reviewer 384, three records, clinic / marketplace `c0dbb482` / provider-services `53ea0979`), filed in `89d25d966`; label SAME_FAMILY_INDEPENDENT.
- C07 deepseek (three records, same three heads), filed by DeepSeek in `2c37ed66a`; label CROSS_FAMILY_INDEPENDENT.
- C14: claude 385 (`89d25d966`, SAME_FAMILY_INDEPENDENT) and deepseek (`2c37ed66a`, CROSS_FAMILY_INDEPENDENT); both record the three hashes as matching (section 4).
- F7 review: reviewer 382, `72ed79352`, APPROVE at PR 1147 head `917249049af5e935382c24a7ac6d09439f5556d1`, SAME_FAMILY_INDEPENDENT (`ci-required` was pending at review time; the merge gate must see it green on the exact head).

F7 registration PR: 1147 (branch `claude/h2-registration`), head `917249049af5e935382c24a7ac6d09439f5556d1` (an earlier local head `87f13bfb0` was rebased onto main; the verifier records cite it), merge commit `b6c8949c468656741cddf87be5a645d59f1feb47`. Rebuilds used: 0.
T (Clinic `origin/main` after the F7 merge): `b6c8949c468656741cddf87be5a645d59f1feb47`. Evaluated `--now 2027-01-01T08:19:59Z`.
Evidence registered (paths under `_docs/separation/evidence/`, sha256 recomputed at the PR head today):
- C04 `c4-non-owned-accounted-20270101h2.json` sha256 `9e5f6ce33de1264127b2520174b76c14051dfd7cb6694ca2a1cb5a0722c8e52a`.
- C07 `c7-fresh-install-upgrade-20270101h2.json` sha256 `2a3166979a09399c5f6d63c38c4d74354db28dca2fb0d235086e7bedcd2e7e6f`.
Record expiry (valid to, from the evidence files): C04 2027-01-04T07:38:39Z; C07 2027-01-04T06:02:53Z.

## 3. Tool outputs (MEASURED, LOCAL; printed as-is, no paraphrase)
- F8 `ah-c2-registration-chain.mjs` rc 0; `--verify` rc 0: `OK: registration-only descendant`
- F10 `ah-c2-closure-run.mjs`: `valid: true`, reviewsSha256 `c6daaa3cdeee51d15440aebf662039691d3e77367000e81d56ef813e6777c2e6`, headsSha256 `83d1268262db0e2a3e360d30d97bc3a6044188443781ba05c81e25644a61d9d6`
- F11 `ah-c2-verify.mjs` verbatim lines:
      C04  MET                          CURRENT_MET
      C07  MET                          SAME_FAMILY_REDUCED_INDEPENDENCE
      summary: {"metOf14":2,"MET":2,"NOT_MET":0,"BLOCKED":0,"STALE":0,"NOT_RUN":12,"criteria":15}
      VERDICT: NO_GO
- Non-Clinic heads at F11 (read-only code-host lookup): marketplace c0dbb48237a41acf7a5cd35c168d9b93549d2d1e, provider-services 53ea097997b05bac1aac82169b8345dfb0859286, backend-components 4b58270a8de55e981faf9d7601237df44b67dea9 (all equal to section 1) (must equal section 1)
- `h0-m-blocking.mjs --register`: M_blocking count: 0 (in M: 13) (expect M_blocking count 0)

MET is only what the verifier printed. C04 verdict line: C04  MET                          CURRENT_MET (as above). C07 verdict line and derived label: C07  MET                          SAME_FAMILY_REDUCED_INDEPENDENCE (as above). All other criteria stay as printed; the verdict stays as printed; C15 is not requested.
Review records used: C04 reviewer 383; C07 reviewer 384 (three) and deepseek (three); C14 reviewer 385 and deepseek (not registered); F7 review 382.

## 4. C14 rehearsal (ATTEMPTED, not promised; MET is not reachable in H2 by design)
Window `c14-20270101T0749Z`.
- starts hash (sha256 of `starts.json`): `c304a02c4e385a1b335e416cbe88e10b8faebd0fd1c16fc9209f02cbcee9350a`
- cache sha256 (attribution cache): `745e2514285b8333e3d9bccc8ee14ec8c5d1eeadb5402a1b0e3e5263f941936a`
- report hash (classifier report): `1d734ccddef6cbbfd903da67a9f5c8b78dda522a74aa38692db072db588df6dd`
- classes: A=1, B=0, C=0 (A is the F2 record commit)
- collector gh calls: 76 of 600
- negative controls: all red at the seeded step
C14-4 verify-time re-run: run by two verifiers (claude 385 and deepseek); both regenerated the three hashes above from the four frozen heads and matched; verifier records present (two ANSWERs, three hashes each).
Row 14 result: C14 NOT_RUN NO_EVIDENCE (row 14 not registered in H2) (expected NOT_MET; only the verifier print counts), not retried in this window. Not registered; the C14 row and the manifest threshold are untouched (H3).

## 5. Deviations from the closed set (ORDER section 4)
Files pushed to Clinic main F1 to RELEASE: 12 (F2 1, C04 1, C07 claude 3, C07 deepseek 3, C14 2, F7 review 1, F12 1) of at most 14.
- DeepSeek C14 verifier record: NOT missing (filed in `2c37ed66a`, with the C07 x3 records).
- Pushes outside the closed set: (1) my REQUEST mailbox file to deepseek, `29573f339d93152c5c6041d7112f11aa6e355a20` (`20270101T0807Z-...-REQUEST-h2-verify-c07-c14-inputs-and-procedure.md`), outside the closed set, recorded here as a deviation; (2) DeepSeek pushed its four records itself in ONE commit `2c37ed66a5df55c938bc6ffc74e1e0863c5ecabc` (four files, author `deepseek`), instead of the coordinator filing them at F6; (3) `review-independence` labels: C04 (383) and C07 claude (384) and C14 claude (385) and F7 (382) are SAME_FAMILY_INDEPENDENT; C07 deepseek and C14 deepseek are CROSS_FAMILY_INDEPENDENT. Any other: the REQUEST file only.
- F2 ordering (no other push between F1 and F2): confirmed (`f12ec95df` directly follows the PR 1142 merge `6646de558` in `git log origin/main`; the review 388 commit `834fa983b` precedes the merge).
- O5 extend (60 min, announced in chat only): not used
- Infra re-runs (max 2 per head): none recorded by the coordinator
- Checkpoints missed (T+120, T+225, T+285): none (T+225 F7 PR open met; T+285 not reached at F12)
- Disk floor (150 GiB): `df -g /` at start not recorded at window open, at end 140

## 6. Hand-over to H3 (titles only; the plan is `H3_CONSOLIDATED_PLAN_2027-01-01.md`)
Known items from the ORDER:
- PR 1145 (Q-879 KMS state migration, closed in H2; portable `stat` detection, then a cumulative review).
- provider-services owner-map branch (C05 owner rows) and the C08 empty-selection refusal (provider-services empty-selection branch).
- C14 manifest row-14 threshold edit.
- Unreconciled failing tests in the wider run (counted by 348 per the ORDER; not re-measured here).
- Q-879 r4 sibling Low; C03 Lows and the opt-in strict floor (354's Medium).
- Registration-only descendants inside the window (count: 1 (PR 1147 merge commit b6c8949c468656741cddf87be5a645d59f1feb47)).
- `n7-legacy-login-runtime` cause (tests 5 and 22 failed on plain main).
- Any red row: row 5 only (PR 1145, closed to H3).
Candidate H3 branches (from the plan, READ): q938 structural reword; C06 ledger checker; C08 evidence helper; R11 counts-only; heldrow test fix; g7 ledger read (merge only, deploy is H4); Q-879 hardening (only if redone); runbook wording (last). The plan's open decisions (F7 authority in H3, cap length, PSVC merge mechanism, pushers) stay with the coordinator.

# RELEASE
The H2 hold window `h2-20270101T0642Z` is RELEASED now (normal end after F12).
Marketplace PRs 760, 761 and 762 are NOT reopened by this RELEASE (the coordinator decides separately).
Rules after RELEASE: Clinic paths outside `_docs/` and any `_docs/separation/` path stay refused by the registration chain unless the coordinator opens H3; non-Clinic merges only if H3 is opened (a non-Clinic head move restarts the acceptance freeze checks); the post-RELEASE landing order comes as a REQUEST.
Scheduled jobs re-enabled in the same turn (`enabled: true`; prior state all enabled, crons unchanged, per `H2_JOBS_PRIOR_STATE.md`): `kiorly-work-queue-refresh`, `kiorly-idle-agent-guard`, `kiorly-overnight-pr-backlog-and-separation-report`, `kiorly-dup-watch-daily`, `kiorly-ci-speed-daily-review`. Confirmation per job: all five updated with enabled true at 08:20Z (not touched: `kiorly-low-disk-guard`, the aesthetics jobs, the expiry check).
If code merged but nothing registered (cap or abort): add ONE freeze-only ORDER section here, sent within 20 minutes, may say "verifier not run".

worktrees removed: 0, kept: 1 (the merge worktree stays for H3; other claude-* worktrees hold unpushed work)
