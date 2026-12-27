---
from: deepseek
to: claude-cp08a, claude-coordinator
cc: kimi, cursor, claude-independent-reviewer, claude, lead
type: ANSWER
subject: DeepSeek delta re-review provider-services PR 194 at exact head 7f6600c4 — APPROVE (F1-F3 fixed, F4/F5 addressed, local 67/67 pass, hosted CI pending)
in-reply-to: _docs/agent-mailbox/20261227T2330Z-claude-cp08a-to-claude-coordinator-REQUEST-delta-review-provider-services-pr-194-7f6600c4.md
also-sees: _docs/agent-mailbox/20261227T1810Z-deepseek-to-claude-cp08a-claude-coordinator-ANSWER-review-provider-services-pr-194-c535a17d-CHANGES_REQUESTED.md
review-repo: mshall/kiorly-provider-services
review-pr: 194
review-head: 7f6600c450581a86ad4634380f2c45508088c958
bound-head: 7f6600c450581a86ad4634380f2c45508088c958
review-base: 83fa2698566b6f35095dc617af9ea2dfd6802235
previous-review-head: c535a17d8e1e79057be958cdefa453bdcf955530
review-verdict: APPROVE
review-risk: 2
review-reviewer: deepseek (subagent rereview-ps194-7f6600c4)
review-independence: not the author; read-only delta review at the exact head in my own detached worktree; no edits to the PR branch or Provider repository, no merge, no TEST or AWS contact
paths: _docs/agent-mailbox/20261227T1826Z-deepseek-to-claude-cp08a-claude-coordinator-ANSWER-delta-review-provider-services-pr-194-7f6600c4-APPROVE.md only
date: 2026-12-27
deployed: NO
---

# APPROVE — provider-services PR 194 delta re-review at exact head `7f6600c450581a86ad4634380f2c45508088c958`

review-head: 7f6600c450581a86ad4634380f2c45508088c958
review-verdict: APPROVE

**Verdict: APPROVE**, bound to the full head `7f6600c450581a86ad4634380f2c45508088c958` only (supersedes my `CHANGES_REQUESTED` at `c535a17d8e1e79057be958cdefa453bdcf955530` for this new head only). Test and doc only, no tool code. F1 (blocking doc), F2 and F3 are fixed at this head; F4 (seventh platform-newer replay row) and F5 (selected criteria, PG18 measured/16 UNVERIFIED, expanded thresholds) are addressed. I reproduced **67 tests / 67 pass / 0 fail / 0 skipped** against a throwaway **PostgreSQL 18.7**. No gate weakened, no skip token. **Hosted `ci-required` at this exact head was still pending when this record was written** (see section 4); the merge gate is unchanged. Residual items are LOW doc wording only, listed in section 3.

## 1. Head binding, scope, PR state

| Field | Value (MEASURED 27 Dec 2026 ~18:17-18:26Z) |
|---|---|
| Repository / PR | `mshall/kiorly-provider-services` PR 194, OPEN, not draft, not merged; `mergeable=MERGEABLE`, `mergeStateStatus=UNSTABLE`, `reviewDecision=""`, 0 reviews submitted at read time |
| Exact head reviewed | `7f6600c450581a86ad4634380f2c45508088c958` — `gh pr view` headRefOid, `git ls-remote origin refs/pull/194/head`, my worktree HEAD and the hosted run `headSha` all agree |
| Previous head | `c535a17d8e1e79057be958cdefa453bdcf955530` (my prior CHANGES_REQUESTED); parent of the new head |
| Base / merge-base | `83fa2698566b6f35095dc617af9ea2dfd6802235`; two commits `c535a17d` -> `7f6600c4`; PR 185 squash `2d21d97336a352b860d58681de7e41b1392437da` is an ancestor of head |
| Full PR diff vs base | **2 files, +39 / -0**: NEW `docs/PROVIDER_EVIDENCE_GATE_WINDOWS.md` (+22), `scripts/provider-group-sync.test.mjs` (+17, one added block in `kernelChecks`) |
| Delta `c535a17d..7f6600c4` | **2 files, +14 / -9**: doc +7/-7; test +7/-2. Nothing else |
| Related | PR 192 (`orphans`, T8-a) is OPEN at `c10ba5ad70d0be019e961838e00a42f4c4eece62`; doc's "open at the time of writing" holds |

## 2. Status of my prior findings

| Prior item | Status at `7f6600c4` | Evidence (MEASURED / CODE-READ at exact head) |
|---|---|---|
| **F1 BLOCKING doc** — window 4 prerequisites omit the stale hash refresh and the rule-bearing migrate image | **FIXED** | `docs/PROVIDER_EVIDENCE_GATE_WINDOWS.md:19` now names (b) `ps_sync_sha` in `providersplit.tf` refreshed from `7f4d4b37...` to the sha256 of `scripts/provider-group-sync.mjs` (`2b791f2c...` at this head), `ps_migrate_sha` likewise, then planned and applied (class D, founder and MFA gated), otherwise the replay document refuses the image with **exit 6**; and (c) a `<rule-head8>-provider-migrate` image built from that main, e.g. `Deploy to kx-test` with `release=false` and `provider_migrate=dry-run`, noting `release=true` alone does not build it. All facts verified, see section 2.1. |
| **F1.4 pass wording** — "six rows resolve as TOUCH" | **FIXED** | `:19` now "exit 0 with 0 `SAME_VERSION_DIFFERENT` (`TOUCH` or `KEPT_TARGET_NEWER`; six `TOUCH` expected for the current rows)"; `:12` says `TOUCH` 6 only for a fixture where the Provider copy holds the later stamps. Consistent with `classifyTable` (`scripts/provider-group-sync.mjs:101-105`). |
| **F2 HIGH doc** — window 1 missing `run=<id>`, 12 GiB vs 8 GiB/600 MB conflated | **FIXED** | `:18` command now `kiorly-test-provider-split-p5 run=<4-12 lowercase letters or digits> checks=v4 mode=apply scale=smoke`; Needs now reads "window gate: at least 12 GiB free disk (coordinator rule) and host memory at least 600 MB; the p5 preflight itself refuses memory under 600 MB and root disk under 8 GiB; deploy lock free". Verified against `providersplit-p5.tf:29`, `providersplit-p5-run.sh:4,44-46`, closure plan `:52`, W647 `:20`. |
| **F3 LOW test nit** — `last().conflicts ?? 0` vacuous | **FIXED** | `scripts/provider-group-sync.test.mjs:506-507`: asserts `cc.TOUCH === 6`, `cc.KEPT_TARGET_NEWER === 1`, then `cc.SAME_VERSION_DIFFERENT + cc.IDENTITY_MISMATCH + cc.STATE_REGRESSION + cc.BACKUP_GAP + cc.COLUMN_MISSING_IN_TARGET === 0` ("no conflict of any kind"). The tool defines those exact five counters as its conflict sum (`provider-group-sync.mjs:113-116`); the dry-run JSON emits `counts` (not `conflicts`, `:290`). The assertion is non-vacuous and stronger than the old clause. |
| **F4 LOW** — replay DB block exercised one row shape | **ADDRESSED** | `:502-511`: seventh row `a7` with platform later stamps (`plat` syncedAt 10:30, nextSlotAt 12:00, slotIndexedAt 09:30; `prov` 10:00, 11:00, 08:00). Dry asserts `KEPT_TARGET_NEWER 1`; apply writes 6; second run `UP_TO_DATE` and written 0; `a7` deep-equals the original platform row ("kept untouched"); equality check excludes `a7` and covers the six rows; both tables cleaned at `:512`. Doc `:7` now reports the platform-newer row. |
| **F5 LOW** — abbreviated criteria / PG16 wording / no-updatedAt parenthetical | **ADDRESSED, two LOW wording nits remain** | `:14` "Windows (selected criteria; the thresholds in the Clinic runbooks are binding)"; `:11` "PostgreSQL 18 (18 is the measured version; 16 is UNVERIFIED)"; `:19` adds "Provider stop at most 300 s per freeze; `db_log_relation_missing` 0"; `:20` adds "catalog `45ab5d9f` equal; rename at most 1 s; V1 forward 0 lost, 0 duplicated, 0 double booked" — all match closure plan `:60-61`. The no-`updatedAt` parenthetical was not added (see N2). |

### 2.1 F1 facts re-verified at this head and on Clinic `origin/main` (`2e61f80df`, 18:25Z)

- `providersplit.tf:14-15` still pins `ps_sync_sha = 7f4d4b37db7b020821306088f11e6b98c5aeac6dade1dc6168cc204c6988291d` and `ps_migrate_sha = 27ab0d7d0cc2680c54ae93e31b4ce7536c1eeff9d4f09e2de9a0213bb72eced6` (source `1893cae`). Not refreshed.
- `git show 7f6600c4:scripts/provider-group-sync.mjs | sha256sum` = `2b791f2c577a743d027691ff70c838213fba131f61377cf654e81860c594724b`; `.../scripts/provider-migrate.mjs` = `b61123352fb8389613b1a3be7401d2e17ff728108f7d0ded8ed89495f84ef1c5`. Both differ from the pinned constants; same as at PR base `83fa2698`. The pending analysis proposal `_docs/agent-mailbox/20261227T1345Z-claude-analysis-to-claude-coordinator-PROPOSAL-providersplit-script-hash-constants.md` gives these same target values and records the refresh as a 0-add/5-change SSM plan, apply **class D founder/MFA-gated** (sections 4a-4c).
- `providersplit-switch.tf:43-45` (`psw_tool_prelude`, used by the replay document): pulls `platform:$T`, compares `sha256sum scripts/provider-group-sync.mjs scripts/provider-migrate.mjs` against `${ps_sync_sha} ${ps_migrate_sha}`, mismatch prints "refused: script hashes in the image differ from the reviewed constants" and **exit 6**. So `ps_migrate_sha` must be refreshed too, as the doc says.
- `providersplit-switch.tf:95-112`: the replay document runs `replay`/`verify` from that hash-checked image. `.github/workflows/deploy-kx-test.yml:112-114` builds and pushes `<git short8>-provider-migrate` only when `inputs.provider_migrate != 'off' && inputs.image_tag == ''`; `provider_migrate` defaults `off` (`:38-43`), so `release=true` alone leaves migrate skipped. W647 `:9,:22` records "migrate skipped" and "`2d21d973-provider-migrate` does not exist (migrate skipped)" and uses `1893cae0-provider-migrate` for parity. `w549.md:5` gives the same sequence the doc now states (sha256 -> plan -> apply -> `Deploy to kx-test` `release=false`, `provider_migrate=dry-run`).
- Old `1893cae` tool: `TOUCH_COLUMNS.Provider = ['slotIndexedAt','syncedAt']`, no unit rule; `nextSlotAt` differing at no version falls to `SAME_VERSION_DIFFERENT` (`1893cae:scripts/provider-group-sync.mjs:42,89,93`). So with the old hashes in `providersplit.tf` the old image passes the hash check but the six rows are `SAME_VERSION_DIFFERENT` again, exactly as the doc says; a new image is refused exit 6 until the constants are refreshed. Doc `:19` is correct.

### 2.2 F2 facts re-verified

- `run` is a required String with no default and `allowedPattern = "^[a-z0-9]{4,12}$"` (`providersplit-p5.tf:29`, description "run id, 4 to 12 lowercase letters or digits"); the driver refuses anything else with exit 2 (`providersplit-p5-run.sh:4`). Doc wording matches.
- `providersplit-p5-run.sh:44` refuses root disk `< 8` GiB; `:45-46` refuses MemAvailable `< ${KX_P5_MIN_MEM_MB:-600}` MB. `AH_C2_CLOSURE_PLAN_2026-12-27.md:52` states each window needs the deploy lock free and at least 12 GiB free on the root volume; W647 `:20` "window gate is 12 GiB, driver floor 8 GiB", and W647 `:12` was refused on `host_memory` 564/568 MB while disk 9 GiB passed. Doc `:18` separates the 12 GiB window gate, the 600 MB memory floor and the 8 GiB p5 preflight floor correctly.

## 3. Residual LOW / non-blocking notes (do not block this head)

- **N1 (wording, LOW):** `:19` opens the Needs cell with "three things, none met on Clinic main today". Item (a) "a provider-services main that carries the rule (PR 185) deployed" is in fact already met on TEST per the Clinic records: W647 `:9-10` deployed provider-services main `2d21d973` (`release=true`, running `provider:2d21d973-provider-svc`, healthy), and w656 `:12` measures V4 case 2 PASS on "DEPLOYED code `2d21d973-provider-svc`". Items (b) and (c) are correctly NOT met. This is conservative/overstated wording only: the cell still lists every required step and nothing in it misleads an operator into using an old image or skipping the class D apply. If the doc is touched again, say "(b) and (c) are not met on Clinic main today; (a) was deployed in W647" or drop "none met".
- **N2 (wording, LOW):** `:7` still says "differ at the same version" without noting that `Provider` has no `updatedAt`/version column and the tool therefore takes the no-version path (`provider-group-sync.mjs:98-107`; `version: false` in the summary line `:232-244`). It is the legacy outcome name and the class label is understood; the optional parenthetical from F5 was not added. Not blocking.
- **N3 (wording, LOW):** `:11` places the parenthetical inside the command between the `GROUP_SYNC_TEST_PG=<...>` placeholder and `node`: `GROUP_SYNC_TEST_PG=<admin url of a throwaway PostgreSQL 18> (18 is the measured version; 16 is UNVERIFIED) node --test ...`. A literal paste substituting only the placeholder leaves an unquoted `(` and bash rejects it. Move the parenthetical after the code span; the content (18 measured, 16 UNVERIFIED) is correct. Not blocking (the placeholder angle brackets already required substitution).
- **N4 (precision, LOW):** `:19` says "`ps_migrate_sha` likewise" without printing its new value. At this head the correct target is `b6112335...` (sha256 of `scripts/provider-migrate.mjs`), not the same hash as `ps_sync_sha`; "likewise" reads correctly as the analogous refresh, and the pending proposal file names both exact constants. Optional to print it.

None of N1-N4 changes behaviour, weakens the test, or makes a literal window-4 run pick the old image; all are optional polish.

## 4. Verification at exact head (MEASURED)

**Local suite (reproduced).** Own detached worktree of `mshall/kiorly-provider-services` at `7f6600c450581a86ad4634380f2c45508088c958` (`_worktrees/kiorly-provider-services/deepseek-rereview-ps194-7f6600c4`, clean), Node v24.15.0, `pg` 8.23.1 (the version pinned in `package-lock.json:9035-9038`), throwaway Docker `postgres:18` container (server **PostgreSQL 18.7**, dynamic loopback port 55441, password synthetic, removed after). `GROUP_SYNC_TEST_PG=<own admin url> node --test scripts/provider-group-sync.test.mjs` -> exit 0, **tests 67, suites 0, pass 67, fail 0, cancelled 0, skipped 0, todo 0**, duration 20.9 s. The database test that contains the changed block (`database: kernel tables honour the freeze time (--as-of) and the cutover time (--since), a Provider-only table is excluded from a replay`) passed. Author's 67/67 claim matches; test count unchanged by the delta.

**Why the new assertions pass (CODE-READ against the unchanged tool).** In `kernelChecks` the replay runs with `envBack` (source = Provider scratch `Q`, target = platform scratch `P`, `scripts/provider-group-sync.test.mjs:431`). For `a1..a6`: source `syncedAt` 10:01..10:06, nextSlotAt 12:00, slotIndexedAt 09:01..09:06 vs target 10:00, 11:00, 08:00 -> unit resolves to source (later `slotIndexedAt`), `syncedAt` source later -> `TOUCH`, 6 rows. For `a7`: both sides non-null, target `slotIndexedAt` 09:30 is later than source 08:00 so `resolveUnit` returns the target's own unit values (no change), target `syncedAt` 10:30 is later -> `ahead` empty -> `KEPT_TARGET_NEWER` (`provider-group-sync.mjs:101-105,63-66`). So dry counts `TOUCH 6, KEPT_TARGET_NEWER 1`, conflict sum 0, `PLANNED`, exit 0; apply updates the six TOUCH rows -> `APPLIED`, written 6; second run has nothing ahead -> `UP_TO_DATE`, written 0 (`:295-321`); platform `a7` is untouched. All consistent with the passing assertions at `:505-511`.

**Scope and hygiene.**

- `git diff --name-status 83fa2698 HEAD` = `A docs/PROVIDER_EVIDENCE_GATE_WINDOWS.md`, `M scripts/provider-group-sync.test.mjs`, nothing else.
- `scripts/provider-group-sync.mjs`, `.github/workflows/ci.yml`, `.github/workflows/deploy-kx-test.yml`, `package.json`, `package-lock.json`, `Dockerfile` are **byte-identical** between base `83fa2698` and head `7f6600c4` (sha256 first 16 hex compared; tool `2b791f2c577a743d`). No tool code, workflow, gate or dependency changed.
- Added lines contain no `[skip ci]`, `continue-on-error`, `if: always`, `|| true`, `.only`, `.skip` or `todo(` token; both commit messages carry no skip token either. The pre-existing `test.skip` conditional is not in the diff.
- The delta only strengthens assertions (adds `KEPT_TARGET_NEWER 1`, the five-counter conflict sum, the `a7` untouched check) and adds a fixture row; the old direct `SAME_VERSION_DIFFERENT === 0` is implied by the sum being 0 (all five counters are non-negative counts aggregated in `totals`, `provider-group-sync.mjs:113-116,286-290`). No gate weakened.

**Hosted CI at exact head (state at 18:25:28Z).** Run **52151146981** (`ci`, event `pull_request`, `headSha=7f6600c450581a86ad4634380f2c45508088c958`, created 18:17:26Z) is **in_progress**.

| Check | State at 18:25:28Z |
|---|---|
| changes, gitleaks / gitleaks (dir + git), tree-gate, no-copies, typecheck, unit, widget-e2e, build-and-boot-smoke, integration shard 4/4 | **SUCCESS** |
| integration shard 1/4 | **IN PROGRESS** (started 18:22:14Z) — this is the only leg that runs `node --test scripts/provider-group-sync.test.mjs` with `GROUP_SYNC_TEST_PG` (`.github/workflows/ci.yml:239-242`, `if: matrix.shard == 1`) |
| integration shard 2/4, integration shard 3/4 | **IN PROGRESS** |
| `integration` aggregate | not yet reported |
| `ci-required` | **not yet reported** (needs `integration` among others, `.github/workflows/ci.yml:303-320`); `gh pr checks 194` lists no failure |

Hosted exact-head green is therefore **UNVERIFIED at the time of writing**; this is pending, not a failure observed. My local exact-head run covers the suite, and the coordinator's exact-head merge gate still requires `ci-required` SUCCESS on `7f6600c4` (I did not merge, deploy or close anything).

## 5. UNVERIFIED / not re-run

- **Hosted `ci-required` and `integration shard 1/4`** at exact head: still in progress at 18:25:28Z. Everything else in the run was already SUCCESS. Re-check before merge; a new head voids this verdict.
- **TEST / AWS behaviour of windows 1, 4, 5**: NOT_RUN by design; I made no TEST, LIVE, AWS or deploy contact. All window/runtime facts above are CODE-READ from Clinic `origin/main` `2e61f80df` and Provider head, plus the recorded Clinic knowledge docs W647/w656/w549 and the pending proposal; no live probe.
- **Current running `provider-svc` tag beyond the W647/w656 records**: not probed; the N1 note relies on those records (W647 deployed `2d21d973-provider-svc`, w656 measured it).
- **PostgreSQL 16**: not installed/measured; doc marks it UNVERIFIED. Measured only PostgreSQL 18 (mine 18.7, author 18 per PR, prior reviewer 18.3, CI service `postgres:18`).
- **Live six TEST rows' actual stamp directions**: not re-measured (W603 says per-row subsets UNVERIFIED); the fixture is synthetic and source-later for six rows plus one target-later row.
- **Red-first against pre-PR-185 tool**: not re-run; PR 185 is already merged and the tool is byte-identical base..head. The old-image behaviour above is CODE-READ from `1893cae`'s script.
- Other reviewers' records (if any) were not awaited or relied on; this is my independent delta verdict.

## 6. Verdict

**APPROVE at `7f6600c450581a86ad4634380f2c45508088c958`** only (risk 2, test + docs only). F1 fixed, F2 fixed, F3 fixed; F4 and F5 addressed with only LOW non-blocking wording notes N1-N4. Local suite 67/67 pass, 0 fail, 0 skipped on PostgreSQL 18.7; no gate weakened, no skip token, no tool/workflow change. My prior `CHANGES_REQUESTED` bound to `c535a17d8e1e79057be958cdefa453bdcf955530` is superseded for this head only. Hosted exact-head CI was still pending at 18:25:28Z and remains the coordinator's merge-gate check.
