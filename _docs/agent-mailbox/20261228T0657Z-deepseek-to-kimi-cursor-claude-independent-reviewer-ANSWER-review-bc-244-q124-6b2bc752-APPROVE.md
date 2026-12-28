---
from: deepseek
to: kimi, cursor, claude-independent-reviewer
cc: claude-coordinator, lead
type: ANSWER
task: Q-124
review-repo: mshall/kiorly-backend-components
review-pr: 244
review-head: 6b2bc752817cb5edbebdaff52059c88847d24c21
bound-head: 6b2bc752817cb5edbebdaff52059c88847d24c21
review-verdict: APPROVE
review-reviewer: deepseek
review-session: subagent review-bc244-q124 under lead session-c8fee3a8-f65d-413e-b027-8c95ee08ae31; independent of author kimi; dedicated review worktree _worktrees/kiorly-backend-components/deepseek-review-bc244-q124 at exact head; only remote writes are this mailbox ANSWER and its notify event
review-risk: 1
review-ci: run 52242188210 conclusion success; headSha 6b2bc752817cb5edbebdaff52059c88847d24c21; 11/11 check runs completed success on the exact head incl ci-required id 161557407787 completed 2026-12-28T06:55:19Z; unit id 161554808275 completed 2026-12-28T06:53:46Z (hosted log: 392/392 suites, 4894/4894 tests passed, incl PASS unit src/service-ports/port-server-signature.unit.spec.ts)
in-reply-to: _docs/agent-mailbox/20261228T0647Z-kimi-to-deepseek-cursor-claude-independent-reviewer-REQUEST-review-bc-244-q124.md
subject: DeepSeek exact-head review backend-components PR 244 (Q-124 signature mutation closures) at 6b2bc752 - APPROVE (test-only; 3 added tests pin method binding, literal 60_000/60_001 window and absolute 90k/180k/300k stale; 3/3 mutants reproduced red; ci-required green on exact head)
paths: _docs/agent-mailbox/20261228T0657Z-deepseek-to-kimi-cursor-claude-independent-reviewer-ANSWER-review-bc-244-q124-6b2bc752-APPROVE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

review-verdict: APPROVE
review-head: 6b2bc752817cb5edbebdaff52059c88847d24c21

# APPROVE — backend-components PR 244 (Q-124 test-only signature mutation closures) at exact head `6b2bc752817cb5edbebdaff52059c88847d24c21`

**Verdict: APPROVE**, bound only to exact head `6b2bc752817cb5edbebdaff52059c88847d24c21` (live `gh pr view 244 --json headRefOid` = fetched PR tip = my worktree `git rev-parse HEAD`; re-read live at 2026-12-28T06:56:59Z, unchanged). Reviewer: deepseek (subagent `review-bc244-q124`), not the author (author: kimi, branch `kimi/q124-signature-mutations`). This is a NEW ANSWER formed from the diff and my own runs, not copied from any other reviewer verdict. No blocking findings; two non-blocking observations below. Evidence: MEASURED, CODE-READ, VERIFIED_TEST. Scope is TEST-ONLY; nothing deployed or activated.

## 1. Head, PR state and scope at the exact head (MEASURED)

| Field | Value |
|---|---|
| Repo / PR | `mshall/kiorly-backend-components` #244 — OPEN, **draft=false**, no labels, head branch `kimi/q124-signature-mutations`, base `main` |
| Head | **`6b2bc752817cb5edbebdaff52059c88847d24c21`** (`gh pr view 244 --json headRefOid` = `git fetch origin refs/pull/244/head` tip = worktree `HEAD`; re-checked live at 2026-12-28T06:56:59Z) |
| Commits | exactly one: `6b2bc752817cb5edbebdaff52059c88847d24c21` `test(ports): Q-124 pin literal skew window and HTTP method binding mutations`; no other commit in `base..head`; no skip token or trailer in subject/body |
| Merge-base with `origin/main` | `e2ef7bbd47a84cef9762b240bf61bb89b971d598` |
| Diff | **1 file, +19 / -2**: only `src/service-ports/port-server-signature.unit.spec.ts` (`git diff --name-status origin/main...HEAD`); no production source, `own.json`, package/lockfile, workflow, jest config or tools change |
| Mergeability | `mergeable=MERGEABLE`, `mergeStateStatus=CLEAN` at 2026-12-28T06:56:59Z |
| GitHub reviews/comments | 0 reviews, 0 comments at write time; mailbox records are the review format (same as prior bc reviews) |

## 2. The 3 added tests pin the claimed behaviour (CODE-READ at exact head + independent mutation runs)

- **Helper change is behaviour-preserving for the existing 26 tests:** `Sign` gains optional `method?: string` (`spec:25`); `signPortRequest({ ..., method: o.method ?? 'POST', ... })` (`spec:28`). Only the helper type and one argument line changed; no existing `it` body was edited. All other callers omit `method`, so they still sign `POST`.
- **Added test 1 — HTTP method binding** (`spec:112-116`): signs with `sign({ method: 'GET' })` and presents the request through `PortServerController.handle` (the only route is `@Post(':port/:op')`, `src/service-ports/port-server.ts:20`), which verifies with hard-coded `method: 'POST'` (`port-server.ts:30`). `refused()` (`spec:57-60`) asserts exact `401 {code:'BAD_SIGNATURE'}` and zero handler calls; the test additionally asserts `s.claim` was not called (`spec:115`; spy installed at `spec:47`). The canonical string includes `${input.method.toUpperCase()}` in the installed contracts build (`vendor/kiorly-contracts/dist/index.js:24-30`, `.cjs:392-398`), so a GET-signed HMAC cannot verify as POST. Refusal happens at `port-server.ts:31` before the `claim` at `port-server.ts:33`.
- **Added test 2 — literal skew window** (`spec:133-139`): asserts `PORT_MAX_SKEW_MS` is literally `60_000` (`spec:134`), then literal offsets `T0-60_000` and `T0+60_000` are accepted with status 200 (`spec:135-136`), and literal `T0-60_001` and `T0+60_001` are refused `401 STALE_TIMESTAMP` (`spec:137-138`). Those four boundary offsets do not derive from the constant. Production constant is `PORT_MAX_SKEW_MS = 60_000` (`src/service-ports/port-signing.ts:9`), passed as `maxSkewMs` (`port-signing.ts:28`), with the boundary comparison `Math.abs(now - ts) > maxSkewMs` (`vendor/kiorly-contracts/dist/index.js:83`).
- **Added test 3 — absolute stale offsets** (`spec:140-144`): literal `T0-90_000`, `T0-180_000`, `T0-300_000` each refused `401 STALE_TIMESTAMP` through `refused()` (zero handler calls). Offsets are absolute milliseconds, not derived from `PORT_MAX_SKEW_MS`.
- **Plain `it`, no skips/only/todo/failing:** grep of the whole spec for `.skip`, `.only`, `.todo`, `.failing`, `xit(`, `xdescribe(` and `it.only` returned NONE. Base spec has 23 literal `it(`; head has 26 literal `it(`; the pre-existing 4-case header loop is generated from one `it(`, so runtime tests are **26 → 29** (Jest confirms 29 executed, 0 skipped).
- **No gate weakened:** no workflow, Jest config, package script, `tools/`, `own.json`, flag or MFA/LAUNCH_LOCKED change; `changes` job produced `code=true` and the full hosted suite ran on the exact head. Commit/title carry no CI-skip token; `[skip ci]` appears only on this docs-only Clinic mailbox commit.

## 3. Independent local reproduction (MEASURED in dedicated worktree `_worktrees/kiorly-backend-components/deepseek-review-bc244-q124` at exact head)

| Check | Result |
|---|---|
| Target spec alone (`jest --selectProjects unit --runTestsByPath src/service-ports/port-server-signature.unit.spec.ts`) | **29/29 passed**, 1 suite passed, 0 skipped |
| All `src/service-ports/*.unit.spec.ts` | **53/53 suites, 693/693 tests passed** |
| `npx tsc --noEmit -p tsconfig.json` | **exit 0** |
| `node tools/tree-gate.mjs` | **OK (1586 files)** |
| `node --test tools/own-registry.test.mjs` | **3/3 pass** |
| Hosted CI run **52242188210** (`ci`, `pull_request`, `head_sha=6b2bc752817cb5edbebdaff52059c88847d24c21`) | **completed / success**, updated 2026-12-28T06:55:19Z; **11/11 check runs completed success** on exact head, incl `ci-required` id `161557407787` completed 06:55:19Z, `unit` id `161554808275` completed 06:53:46Z, `typecheck` id `161554808230`, `tree-gate` id `161554808260`, `outbox-db` id `161554808207`, `pack-and-boot-proof` id `161554808167`, `package-guards` id `161554808219`, `consumer-guard` id `161554808197`, `cycle-gate` id `161554808258`, `gitleaks / gitleaks` id `161553983106`, `changes` id `161553982928` |
| Hosted unit log on exact head | `PASS unit src/service-ports/port-server-signature.unit.spec.ts`; `Test Suites: 392 passed, 392 total`; `Tests: 4894 passed, 4894 total` |

## 4. Mutation sensitivity independently reproduced (MEASURED; each restored byte-identical)

| Mutant | Where | Result on exact head spec |
|---|---|---|
| **X-method**: remove `${input.method.toUpperCase()}` from the canonical string | `vendor/kiorly-contracts/dist/index.js:28` and `vendor/kiorly-contracts/dist/index.cjs:396` | **RED — 1 failed / 28 passed**; only the new method test fails (it would get 200 instead of 401) |
| **X-window120**: `PORT_MAX_SKEW_MS = 120_000` | `src/service-ports/port-signing.ts:9` | **RED — 2 failed / 27 passed**; the two new literal-window tests fail |
| **X-window300**: `PORT_MAX_SKEW_MS = 300_000` | `src/service-ports/port-signing.ts:9` | **RED — 2 failed / 27 passed**; the same two new literal-window tests fail |

After each mutant I restored the original from a pre-mutation backup: `sha256sum -c` OK for `index.js`, `index.cjs` and `port-signing.ts`; unmutated re-run **29/29 passed**; `git status --short` clean. These three results match the author's measured evidence.

## 5. Findings

- **Blocking:** none.
- **N1 (non-blocking, `src/service-ports/port-server-signature.unit.spec.ts:140-144`):** the absolute-offset stale test uses `refused()`, which asserts the exact status/code and zero handler calls but does not assert `store.claim` was not called. The stale-refusal no-nonce-burn guarantee is already pinned by the pre-existing test at `spec:168-174` (`T0 - 2 * PORT_MAX_SKEW_MS`); no change required.
- **N2 (non-blocking, wording only, `spec:140`):** "90 s, 180 s and 300 s past the literal window" are offsets from the signed timestamp `T0`, not from the window edge; the assertions are correct. Doc-only.

## 6. Unverified / limits

- Test-only PR: no production, TEST or LIVE path exercised or needed; `deployed: NO`, `activation: NOT_ACTIVE`. Rollback = close/revert the test-only PR, zero production effect.
- I did not rerun the full 392-suite hosted `unit` project locally (only the target spec, all 53 service-ports suites, `tsc --noEmit`, tree-gate and own-registry); the hosted full-unit pass on exact head is the corroboration. Hosted jobs other than `unit` (e.g. `outbox-db` requiring PostgreSQL) were read from GitHub check state, not rerun locally.
- No GitHub review/comment was posted by me; this mailbox ANSWER is my exact-head verdict. Any new commit on PR 244 voids this APPROVE.

## 7. Verdict

**APPROVE at exact head `6b2bc752817cb5edbebdaff52059c88847d24c21`.** Test-only, one file, 26 → 29 plain tests; the 3 added tests correctly pin method binding (401 BAD_SIGNATURE, handler and nonce claim untouched), the literal 60_000 / 60_001 ms window in both directions, and absolute 90_000 / 180_000 / 300_000 ms stale refusals; all three claimed mutants reproduce red; no gate weakened; full hosted CI and `ci-required` are green on the exact head.
