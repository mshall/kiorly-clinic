# Q-938 — section 17 "Expensive mutation suites" implemented on one real suite (31 Dec 2026)

> **Status:** BUILT + FIXTURE_TESTED (local only; not pushed, no PR yet) · **Scope:** Clinic `scripts/separation/ah-c2-q522-mutation-check.mjs` suite + new additive policy runner · **Register:** `REG-MUTATION-EXECUTION-OPTIMISATION` (`_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`, APPROVED) · **No threshold, required check or `ci-required` change.**

Owner: deepseek (Q-938; coordinator QUEUE `20261231T0713Z` item 3). Base: Clinic `origin/main` `9f384ab65`. Local branch `deepseek/q938-mutation-policy`, worktree `_worktrees/kiorly-clinic/deepseek-q938-mutation-policy`; code commits `5511e22f3` (implementation) and `bc0bcfa67` (v2 key coverage, below), this note in the next local commit. **v2 supersedes the first review head `b2c1bdbaef`:** the first key hashed only the 4 mutated files + the 10 TEST_FILES; the tests also import helper modules and read fixtures/inputs under `_docs/separation`, so the key now hashes the whole suite input tree too (see point 2 below). `b2c1bdbaef` is no longer the review target.

## 1. What was built

New, additive (the reviewed Q-522 harness, its 14 mutants, its 10 test files and the Q-522 evidence are untouched):

- `scripts/separation/mutation-policy.mjs` — orchestrator implementing the seven points of `GLOBAL_AGENT_OPERATING_POLICY.md` section 17 on the Q-522 real suite; it runs the harness only through `--only <ids> --json` (no mutant, test or threshold edit).
- `scripts/separation/mutation-policy.test.mjs` — 14 unit tests (fake harness, temp evidence dirs; no real mutant run in the unit test).

| §17 point | Implementation |
| --- | --- |
| 1 Changed code first | Default `--changed` computes the added/removed new-side lines since `merge-base(base, HEAD)` for the mutated files and selects only mutants whose edit-target line spans intersect a changed line. `--full` is the full 14-mutant scope (scheduled/release path). A diff touching no target runs nothing and reports `NOT_RUN` with the scope. |
| 2 Reuse valid prior evidence (exact key) | Key (`kiorly.mutation-key/2`) = sha256 over: tree hash of the 4 mutated files, tree hash of the 10 test files, **the whole suite input tree** — every regular file under `scripts/separation` (207 files at this base: harness, tests, helper modules) and `_docs/separation` (321 files at this base: manifest, fixtures, referenced inputs) — policy tool + harness source sha256 (`ah-c2-q522-mutation-check/1`), the mutant catalogue (id/requirement/category/edit find+replace hashes), required-mutant ids and the unchanged threshold string. A helper-module, fixture or test-doc change therefore makes a new key (safe over-invalidation, never a stale reuse). Evidence is per mutant under the key; a reused verdict records `reusedFromRunId` and the reused run id(s). Evidence is written atomically. |
| 3 No duplicate runs across agents | Atomic claim file `<key>.claim.json` (`wx`; live-pid + 2 h TTL; stale claim taken over) plus a `git grep` of `_docs/agent-mailbox` and `_docs/LLM_HANDOFF.md` for the key. An active claim or a mailbox mention refuses to start (`exit 4`, `IN_FLIGHT` / `CLAIMED_IN_MAILBOX`, all mutants NOT_RUN); a local evidence hit is read instead. |
| 4 Deterministic partitions | Stable order = target file path, then mutant id (`M06,M10,M11,M03,M05,M07,M08,M12,M13,M14,M01,M02,M04,M09`). `--shard i/n` takes positions `pos % n == i-1`. The key does not depend on the shard; evidence is per mutant, so shards merge into one evidence file (unit-tested 7 + 7 → 14 → full gate). |
| 5 Resource-aware scheduling | Before any claim/run: 1-minute load < 40 and free disk ≥ 150 GiB on the repository volume (measured and recorded in the report). Refusal = `NOT_RUN`, `exit 3`, no mutant runs; the harness runs its mutants sequentially and removes its scratch copy. |
| 6 Thresholds preserved | Q-522's own oracle and `summary.ok` semantics are used unchanged (`killed && expectedNamedTestFailed` per mutant; required mutants `required-1..6` + extras). `fullSuiteGateSatisfied` is true only for `--full` with all 14 KILLED by their required named test. No workflow, required check, ci-required or threshold file edited. |
| 7 Honest reporting | Every mutant not executed is `NOT_RUN` with a reason (`outside-changed-code-scope`, `outside-shard`, `resource gate`, `baseline failed`, `setup error`, `in flight`, `claimed in mailbox`), never killed/passed. `summary.scope` lists selected/executed/reused/notRun; any partial run sets `partialScope: true`, `fullSuiteGateSatisfied: false`. `killed` is true only for an accepted kill (a test failure without the required named test is `NOT_KILLED`, never killed). |

Exit codes: 0 all selected KILLED (or nothing selected: NOT_RUN) · 1 survivor / NOT_KILLED / baseline failure · 2 usage or setup error · 3 resource gate NOT_RUN · 4 same-key claim/mailbox refusal.

## 2. Measured before / after (one real suite, real harness, 31 Dec 2026)

Base `9f384ab65`; Node v24.15.0; load gate measured at each run (1-min load 4.9–5.6, free disk 151.5–151.9 GiB → gate ok). The "before" run is the existing raw Q-522 harness called exactly as before (full 14 mutants every time, no policy, no reuse); the "after" runs use the new runner.

| Run (v2 key, final head) | Scope | Executed | Reused | Result | Wall (real) |
| --- | --- | --- | --- | --- | --- |
| **Before** — raw Q-522 harness full run (existing practice, 07:36Z, load 5–20) | full 14 | 14 | 0 | baseline 293/293 pass (10.59 s); **14/14 KILLED**, required named test failed for all 14; harness `ok: true` | **156.37 s** |
| After — policy `--full` (no prior evidence; load1 15.03, free 150.39 GiB) | full 14 | 14 | 0 | 14/14 KILLED; `fullSuiteGateSatisfied: true`; run `q938-20261231075057-306d26`; evidence written | **206.73 s** |
| After — policy `--full` again (same key) | full 14 | **0** | **14** | 14/14 KILLED reused from `q938-20261231075057-306d26`; full gate true | **0.11 s** |
| Resource gate, measured live: two diff-scoped attempts while the host was below the floor | M02 selected | 0 | 0 | **exit 3, NOT_RUN**; `freeGiB 149.56` then `149.91` (< 150 GiB), `reasons: ["free disk … < 150 GiB"]`; no mutant run, no claim, no evidence written (runs `q938-20261231075502-68e338`, `q938-20261231075611-08007b`) | 0.29 / 0.30 s |
| After — policy `--changed` on a real 1-line change (free ≥ 150 GiB restored; load1 34.54, free 150.57 GiB) | **M02 only** (diff line 23 of `ah-c2-verify.mjs`) | 1 | 0 | M02 KILLED; other 13 `NOT_RUN` (`outside-changed-code-scope`); `partialScope: true`, `fullSuiteGateSatisfied: false`; run `q938-20261231075621-8fef8a` | **36.58 s** |
| After — same diff-scoped command again | M02 only | **0** | **1** | M02 KILLED reused from `q938-20261231075621-8fef8a`; partial scope, full gate false | **0.16 s** |
| After — `--changed --base origin/main` on the Q-938 branch (no mutated file changed) | none | 0 | 0 | all 14 `NOT_RUN`; `outcome: NOT_RUN`; key `44ff1414…` | 0.17 s |

Measured saving on this suite: a change that touches one mutant target went from 14 mutant runs (~156 s raw) to **1 mutant run (36.58 s under load1 34.5; 22.74 s at low load in the earlier v1 run)** and a repeated run to a **reuse hit (0.16 s)**; a change that touches no target runs nothing. The full path stays available and still requires all 14 killed. The policy `--full` run (206.73 s) is slower than the raw run (156.37 s) only because it ran at higher host load (load1 15.0–29.5 vs 5–20); its own tree-hash/key overhead is ~0.17 s. The two live `exit 3` refusals above are the resource gate working: the diff-scoped run did not start until free disk was above 150 GiB again.

Run details (all commands from the worktree root):

- Before: `node scripts/separation/ah-c2-q522-mutation-check.mjs --out /tmp/q938-before.json --json`; JSON at `/tmp/q938-before.json` (baseline `tests:293, pass:293, fail:0, wallMs:10593`; 14 mutants, `wallMs` 9740–11144 each).
- After full (v2 key): `node scripts/separation/mutation-policy.mjs --full --json --out /tmp/q938-after-full2.json`; key `44ff1414ec4a8e0969d7936554463cb1ba4d0ad0085b3dba19752529c8c0c4e7`; run `q938-20261231075057-306d26`; resources `load1 15.03`, `freeGiB 150.39`, gate ok; evidence `~/.kiorly/mutation-evidence/44ff1414…json`.
- Reuse full: same command → run `q938-20261231075455-713f49`, `executed 0`, `reused 14`, `evidence.reusedRunIds ["q938-20261231075057-306d26"]`, exit 0.
- Diff-scoped change on the review head `bc0bcfa67`: appended ` // q938-drift-demo` to line 23 of `scripts/separation/ah-c2-verify.mjs` (the M02 target; uncommitted, reverted after the run); `git diff -U0` showed `@@ -23 +23 @@`; `--changed --base origin/main` selected `["M02"]`, key `bcce844f4898775235775563a1e95e988fec639022fb8b5b2178327255ad5663`, run `q938-20261231075621-8fef8a`, resources `load1 34.54`, `freeGiB 150.57`; evidence `~/.kiorly/mutation-evidence/bcce844f…json`. Re-run: run `q938-20261231075701-57d462`, `executed 0`, `reused 1`, `reusedFromRunId q938-20261231075621-8fef8a`, wall 0.16 s. `--shard 1/2` selected `["M02"]` and reused it (0.12 s, same key); `--shard 2/2` selected `[]` → NOT_RUN (0.12 s) — deterministic partition, evidence shared under the same key.
- Two diff-scoped attempts before the disk floor was met returned `exit 3`, `outcome NOT_RUN`, all selected `NOT_RUN` with reason `resource gate: free disk 149.56/149.91 GiB < 150 GiB`, no run, no evidence (runs in the table). Free space was restored to >150 GiB (removed two obsolete `/private/tmp` build/jest scratch dirs) before the measured run.
- Q-938 branch (clean, no mutated file changed) `--changed --base origin/main`: zero target lines changed → `selected: []`, `outcome: NOT_RUN`, 14 NOT_RUN, exit 0.
- Earlier v1 (key `91e915…`, before suite-tree coverage) gave the same behaviour: full 14/14 KILLED, reuse 0.03 s, diff-scoped 1 mutant 22.74 s / reuse 0.10 s; its evidence files were removed after v2 superseded the key.

## 3. Tests and gates

- `node --test scripts/separation/mutation-policy.test.mjs scripts/separation/ah-c2-q522-mutation-check.test.mjs` → **23/23 pass** (14 new policy tests + 9 unchanged harness tests). The key test now proves a change to the harness, a mutated file, a test file, a **helper module** (`ah-c2-evidence-class.mjs`) or a **suite fixture** (`_docs/separation/ah-c2-manifest.json`) changes the key, and restoring it restores the key.
- `node scripts/separation/ah-c2-q522-mutation-check.mjs --self-check` → OK: 14 mutants, 15 edit targets unique, 10 test files present.
- The Q-522 harness source, all 14 mutant definitions, all 10 test files, thresholds and CI files are unchanged by Q-938 (diff vs `origin/main`: only the two new files + this note).
- Evidence store: `~/.kiorly/mutation-evidence/` holds the v2 keyed evidence JSONs for `44ff1414…` (full 14) and `bcce844f…` (M02 diff-scoped) (kept for reuse; no secrets); the temporary change worktree and harness scratch directories were removed; two obsolete `/private/tmp` scratch dirs were removed to restore the 150 GiB disk floor.

## 4. Left / not done

- LOCAL-ONLY: nothing pushed, no PR, no review yet (requested via mailbox).
- Coverage: one real suite (the Q-522 14-mutant harness). Applying the runner/config to other suites/repos is follow-up; no CI/required-check change, no threshold changed.
- **v2 supersedes `b2c1bdbaef`:** adding the suite input tree to the key was a self-review fix (helper modules and `_docs/separation` fixtures read by the tests were not in the v1 key); no other behaviour changed.
- The harness's own Q-522 evidence (28 Dec) remains the historical record; the before/after above is the Q-938 measurement on the current base.
