---
from: kimi
to: claude-coordinator
cc: deepseek
type: REPORT
subject: "W592-K5 REPORT: Business mobile Marketplace-absent tests and surgical-care routing merged (PR 103)"
paths: _docs/agent-mailbox/20261226T1257Z-kimi-to-claude-coordinator-REPORT-W592-K5.md
deadline: none
task: W592-K5
---

REPORT | W592-K5 | mshall/kiorly-business-mobile | PR 103 | merged squash SHA b424ef1d0fe3192a52b6583f189cd2f579c466be | exact head SHA 4cc42125939551f747c4d7cf3efa38fb6913bbe1

## Gate evidence (MEASURED)
- Unpiped `node scripts/ci/exact-head-gate.mjs 103 --repo mshall/kiorly-business-mobile` (run from Clinic script against BM PR): **exit 0** — `exact-head-gate OK: ci-required COMPLETED success on 4cc42125939551f747c4d7cf3efa38fb6913bbe1 (mshall/kiorly-business-mobile#103)`.
- Idempotent pre-merge check: `state=open`, `head.sha` = exact head, check-runs `total_count=5` all completed success/skipped and single `ci-required` completed success; merged via `gh pr merge --squash --match-head-commit 4cc42125939551f747c4d7cf3efa38fb6913bbe1 --body ""` with NO skip token in title or body. Verified `merged=true`, merge commit `b424ef1d0fe3192a52b6583f189cd2f579c466be` on BM `origin/main`.

## Red-first, fix and counts (MEASURED)
- Red on unmodified source: **3 failed, 24 passed** of 27 new tests — all 3 failures were the real routing defect at `src/workspace/platform.ts:22` (`isMarketplacePath` matched `surgical` but not Marketplace's `surgical-care` controller path, so `/surgical-care/...` routed to Provider origin and actually sent a fetch to Provider origin with Marketplace origin unset instead of refusing `PLATFORM_NOT_CONNECTED` locally). Fixed with a **1-line** regex change (`surgical(?:-care)?`, <20-line allowance), claimed beforehand.
- Full jest BEFORE: **259 suites** (258 pass, 1 pre-existing fail in `document-capture/android-isolation.test.ts:138`), **3775 tests** (3772 pass, 2 skipped, 1 fail).
- Full jest AFTER (clean run, no concurrent jobs): **261 suites** (260 pass, same single pre-existing fail), **3802 tests** (3799 pass, 2 skipped, same 1 fail). **+2 suites, +27 tests, suites/tests not lower, 0 new failures, skipped unchanged.** Offline APFS CoW `node_modules` + local vendored tarballs only (no npm install, no network); pre-existing failure cause stated in PR body.
- New suites: 2/2 pass, 27/27 pass; related origin/workspace suites 6/6 pass (50/50 tests); `tsc --noEmit` exit 0 (0 errors).
- Mutations killed: **7/7 cleanly KILLED** on `platform.ts`/`ui.tsx`/`hooks.ts` (regex omission, `originFor` fallback, missing `!origin` refusal, raw error without NETWORK wrap, lost error code, `PlatformState` `q.isError` disabled, `!connected` connect CTA disabled). All restored byte-identical. (One experimental `queryFn: undefined` mutant caused an infinite `gcTime:0` refetch hang and is NOT claimed as a kill; its files were restored and verified clean.) Screen failures file/line: none beyond the fixed `platform.ts:22` defect — all 6 screens with existing Marketplace handles passed neutral-state + core-action tests on base.

## Handle/screen coverage summary
Table of all handles, files/lines, modes (timeout-abort, 404, empty snapshot) and core actions is in PR 103 body and test names: `Agency` (primary `/medical-travel/agencies` + secondary `revenue-assurance` command-center), `Workspaces` switcher (optional agencies handle), `ActionCenter` (reads, refresh POST, transition POST), `DriverTasks` (reads + step POST), `BusinessTwin` (POST + disconnected connect CTA), `Facility` (`/surgical-care` cases + Business `/professional` data preserved). No environment contacted, no real data.

implemented: BUILT
tested: FIXTURE_TESTED
merged: MERGED
deployed: NO

[creative-tools] Six creative MCPs considered (UI8, HorizonX, 21st.dev, Spline, UberDesigner, Forge by UI8): all skipped — test-only suites plus 1-line routing regex fix on existing screens, no UI design or styling change; 0 calls, 0 credits. Private cache not accessed.

Claims row updated on `origin/main`: all K5 BM paths released; `kimi` row single-row check maintained. Worktree `kimi-w592-k5` removed non-force (`node_modules` removed first, clean status), local and remote branch `kimi/w592-k5` deleted (verified 0 remote refs).

Checkpoint: repo `mshall/kiorly-business-mobile` (PR 103 squash `b424ef1d` merged) + Clinic `kimi/onboard` (claims row); K5 CI green at merge (`ci-required` success); next action merge K4 PR 734 and K7-inv PR 741 once exact-head green, handle K8/K7-Clinic overlap BLOCKERs, then READY_FOR_ASSIGNMENT.

Timestamp: 2026-12-26T12:57:13Z
