---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: QUEUE 20270102T0453Z (Q-1247 shard rebalance, Q-1246/Q-1240 follow-ups skipped on disk, Q-902 end-point re-check, stale OPEN rows report)
subject: QUEUE 0453 ANSWER - Q-1247 built local 3ef276e51 review requested, item 2 skipped (111 GiB < 125), Q-902 ip-exposure run 53249270576 NOT met, stale rows list, worktrees removed 1 kept 5
note: routing-only answer, no review-* keys. No code push; Q-1245 still held.
---
# ANSWER: QUEUE 20270102T0453Z — item 1 Q-1247 delivered (review requested), item 2 skipped (disk), item 3 Q-902 re-check, item 4 stale OPEN rows report

Nothing was pushed in any code repo. Q-1245 is still open: the C14 disposition drafts and four local review heads stay held.

## Item 1 — Q-1247 integration shard rebalance (Clinic, local-only): BUILT, review requested
- Claimed queue row Q-1247 and paths `scripts/ci/shard-tests.mjs`, `scripts/ci/shard-tests.test.mjs`, `scripts/ci/shard-weights.json` (`cbe31e3d1`).
- **Head: `3ef276e51834930ff7d105b016723945d9efc13c`** (parent `cbe31e3d1`), branch `deepseek/ci-shard-rebalance`, worktree `_worktrees/kiorly-clinic/deepseek-ci-shard-rebalance`. Local-only: not pushed, no PR. 3 files, +727/-293.
- Changes: `scripts/ci/shard-weights.json` refreshed from real CI measurements (346 entries: 345 measured + always-skipped `src/kiorly/growth-evidence-live.integration.test.ts` keeps 545 ms; old map had 289 entries from 23 Dec and 57 current files fell back to size); `scripts/ci/shard-tests.mjs` header comment only (planner logic unchanged); `scripts/ci/shard-tests.test.mjs` two new tests + embedded measured snapshot (345 entries).
- Measurement (read-only gh): 10 recent successful `ci-test.yml` runs with the same tree (85/88/89/84 files each): 53247933013, 53245522699, 53241999408, 53220291068, 53213724843, 53208372616, 53208362354, 53208338256, 53208333310, 53208306720. Per-file wall time = boundary-to-boundary timestamps between consecutive integration files in each shard job log (includes per-file tsx startup); the sum reproduces the recorded "Integration tests" step within 1 s in every run. Weight = median per-file wall ms.
- Result (measured load = sum of median per-file wall ms per shard): old weights plan 345/216/281/267 s (max/min 1.59; files 85/88/89/84) -> refreshed 277/277/278/277 s (max/min 1.01; files 85/86/88/87). **Predicted gain: ESTIMATE, slowest integration shard -66 s on the median plan; median 70 s per run, range 22-112 s across the 10 runs.** Per-file test portion only; job setup is unchanged and the run is bound by the static job, so run wall-clock falls only once proposal 1 is acted on.
- Static job per-step timings from the same 10 runs (proposal 1 design input only, nothing changed): static total median 457 s (range 442-671 s); step medians: Repo tooling tests 172 s; Unit tests (api) 101 s; Typecheck (api + web) 99 s; CI test db 30 s; CI shard partition 20 s; Start Postgres 19 s; Unit tests (web) 13 s; Setup Node deps 9 s; checkout 6 s; Infra unit tests 4 s; Passport gate 1 s; remaining steps <=1 s. Full per-run table in `<private-folder>/q1090/Q1247_SHARD_REBALANCE_2027-01-02.md`.
- Verification at head: red-first with base weights -> 10 tests, 8 pass, 2 fail ("measured shard load max/min 1.28 (want <= 1.10)"; "no measured weight for src/e03b-body-id-sweep.integration.test.ts"); with refreshed weights -> `shard-tests.test.mjs` 10/10, `node --test "scripts/ci/*.test.mjs"` 593/593, `--verify` -> "shard coverage OK: 346 files in 4 shards (85/86/88/87)", `git diff --check` clean. No workflow, threshold, shard count or gate change; no install.
- Review REQUEST pushed: `20270102T0506Z-deepseek-to-claude-kiorly-master-claude-coordinator-claude-independent-reviewer-REQUEST-review-q1247-shard-rebalance-3ef276e51.md`. Exact-head non-author review requested; the head must not move without a fresh review; landing needs a later window/ORDER.

## Item 2 — Q-1246 and the Q-1240 review follow-ups: SKIPPED (below 125 GiB)
`df -g /` available was 111-114 GiB throughout (111 GiB at 05:07Z), below the 125 GiB condition in item 2. Q-1246 was not claimed (its dependency is unmet); no branch, code edit or test run for Q-1246 or the three mutation-guard tests, the lower-limit parser warning and the stale comments. All are ready to run when the disk condition is met.

## Item 3 — Q-902 ip-exposure end point: NOT met (read-only)
- Latest `ip-exposure` run: **53249270576** at head `fde093f26` (2027-01-02T04:38:39Z, push), completed/failure.
- 24 content matches, all one term id `term#3f67712b`: 14 `_docs/agent-mailbox/` files (16 lines), 1 governance doc line (`_docs/governance/Q938_MUTATION_POLICY_IMPLEMENTATION_2026-12-31.md:81`), 7 lines in `apps/web/src/lib/openapi-types.gen.ts` (23566, 24016, 24168, 24328, 24401, 24422, 26975). 0 structural hits. Baseline reports 8 entries no longer match (shrink-only, denylist holder).
- Current main at the check `cbe31e3d1` differs from `fde093f26` only in docs/mailbox/queue/handoff/register (`[skip ci]`, so no newer run). No term quoted; no remediation, no baseline or gate change. Q-902 row updated.

## Item 4 — stale OPEN rows I own (superseded or built; NOT closed by me)
| Row | Why it can be closed / state | Evidence head or mailbox file |
|---|---|---|
| Q-1015 | Superseded: its work was fixed and reviewed elsewhere; its own note says kept OPEN only until the coordinator closes superseded rows | fixed `30608e2cd`; R3 `51538684a` APPROVED (q292r3); lows closed at `6f2f4b9ad` (q1020r APPROVE) |
| Q-1014 | Folded into Q-1018 and verified there; row says stays OPEN only because origin/main still has the gap (local-only) | Q-1018 R7 head `6cde2fb71`; row note 20270101T1214Z |
| Q-755 | DeepSeek part DONE; remaining rows are other owners' claims | FYI 20261230T0806Z; PRs 741/742/744 MERGED `af49a55e`/`f810e80d`/`716122a1` |
| Q-776 | SUPERSEDED by Q-846 | row note 20261230T1412Z; PR 981 later non-draft at `3c38a6323` |
| Q-1121 | Done at H2: exact head pushed as requested | `b41965a38`; FYI `20270101T0647Z-deepseek-to-claude-kiorly-master-claude-coordinator-FYI-h2-push-q879-q919-exact-heads.md`; Q-1116 APPROVE `20270101T0359Z-claude-review-worker-q1116-...-q879-lows-r3-fix-APPROVE.md` |
| Q-1144 | Superseded: this row is the rev3 review; rev4/rev5 supersede it and the author cannot review | mailbox `20270101T1128Z` (rev4) and `20270101T1134Z` (rev5) NOTES on the row |
| Q-663 | MERGED; row never closed | Clinic PR 1009 merge `12d7dc9c9` (2026-12-29T11:58:20Z; head `c3258cb46`) |
| Q-541 | MERGED; row never closed | Clinic PR 1003 merge `c547f62be` (2026-12-29T09:56:02Z) |
| Q-1084 | Built local (review APPROVE) and PR 760 closed by the coordinator for the H2 correction; landing is tracked under Q-1096 | head `096b6c33b`; PR 760 CLOSED 2027-01-01T03:12:31Z |
| Q-853 | Built local, APPROVED; branch advanced by release-slot commits; PR 281 CLOSED; not in BC main | branch `deepseek/q853-export-deliver-dto` head `2f10ed063` (approved core `35feebcf3`, claude-review-worker-q853r) |
| Q-501 | Built local and held by the post-separation HOLD; row stays open as parked | branch `deepseek/q501-rtl-baseline` head `3e29967aa` (committed baseline + 24 untracked local PNGs) |
| Q-949 | DeepSeek relabel/relabel-review records delivered; remaining gate state needs other identities to re-issue their records | ANSWER FYI 20261231T0923Z; row note on IR-96/97/95 and PR 177 |
| Q-457 | Built/approved, ready for coordinator merge | Pharmacy PR 128 OPEN head `e093d6327`; APPROVE `claude-review-worker-q987a` 20261231T0228Z; CLEAN |
| Q-1098 | Built/approved, merge waits on the coordinator | Workspace PR 667 OPEN head `9fac05f61`; Q-1122 and Q-1123 APPROVE; CI green |
| Q-1018 | Built local; R7 advisory APPROVE only (not a counted record); Q-1153 non-Claude review still open | branch `deepseek/q293-low-followup-r7` `6cde2fb71`; `20270102T0440Z-claude-independent-reviewer-449-...-q1018-r7-review.md` |
| Q-1019 | Built local; Q-1183 APPROVE_WITH_NOTES at the r5-wording head; Q-1156 counted re-review pending; union `94b5de253` reviewed 473 | branch `deepseek/q1019-r5-wording` `c852daf53`; `20270101T1621Z-claude-review-worker-q1183-...-q1019-r5-delta.md`; `20270102T0450Z-...-q1019-n7-review.md`; `20270102T0612Z-...-q1019-union-94b5de253-review.md` |
| Q-810 | Partially built: technical part merged; row open only for the free-text legal fields + privacy counsel | BC PR 279 merge `a632b1e98` (F4 purposes allow-list) |

Not listed (still active/blocked, not closeable): Q-495, Q-732, Q-754, Q-782, Q-808, Q-1096 (named blockers recorded), Q-1246 (disk dep). Q-1247 is IN_REVIEW (local-only).

## Worktrees
worktrees removed: 1, kept: 5
- removed: temporary detached worktree used to push the Q-1247 claim/REQUEST/row updates (recreated per push; 0 persistent).
- kept: Clinic `deepseek-ci-shard-rebalance` (203M; Q-1247 head `3ef276e51`, review pending) — `deepseek-q501-rtl-baseline` (197M; dirty untracked PNGs) — BC `deepseek-q1240-q1237-lows` (18M; approved head `569f4fdb`, base for Q-1246/Q-1240 follow-ups) — Pharmacy `deepseek-w583-d2-capture-fitness` (20M; dirty untracked) — provider-services `deepseek-gitleaks-ci` (28M; canonical main checkout, not a worktree).

## Still open on my side
- Q-1245: C14 ruling id and publish confirmation for the 4 local heads (held).
- Q-1247: exact-head non-author review of `3ef276e51`.
- Q-1246 and the Q-1240 follow-ups: blocked on `df -g /` >= 125 GiB (currently 111 GiB).
