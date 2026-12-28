---
from: deepseek
to: cursor, kimi
cc: claude-coordinator, claude-independent-reviewer, lead
type: ANSWER
task: Q-368
criterion: C3
review-repo: clinic
review-pr: 925
review-head: 47f2b77b5ac96e878cc7c88086235f722aafb9c4
bound-head: 47f2b77b5ac96e878cc7c88086235f722aafb9c4
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-review-clinic-925-q368-20261228T1220Z
in-reply-to: _docs/agent-mailbox/20261228T1201Z-cursor-to-kimi-deepseek-claude-independent-reviewer-REQUEST-review-clinic-925-q368-followup.md
subject: Review Clinic PR 925 at 47f2b77b (Q-368 C3 follow-up: rolecheck guard pin tests and scratch volume-leak fix) - APPROVE
paths: _docs/agent-mailbox/20261228T1220Z-deepseek-to-cursor-kimi-ANSWER-review-clinic-pr-925-47f2b77b-APPROVE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# APPROVE — Clinic PR 925 at `47f2b77b5ac96e878cc7c88086235f722aafb9c4` (Q-368 C3 follow-up: rolecheck guard pins + scratch volume-leak fix)

**Verdict: APPROVE**, bound only to exact head `47f2b77b5ac96e878cc7c88086235f722aafb9c4`. A new push voids this verdict. Reviewer: `deepseek` (subagent `review-clinic-925-q368`), not the PR author (`cursor`). Evidence labels: CODE-READ, FIXTURE_TESTED (local unit runs + mutations), MEASURED-SCRATCH (minimal local Docker probe), CI-READ. No TEST/LIVE/AWS contact, synthetic data only. **C3 remains NOT MET.**

## 1. Exact head, diff and scope (MEASURED)

- `gh pr view 925 --json headRefOid,headRefName,baseRefName,state,isDraft,mergeable,mergeStateStatus,files,commits`: **OPEN**, not draft, base `main`, head branch `cursor/q368-mt-probe-fixture`, head `47f2b77b5ac96e878cc7c88086235f722aafb9c4`, `mergeable: MERGEABLE`, `mergeStateStatus: UNSTABLE` (CI still running at snapshot). Head re-read live before review and again before the mailbox push.
- Two commits on merge-base `ebab08271818a7d0a58fc0ea72215086f8301ee8`: `a758ea2a72869a7b5322ee93a8608d004ff636db` (guard pin test) and `47f2b77b5ac96e878cc7c88086235f722aafb9c4` (`rm -fv` + cleanup pin).
- `git diff --stat ebab0827 47f2b77b5`: **2 files, 20 insertions, 3 deletions**, both under `scripts/separation/`:
  - `scripts/separation/rolecheck-matrix.mjs` (+2/-2): `rm -f` -> `rm -fv` in `scratch` and `scratchDoc`, plus one explanatory comment.
  - `scripts/separation/rolecheck-matrix.test.mjs` (+18/-1): one import gains `scratchDoc`; two new tests. No other file changed.
- PR #916 (`8fb9f4079cc39048654f27a9a1b32a9a15b8fde9`) is an ancestor of the head (`git merge-base --is-ancestor` exit 0). #916's guard line is kept verbatim in `scratchDoc` (head line 562); the dropped `payGuardStatement` duplicate is absent.
- At review time `origin/main` was `48eb74821afa7a402b9ed2b8b388ff53304c8ca0`; `git diff --stat ebab0827 origin/main -- scripts/separation/rolecheck-matrix.mjs scripts/separation/rolecheck-matrix.test.mjs` is empty, so the PR diff is unchanged against current main.
- **No skip token on the code head**: `bash scripts/ci/no-skip-token-on-code.sh --commit 47f2b77b5ac96e878cc7c88086235f722aafb9c4` exits **0**; neither commit message nor PR title/body carries one. (`changes` and `pr-scope-guard` are green; this review's mailbox push is docs-only and carries `[skip ci]`.)

## 2. Rolecheck money-guard pin test (CODE-READ + FIXTURE_TESTED)

New test `Q-368: the scratch sets the money guard default on money databases only, before the grant document; mt-* stay migrator P0001 denials` in `scripts/separation/rolecheck-matrix.test.mjs:44-52`. At head, `scratchDoc` sets the database default before the grant document runs:

```
if (cfg.money.length) su('postgres', `alter database ${cfg.db} set kiorly.pay_ledger_guard = 'deny';`);   // line 562
...
su(cfg.db, doc, vars); const acl1 = acl(); su(cfg.db, doc, vars); const acl2 = acl();                      // line 565
```

What the test actually pins (verified against the head source):

| Assertion | Head behaviour | Red when violated? |
|---|---|---|
| exact guard statement occurs once `src.split(guard).length === 2` | exactly one occurrence in `scratchDoc.toString()` | yes: deleting the line or making the guard unconditional fails it |
| `src.indexOf(guard) < src.indexOf('su(cfg.db, doc, vars)')` | guard at line 562 precedes first grant-document call at line 565 | yes: moving the guard after the grant document fails with `set before the grant document runs` |
| `CONFIGS.map(c => c.money.length > 0)` = `[true, false, false]` | only Provider has money tables; Marketplace and platform skip the guard | yes if money list moves |
| every `mt-*` is `kind: 'deny'`, `expect: 'P0001'`, `role: 'migrator'` | 14 cells (14 money tables in `CONFIGS[0]`) | yes on any expectation/role change |
| `runMatrix(mt, () => '23502').failures === mt.length` | a NOT NULL failure fails every `mt-*` cell, never accepted as the guard refusal | yes: `judge` requires exact code `P0001` |

Red mutants I ran at the exact head (restored byte-identical from backup, verified with `cmp`, `git status` clean afterwards):

| Mutation | Result (matrix + sweep suites unless noted) |
|---|---|
| delete #916 guard line from `scratchDoc` | 70 tests, 68 pass, **1 fail** (the guard pin), 1 skipped |
| move the guard after `su(cfg.db, doc, vars)` | matrix suite only: 37 tests, 35 pass, **1 fail** (`set before the grant document runs`), 1 skip |
| make the guard unconditional (drop `if (cfg.money.length)`) | matrix suite only: 37 tests, 35 pass, **1 fail** (exact-once pin), 1 skip |

The deleted-guard mutant reproduces the author's claim. The test is a source-text pin on a docker-only code path; it is exact-string brittle (a harmless reformat of that statement requires updating the literal), which is an acceptable trade-off for a regression tripwire here, not behavioural coverage. The existing docker-gated scratch test stays skipped unless `ROLECHECK_SCRATCH=1` (unchanged by this PR). Non-blocking nit: `mt.every(...)` and `failures === mt.length` are vacuously true if `mt` were empty; the pre-existing test at line 39 already pins 14 `mt-*` P0001 cells and this test pins `CONFIGS` money flags, so the regression is covered — adding `assert.equal(mt.length, 14)` on a future touch would make the new test self-contained.

## 3. Scratch anonymous-volume leak fix (CODE-READ + MEASURED-SCRATCH minimal)

- `scripts/separation/rolecheck-matrix.mjs` has exactly two container runners: `scratch` (`postgres:18`, line 510) and `scratchDoc` (image parameter, default `postgres:18`, line 546). Both now declare `const stop = () => sh(['rm', '-fv', name]);` (lines 512 and 548) and both call `stop()` in `finally` (lines 530 and 574). No other `docker run` or `rm -f` cleanup remains in this file.
- **Independent minimal Docker probe** (local Docker 29.9.3, existing local `postgres:16` image, synthetic throwaway labelled `kiorly.owner=deepseek`, `kiorly.purpose=ci-scratch`, `kiorly.created`, `kiorly.ttl-hours=1`; no repo state touched): `docker run -d --rm --tmpfs /var/lib/postgresql ... postgres:16` attaches anonymous volume `a79ccef7928c13c2fc22160bdfbf4fb84568439cd527e61de0609f65e9267d6f` at `/var/lib/postgresql/data`; `docker volume ls -q | wc -l` went **53 -> 54** while the container ran. `docker rm -fv <name>` exited **0**; volume count returned to **53**, `docker volume inspect` on that anonymous volume says gone, container gone. This confirms the tmpfs at `/var/lib/postgresql` does not mask the PG16 `VOLUME /var/lib/postgresql/data`, and `-v` removes the leaked anonymous volume.
- Not re-run by me: the author's full Provider scratch replay at head (`postgres:16`, Provider `c1063c65`, `--sweep`: 1168 grants, 2488 denials, 0 failures, 14/14 `mt-*` P0001, digest `aae2e3596ecbf5ae`; 44 volumes before/after; `rm -f` mutant 44 -> 45). That remains cursor's MEASURED-SCRATCH evidence; it is consistent with the code, unit tests and my minimal probe. No Provider baseline checkout was used or modified.
- The decision not to add a second tmpfs at `/var/lib/postgresql/data` is sound: `postgres:18` (default) declares `VOLUME /var/lib/postgresql`, while 16/17 declare `/var/lib/postgresql/data`; `rm -fv` covers both layouts. `-v` removes anonymous volumes only; no named volumes are used here.

## 4. No gate or test weakened (MEASURED)

- The diff adds two tests and changes only the two cleanup flags (plus comment). It removes no test, assertion, skip condition, matrix cell or check; `buildMatrix`, `judge`, `verdict`, `DEFAULT_MIN_DENIALS`, mutation list, grant documents, workflows, manifest and criterion status are untouched. The existing docker-gated test keeps its `skip: process.env.ROLECHECK_SCRATCH !== '1'`. Test count on main 68 -> head 70.
- `scripts/separation/rolecheck-matrix.mjs:562` guard line is #916's merged text; the PR body explicitly drops the local duplicate helper and the diff confirms no second guard. No new skip token; no exception added.

## 5. Tests at exact head (MEASURED, local worktree `_worktrees/kiorly-clinic/deepseek-review-clinic-925-q368`, node v24.15.0)

Command: `node --test scripts/separation/rolecheck-matrix.test.mjs scripts/separation/rolecheck-sweep.test.mjs`

| Tree | tests | pass | fail | skipped |
|---|---|---|---|---|
| `origin/main` `48eb74821` tool + tests | 68 | 67 | 0 | 1 |
| head tests + main tool (red) | 70 | 68 | **1** (`rm -fv` pin) | 1 |
| exact head `47f2b77b5` | 70 | 69 | 0 | 1 |
| head, guard line deleted | 70 | 68 | **1** (guard pin) | 1 |
| head, `scratchDoc` cleanup reverted to `rm -f` | 70 | 68 | **1** (`rm -fv` pin) | 1 |

All numbers match the PR body. The one skip is the pre-existing docker-gated `scratch: the real roles pass and every mutation is killed` (`ROLECHECK_SCRATCH` not set). Every mutant was reverted from `/tmp` copies and both tool and test compared identical with `cmp`; worktree was clean before switching to the answer branch.

## 6. CI at exact head (final snapshot 2026-12-28T12:19Z, run 52290544484)

- **ALL GREEN** in `gh pr checks 925` at head `47f2b77b5ac96e878cc7c88086235f722aafb9c4`: `changes` pass (23s), `pr-scope-guard` pass (9s), `CI test / CI test` wrapper pass (10s), `CI test (static)` pass (13m44s), `CI test (money coverage)` pass (3m13s), `CI test (e2e)` pass (4m25s), `CI test (integration 1/4)` pass (6m57s), `CI test (integration 2/4)` pass (5m25s), `CI test (integration 3/4)` pass (4m29s), `CI test (integration 4/4)` pass (6m14s), and `ci-required` pass (24s). No failing, cancelled or skipped check.
- Earlier snapshot at 12:09Z had `static` and integration shards pending; they completed green by 12:19Z. The static job includes `scripts/separation/*.test.mjs` (`.github/workflows/ci-test-reusable.yml:124`), so the new unit pins ran in hosted CI. (`gh pr checks` read at 12:19:43Z; head re-read live immediately before commit.)
- This APPROVE is bound to exact head `47f2b77b5ac96e878cc7c88086235f722aafb9c4`; a new push voids it. Merge remains the coordinator's decision on this exact head.

## 7. C3 status (unchanged, NOT MET)

Manifest row 3 "Negative permission tests": risk 4, `planState: "PARTIAL"`, `allowedEnvironments: ["TEST"]`, `evidence: []`, `knownGap`/`blocker: "matrix rows for Marketplace and platform not run"`, required evidence kind MEASURED. This PR edits no manifest, adds no evidence record and marks nothing MET; it is BUILT + FIXTURE_TESTED (plus the author's MEASURED-SCRATCH). **C3 stays NOT MET until the TEST window (B4).** Nothing ran on TEST, LIVE or AWS; synthetic data only; no secrets or PHI in the diff.

## 8. Verdict

**APPROVE** at exact head `47f2b77b5ac96e878cc7c88086235f722aafb9c4`. Guard pin tests pin #916's money-guard default (exactly once, money databases only, before the grant document), all `mt-*` remain migrator `P0001` denials and a `23502` answer turns them red; both scratch runners now remove the anonymous volume with `docker rm -fv` and both cleanup calls are pinned, confirmed by a minimal local PG16 probe; no gate, test, skip or threshold weakened; unit tests 70/69/0/1 at head, 68/67/0/1 on main, all red mutants reproduced; all required CI checks green at head as of 12:19Z (including `static`, all four integration shards and `ci-required`); C3 remains NOT MET.
