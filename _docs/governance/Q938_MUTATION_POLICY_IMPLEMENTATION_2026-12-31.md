# Q-938 — section 17 "Expensive mutation suites" implemented on one real suite (31 Dec 2026)

> **Status:** BUILT + FIXTURE_TESTED (local only; not pushed, no PR yet) · **Scope:** Clinic `scripts/separation/ah-c2-q522-mutation-check.mjs` suite + new additive policy runner · **Register:** `REG-MUTATION-EXECUTION-OPTIMISATION` (`_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, APPROVED) · **No threshold, required check or `ci-required` change.**

Owner: deepseek (Q-938; coordinator QUEUE `20261231T0713Z` item 3). Base: Clinic `origin/main` `9f384ab65`. Local branch `deepseek/q938-mutation-policy`, worktree `_worktrees/kiorly-clinic/deepseek-q938-mutation-policy`; code commits `5511e22f3` (first), `bc0bcfa67` (key coverage), **`4b1be5eaf` (rev 2: q938r review fixes)**, this note in the next local commit. **`b2c1bdbaef` (q938r review head) and `0c406e34b` are superseded; the review target is the head of this commit.**

## 1. What was built

New, additive (the reviewed Q-522 harness, its 14 mutants, its 10 test files and the Q-522 evidence are untouched):

- `scripts/separation/mutation-policy.mjs` — orchestrator implementing the seven points of `GLOBAL_AGENT_OPERATING_POLICY.md` section 17 on the Q-522 real suite; it runs the harness only through `--only <ids> --json` (no mutant, test or threshold edit).
- `scripts/separation/mutation-policy.test.mjs` — 18 unit tests (fake harness, temp evidence dirs; no real mutant run in the unit test).

| §17 point | Implementation (rev 2) |
| --- | --- |
| 1 Changed code first | `--changed` (default) inspects the diff (merge-base(base, HEAD) -> working tree) of the suite input tree. A test/helper/fixture/harness edit (the oracle) selects **all 14**; an edit to a mutated source file selects **every mutant targeting that file** (file-level, never a subset of a changed file); no suite input change selects nothing and returns **NOT_RUN, exit 5 — never a pass**. `--full` is the full 14-mutant scope for the scheduled/release path. This tool's own two files are excluded from the tree diff and hashed into the tool version. |
| 2 Reuse valid prior evidence (exact key) | Key `kiorly.mutation-key/3` = sha256 over: tree hash of the 4 mutated files; tree hash of the 10 test files; **the whole suite input tree** (every regular file under `scripts/separation` and `_docs/separation`); policy tool + test sha256 + harness source sha256 (`ah-c2-q522-mutation-check/1`); **runtime** Node / platform / arch / `NODE_OPTIONS`; the mutant catalogue (id/requirement/category/edit find+replace hashes); required-mutant ids and the unchanged threshold. Any helper, fixture, test-doc, harness, tool or runtime change makes a new key (safe over-invalidation). **Evidence is not trusted blindly:** only per-run files (`kiorly.mutation-evidence/2`) that pass `validateRunRecord` (key, run id, selected/executed ids, baseline green, harness exit 0/1, integrity flags true, required named-test failure + `failCount>0` for KILLED, runId binding) are reused; a minimal/forged/legacy evidence file is ignored (`invalidRuns`) and the mutants run. A reused verdict records `reusedFromRunId`. |
| 3 No duplicate runs across agents | **Per-mutant** atomic claim files (`<key>.claim.<id>.json`, `wx`), so disjoint shards run in parallel and overlapping runs are refused (exit 4); stale claims (2 h TTL / dead pid) and corrupt claims are taken over via atomic rename; partial acquisitions are released; own claims are removed after the run. Plus `git grep` of `_docs/agent-mailbox` and `_docs/LLM_HANDOFF.md` for the key; a mailbox mention with no local evidence for the selected scope refuses to run (exit 4). |
| 4 Deterministic partitions | Stable order = target file path, then mutant id (`M06,M10,M11,M03,M05,M07,M08,M12,M13,M14,M01,M02,M04,M09`). `--shard i/n` takes positions `pos % n == i-1`. The key does not depend on the shard; evidence is per run / per mutant under the same key, so shards merge without losing results (unit-tested 7 + 7 -> 14 -> full gate). |
| 5 Resource-aware scheduling | Before any claim/run: 1-minute load < 40 and free disk >= 150 GiB on the repository volume (measured and recorded). Refusal = `NOT_RUN`, `exit 3`, no claim, no run, no evidence (observed live twice in v2 and once in v3: free 147.23 GiB). The harness runs its mutants sequentially and removes its scratch copy; after the run the key is recomputed and **a mid-run edit of any suite input discards the run** (no evidence, setup error exit 2). |
| 6 Thresholds preserved | Q-522's own oracle and `summary.ok` semantics are used unchanged (`killed && expectedNamedTestFailed`; required mutants `required-1..6` + extras). `fullSuiteGateSatisfied` is true only when the full 14-mutant scope is selected, all 14 are KILLED by their required named test, and **validated runs actually executed all 14** under the same key (a forged file or a reused-only partial set cannot make it true). No workflow, required check, `ci-required` or threshold file edited. |
| 7 Honest reporting | Every mutant not executed is `NOT_RUN` with a reason, never killed/passed. Harness exit status, baseline object, `summary` integrity flags (scratch restored byte-identically, root files unchanged, manifest unchanged), setup errors and named-test evidence are enforced: any failure = NOT_RUN / setup error, never KILLED. `summary.scope` lists selected/executed/reused/notRun; any partial run sets `partialScope: true`, `fullSuiteGateSatisfied: false`. A test failure without the required named test is `NOT_KILLED`, never killed. |

Exit codes: **0** all selected KILLED · **1** survivor / NOT_KILLED / baseline failure / harness integrity failure · **2** usage or setup error (incl. suite inputs changed mid-run) · **3** resource gate refused (NOT_RUN) · **4** another run owns a selected mutant or the key is claimed in the mailbox · **5** nothing selected (NOT_RUN — never a pass).

## 2. Measured on the real suite (31 Dec 2026, Node v24.15.0)

Base `9f384ab65`; load gate and disk floor measured at each run. "Before" is the existing raw Q-522 harness called exactly as before (full 14 mutants every time, no policy, no reuse); the "after" runs use the new runner (v3 key, final head `4b1be5eaf`).

| Run | Scope | Executed | Reused | Result | Wall (real) |
| --- | --- | --- | --- | --- | --- |
| **Before** — raw Q-522 harness full run (07:36Z) | full 14 | 14 | 0 | baseline 293/293 pass (10.59 s); **14/14 KILLED**; harness `ok: true` | **156.37 s** |
| After — policy `--full` (no prior evidence; load1 13.35, free 150.83 GiB) | full 14 | 14 | 0 | 14/14 KILLED; `fullSuiteGateSatisfied: true`; run `q938-20261231080529-53b7ea`; evidence run file written | **275.57 s** |
| After — policy `--full` again (same key) | full 14 | **0** | **14** | 14/14 KILLED from validated run `q938-20261231080529-53b7ea`; full gate true | **0.05 s** |
| Live resource-gate refusal (v3 launch at 12:02Z) | full 14 | 0 | 0 | **exit 3, NOT_RUN**; `free disk 147.23 GiB < 150 GiB`; no claim, no run, no evidence | 0.05 s |
| After — policy `--changed` on a real 1-line change at `ah-c2-verify.mjs:23` (load1 22.89, free 150.61 GiB) | **M01, M02, M04, M09** (the 4 mutants of the changed file) | 4 | 0 | 4/4 KILLED; other 10 `NOT_RUN` (`outside-changed-scope`); `partialScope: true`, `fullSuiteGateSatisfied: false`; run `q938-20261231081019-3d7395` | **68.00 s** |
| After — same diff-scoped command again | M01, M02, M04, M09 | **0** | **4** | 4/4 KILLED reused from `q938-20261231081019-3d7395`; partial scope, full gate false | **0.07 s** |
| After — `--changed --shard 1/2` then `2/2` (same key) | `M01,M04` / `M02,M09` | 0 / 0 | 2 / 2 | both reuse their shard from the same evidence; disjoint, deterministic; full gate false (partial) | 0.07 s each |
| After — `--changed` on the Q-938 branch (only policy tool/test changed) | none | 0 | 0 | all 14 `NOT_RUN`; `outcome: NOT_RUN`; **exit 5**; key `745c1932…` | 0.08 s |

Reading: a change that touches one mutated source file now runs **the 4 mutants of that file instead of 14** (68 s at load1 22.9 vs 156 s raw at low load; 275 s for the full path at load1 13 under heavier host contention), and a repeated run is a **0.05–0.07 s reuse hit** that records the reused run id. A test/helper/fixture change selects all 14 (the oracle changed); a diff that touches no suite input runs nothing and exits 5 (NOT_RUN), never 0. The two live refusals show the resource gate: nothing starts below 150 GiB free.

Run details (commands from the worktree root):

- Before: `node scripts/separation/ah-c2-q522-mutation-check.mjs --out /tmp/q938-before.json --json`; JSON at `/tmp/q938-before.json` (baseline `tests:293, pass:293, fail:0, wallMs:10593`; 14 mutants, `wallMs` 9740–11144 each).
- After full (v3): `node scripts/separation/mutation-policy.mjs --full --json --out /tmp/q938-v3-full.json`; key `745c19324f09b2139f0611fb3031bf4f1eb2cc9e80f9627767ff849064a0e41e`; run `q938-20261231080529-53b7ea`; resources `load1 13.35`, `freeGiB 150.83`; evidence `~/.kiorly/mutation-evidence/745c1932….run-q938-20261231080529-53b7ea.json`. Reuse: run `q938-20261231081015-4f0d74`, `executed 0`, `reused 14`, `reusedRunIds ["q938-20261231080529-53b7ea"]`.
- Diff-scoped change on `4b1be5eaf`: appended ` // q938-drift-demo` to line 23 of `scripts/separation/ah-c2-verify.mjs` (uncommitted, reverted after the run); `git diff -U0` showed `@@ -23 +23 @@`; `--changed --base origin/main` selected `["M01","M02","M04","M09"]`, key `4651df1b71bc64c4fa5ed56980590d455685aae135e51f558add26e610d0e9aa`, run `q938-20261231081019-3d7395`, resources `load1 22.89`, `freeGiB 150.61`; evidence `~/.kiorly/mutation-evidence/4651df1b….run-q938-20261231081019-3d7395.json`. Re-run: run `q938-20261231081127-0c9f9d`, `executed 0`, `reused 4`, `reusedFromRunId q938-20261231081019-3d7395`, wall 0.07 s. `--shard 1/2` selected `["M01","M04"]` (reused 2), `--shard 2/2` selected `["M02","M09"]` (reused 2), same key, 0.07 s each.
- No-suite-input diff: run `q938-20261231081132-99de92` (`--changed --base origin/main` after reverting the edit) -> `changedSuiteFiles: []`, `selfChanged: [mutation-policy.mjs, mutation-policy.test.mjs]`, selected `[]`, `outcome NOT_RUN`, 14 NOT_RUN, **exit 5**.

## 3. q938r review findings (at `b2c1bdbaef`) and how rev 2 addresses them

Private details stay in `_private-findings/q938/20261231-q938r-private.md`; this is the public-safe summary.

- **H1 key inputs** (helper modules + manifest not hashed): fixed by the whole suite-tree digest + runtime platform/arch/Node/NODE_OPTIONS + policy-tool/test hashes in `kiorly.mutation-key/3`; the key test proves change + restore for harness, mutated file, test file, helper module and suite fixture.
- **H2 forged evidence**: per-run validated evidence only; `validateRunRecord` checks run id, baseline green, harness exit, integrity flags, required named-test failure + failCount, and runId binding; minimal/legacy/forged evidence is ignored (`invalidRuns`) and mutants execute; full gate requires validated executed coverage of all 14, not a reused-only or minimal set; a legacy aggregate `<key>.json` is never read.
- **H3 harness flags ignored**: exit status must be 0/1; baseline must be green; `allScratchRestored`, `rootFilesUnchanged`, `manifestUnchangedInScratch` must be true; setup errors / baseline failures force NOT_RUN, never KILLED (six negative cases tested).
- **M4/M7 claims**: per-mutant atomic claims, atomic-rename takeover for stale/corrupt claims, partial acquisition release, overlapping runs refused, disjoint shards allowed in parallel; tested active block + partial release, disjoint proceed, corrupt takeover, stale takeover.
- **M5 mid-run edit**: the key is recomputed after the run; a changed suite input discards the run (no evidence, exit 2, 0 KILLED); tested on a temp suite copy.
- **M6 changed-mode NOT_RUN exit 0 on test/verify edits**: a test/helper/fixture edit selects all 14 (oracle changed); a mutated-file edit selects all mutants targeting that file; no suite change returns **exit 5**; tested.
- **L**: timeout/invalid outcomes become NOT_RUN (never KILLED/SURVIVED evidence — a validated run requires exit 0/1 and valid JSON); mailbox grep uses `git grep` over the tracked mailbox + handoff; memory is recorded in resources (`memFreeGiB`) and the load gate; the unit tests now cover H1–M6; **CI is deliberately unchanged** (no required-check/threshold edit; `--full` is the scheduled/release invocation).

## 4. Tests and gates

- `node --test scripts/separation/mutation-policy.test.mjs scripts/separation/ah-c2-q522-mutation-check.test.mjs` -> **27/27 pass** (18 new policy tests + 9 unchanged harness tests).
- `node scripts/separation/ah-c2-q522-mutation-check.mjs --self-check` -> OK: 14 mutants, 15 edit targets unique, 10 test files present.
- The Q-522 harness, its 14 mutants, its 10 test files, thresholds and CI files are unchanged (diff vs base: the two new scripts + this note).
- Evidence store `~/.kiorly/mutation-evidence/` holds the two v3 run files: `745c1932….run-q938-20261231080529-53b7ea.json` (full 14) and `4651df1b….run-q938-20261231081019-3d7395.json` (4-mutant diff-scoped). v1/v2 evidence was removed after the key change.
- TEMP/disk hygiene: to restore the 150 GiB floor I removed two disposable `/private/tmp` scratch items with no process and no git remote (a 550 MB jest cache and a 660 MB detached Dec-30 Q-794 build clone), and later removed **finished deepseek worktree checkouts whose branches remain in the repositories** (8 Clinic + 9 BC; no uncommitted work; branches kept). The temporary change edit was reverted; harness scratch dirs are removed.

## 5. Left / not done

- LOCAL-ONLY: nothing pushed, no PR, no review of rev 2 yet (re-requested via mailbox).
- Coverage: one real suite (the Q-522 14-mutant harness). Applying the runner/config to other suites/repos is follow-up; no CI/required-check change, no threshold changed.
- Honest limits: evidence files are local files under the user's home; the validation makes minimal/forged entries ineffective but a determined local forger who reproduces every validated field is out of scope of an unsigned local store; the harness itself was not re-audited here (its Q-522 evidence is the historical record); the `--changed` file-level scope is deliberately conservative (4 mutants for a 1-line change in a 4-mutant file, not 1 line-level mutant).
