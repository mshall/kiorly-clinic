# V22.3 Workstreams B + 4 — Evidence reuse: binding fields, squash-equivalence proof by tree hash, never forged checks

**Date:** 27 Dec 2026 (programme date; UTC capture 26 Dec 2026 17:50–18:05Z). **Author:** DeepSeek, agent `v22-3-b-evidence`, delegated by the lead; owner of V22.3 WS B + 4. **Reviewer:** Kimi.
**Assignment:** coordinator STEER `_docs/agent-mailbox/20261227T1800Z-claude-coordinator-to-all-STEER-v22-3-throughput-assignments.md` — "B + 4 | Evidence reuse design: binding fields, squash-equivalence proof by tree hash, never forged checks | DeepSeek | Kimi".
**Mode:** docs only. CODE-READ of committed files, read-only GitHub REST API measurements (`gh`), read-only git object database, run logs downloaded to `/tmp` for parsing. No workflow, script, gate, setting, deploy, flag or check run was changed or created. Nothing here is a risk-3 implementation; any implementation from section 6 is code and needs the two-reviewer record bound to the SHA.
**Evidence file:** `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json` (per-PR rows for all 70 merged PRs, tested-tree rows for all 63 evidence-carrying PRs, anomalies, PR 760 run-log excerpt, CODE-READ anchors).
**Refs read:** Clinic `origin/main` `dfc57847f` at first read, `a1cc0bf32` during capture; all cited workflow/script blobs are identical at `611e03b6b` (the tip before this doc's PR; only docs/mailbox commits in between). Marketplace `origin/main` `d1a69009` for `.github/ci/aggregate.sh` and the Phase C recorder only.
**Labels:** **CODE-READ** (committed file at the ref above, `file:line`); **MEASURED** (GitHub API run/job/check-run data, run-log text or git object data, with n and window); **ESTIMATE** (arithmetic from MEASURED inputs); **PROPOSED / NOT BUILT**; **UNVERIFIED**. No new FIXTURE_TESTED result was produced in this pass. `BLOCKED`: none for the design; the trust anchor it consumes (expected-check manifest of WS G + 11) does not exist yet.

---

## 0. Answer first

**Design conclusion: head-SHA evidence does not transfer to the landed commit today; it can be made to transfer soundly with one content proof — `tested_tree_sha == landed_tree_sha`, where the tested tree is the tree of the `refs/pull/<N>/merge` synthetic merge commit the PR run actually checked out, and the landed tree is the tree of the squash/merge commit on main that is exactly `git merge-tree --write-tree <landing parent> <head>`. Tree equality of the squash with the PR HEAD tree is the wrong test: it holds for only 4 of 56 squashes (7.1%). Under the correct rule plus a completion-before-merge ordering proof, 5 of the 63 merged PRs that carry a green `ci-required` in the window would carry transferable evidence (7.9%).**

| Question | Answer at capture (MEASURED unless marked) |
|---|---|
| What does GitHub run on a `pull_request` event? | The workflows at the synthetic merge commit `refs/pull/<N>/merge` (`GITHUB_SHA = merge(base_at_event, head)`), not the head commit itself. PR 760: head `3d5e95268e7d`, tested commit `a7400be676b4` ("Merge 3d5e95268e7d into f8bd0dd1f933"), tested tree `c4f0b188f7b1` (run 51966917387, job log). |
| What does the `ci-required` check run bind? | Only `head_sha` = PR head `3d5e95268e7d` (check run 160677142947). The check-run API exposes no tested commit, no tested tree, no base. `run.pull_requests` is `[]` for this PR run. |
| Is the head tree the tested tree? | No in general: tested tree == head tree in 36 of 63 PRs (57.1%); 27 of 63 differ. |
| Is the landed tree the head tree? | No in general: 4 of 56 squashes (7.1%) and 6 of 14 merge commits (42.9%). A naive "tree(squash) == tree(head)" rule would reject 92.9% of squashes. |
| Is the landed tree the 3-way merge of landing parent and head? | Yes: `merge-tree(parent, head) == landed tree` in **56 of 56** squashes and in **8 of 8** two-parent merges carrying evidence (63 of 63 in the evidence sample). |
| Is the tested tree the landed tree? | **8 of 63 (12.7%)** — PRs 766, 764, 703, 701, 696, 687, 685, 684. All 8 had `base_at_run == landing parent`; 0 of the 55 PRs whose base moved qualified (55 of 63). |
| Did the green check exist and complete before merge? | Not always: 3 of 70 merged PRs were merged **before** their `ci-required` success completed — PR 766 (−1280 s), PR 764 (−1077 s), PR 703 (−258 s). All three had equal tested/landed trees and are rejected by the ordering rule. |
| Does any landed commit carry its own `ci-required`? | 1 of 70 landed commits (PR 703, whose landed sha == head sha; its check completed **after** the merge). `ci-test.yml` has no `push` trigger. The other 69 landed commits have no `ci-required` check run. |
| Do all 70 merged PRs have head evidence? | No: 7 of 70 heads have no `ci-required`; all 7 commit messages carry a skip token (6 two-parent merges: 770, 769, 767, 765, 763, 714; 1 squash: 686). `exact-head-gate` would refuse all 7. |
| How many PRs would pass the new reuse rule today? | **5 of 63 (7.9%)**: PR 701 (squash, 75 s before merge), 696 (merge, 2266 s), 687 (squash, 96 s), 685 (squash, 36 s), 684 (merge, 80 s). This is a count of PRs where the proof holds, not a claimed saving. |
| Can `ci-required` be accepted as authentic on its name alone? | Not for reuse. `exact-head-gate.mjs:26` filters `name === 'ci-required' && head_sha === headSha` only — no app id, no workflow run, no path, no policy. The reuse design requires producer binding through the WS G + 11 expected-check manifest; without that manifest a reuse verdict is an audit signal only, never a gate. |
| What must never happen? | No check run or commit status is ever created, edited or re-posted to represent reuse; no self-reported record or PR-branch artifact is accepted as a check; no "could not verify" becomes success. Reuse is a derived, append-only audit record that references the original `check_run_id`; it is never named `ci-required`. |

**Report row (STEER format):**

| Workstream | Repository | Owner | Reviewer | Status | Baseline | Current | Evidence | Blocker |
|---|---|---|---|---|---|---|---|---|
| V22.3 B + 4 evidence reuse design | `mshall/kiorly-clinic` | DeepSeek (`v22-3-b-evidence`) | Kimi | PLANNED (design + audit delivered; nothing implemented) | 0 reuse fields/proofs in `exact-head-gate.mjs`, `safe-merge.sh`, `safe-merge-lib.mjs`; landed commits carry no `ci-required` (1 of 70, late) | Design of `kiorly.evidence-reuse.v1` binding fields, tree-equivalence proof, producer binding and negative fixtures; measured 70-PR landed shape and 63-PR tested-tree equivalence | This doc + `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json` | Expected-check manifest (WS G + 11) and candidate qualification (WS A + 3) do not exist yet |

---

## 1. Scope, method, limits

**In scope:** what evidence exists for a merged Clinic PR, what it actually binds, whether it can be reused for the landed commit/tree without re-running tests, the binding fields a reuse record needs, the squash/tree equivalence proof, the anti-forgery rules, and where to extend the existing tooling.

**Out of scope:** building any script or workflow; changing `exact-head-gate.mjs`, `safe-merge.sh`, `ci-test.yml`, `ci-required-aggregate.mjs` or branch protection; any deploy, flag, gate, spend or production action; re-running or downloading anything into the repo; the WS G + 11 expected-check manifest itself (consumed here as an interface, owned there); WS A + 3 candidate qualification (pre-merge; this design is post-landing transfer).

**Measurements (read-only):**
1. `gh pr list --repo mshall/kiorly-clinic --state merged --limit 70 --json number,title,mergedAt,headRefOid,mergeCommit,baseRefName,headRefName` → 70 most recently merged PRs, merged `2026-12-25T17:47:12Z → 2026-12-26T17:35:35Z`.
2. Local git object database at `origin/main` `a1cc0bf32`: for every merged PR, parent count of the landed commit, tree of head, tree of landed, and for single-parent landings `git merge-tree --write-tree <landed parent> <head>`. Git 2.54.0.
3. `gh api repos/mshall/kiorly-clinic/commits/<sha>/check-runs?per_page=100` for each of the 70 PR heads and each of the 70 landed commit SHAs.
4. For the 63 PRs whose head has a completed `ci-required` success: the check run's `details_url` → run id → `GET .../actions/runs/<id>/logs` (zip, parsed in `/tmp`), extracting the merge ref and merge commit SHA from the `Uses: ...@refs/pull/<N>/merge (<40-hex>)` line and from the `ci-required` job's `HEAD is now at <sha> Merge <head> into <base>` / `git log -1 --format=%H` lines.
5. GitHub git data API `GET repos/mshall/kiorly-clinic/git/commits/<tested sha>` for the tested commit's tree and parents (56 of 63; see limit below). Then local `git merge-tree --write-tree <base_at_run> <head>` and `<landing parent> <head>`, compared by full 40-hex tree id.
6. Full run metadata and check-run objects for PR 760 (check `160677142947`, run `51966917387`), and run metadata for the three ordering anomalies (runs `51976971645`, `51976845114`, `51893419452`).
7. CODE-READ of `scripts/ci/exact-head-gate.mjs`, `scripts/ci/safe-merge.sh`, `scripts/ci/safe-merge-lib.mjs`, `scripts/ci/ci-required-aggregate.mjs`, `scripts/local-ci/lib/reporter.mjs`, `.github/workflows/ci-test.yml`, `.github/workflows/ci-test-reusable.yml`, `_docs/runbooks/SAFE_MERGE.md`, Marketplace `.github/ci/aggregate.sh` and `Docs/CI_PHASE_C_RECORDER.md`.

**Limits (stated up front so no number is over-read):**
- The window is the 70 most recent merged PRs at capture, not a random sample; it is small (one day of merges).
- For 56 of 63 PRs the tested commit was read from the GitHub git data API. For the other 7 (PRs 694, 690, 689, 688, 687, 685, 684) the API refused after retries with a rate-limit message; their tested tree was derived as `git merge-tree --write-tree B_run H` from the `B_run` and `H` named in the GitHub-stored run-log line `HEAD is now at <sha> Merge <head> into <base>`. For those 7 the `merge(B_run, H) == tested` check is true by construction, not an independent read; the `merge-tree == landed` and `tested == landed` comparisons are independent. PR 687, 685 and 684 are among the 5 eligible results, so this limit is attached to those rows in the evidence JSON (`tested_tree_source`).
- `git merge-tree --write-tree` is GitHub's documented merge result for a clean 3-way merge; equality with server-side squash was **measured** 56/56, not taken from GitHub internals. A server-side squash with conflicts or manual edits would not be produced by GitHub's merge button; the proof therefore also requires `merge-tree(P, H) == T_landed`.
- Tree hash proves content identity only (paths, file bytes, executable bits, symlinks, submodule pointers, empty directories are not tracked). It does not prove test hermeticity, absence of flakes, runner image, network or external-service state; a green run stays statistical evidence. Runner labels are visible through the jobs API (`ubuntu-24.04` for the 7 heavy jobs and `ubuntu-latest` for `changes`/`ci-required` in run 51966917387); the concrete runner image version is not in the check-run API (UNVERIFIED).
- Run metadata (`path`, `event`, `run_attempt`, `workflow_id`) was fully captured for run 51966917387 and the three anomaly runs; for the remaining PRs the run id comes from the check-run `details_url` and every one of the 63 run logs carries the `Uses: ...@refs/pull/<N>/merge (<sha>)` line. A full API scan of all 63 run objects was cut short by GitHub secondary rate limiting and is not claimed.
- No forgery was attempted. Producer-authentication gaps are CODE-READ observations; whether any other app on the repository has `checks: write` is UNVERIFIED.
- The duplicate `scripts/ci/shard-weights.json` etc. are unrelated; nothing outside the listed files was read.

---

## 2. What exists today (CODE-READ)

| Piece | Where | What it binds / does |
|---|---|---|
| Exact-head gate | `scripts/ci/exact-head-gate.mjs:20-43` | Reads PR head `headSha` and check runs for that SHA (`gh api .../commits/{sha}/check-runs`). Filters `r.name === requiredName && r.head_sha === headSha` (l.26); newest run by `completed_at` must be `completed` and `success` (l.35-38); also fails on a skip token in any PR commit message (l.16-18, 40-42). **Does not** read app id, check suite, workflow run/path, tested tree, base or merge time. |
| Safe-merge wrapper | `scripts/ci/safe-merge.sh:74-90` | Runs the gate, requires captured output to contain `exact-head-gate OK` and the verified SHA (l.79), requires review records on `origin/main` bound to the exact head (`reviews`, l.85; `evaluateReviews` in `safe-merge-lib.mjs:158-189` — only `review-head === head` counts, approvals for an older head are void, l.167-168), then `gh pr merge --squash --match-head-commit "$VERIFIED"` (l.90). Nothing after the merge binds the tested tree to the squash commit; the squash SHA is chosen server-side. |
| CI workflow | `.github/workflows/ci-test.yml` | Triggers `pull_request` (opened/synchronize/reopened) and `workflow_dispatch` only, **no push trigger** (l.6-13). Top-level `permissions: contents: read` (l.14-15). Jobs: `changes` (docs-only allowlist), `ci_test` (`uses: ./.github/workflows/ci-test-reusable.yml`, l.78-87), `ci-required` (`name: ci-required`, `if: always()`, `needs: [changes, ci_test]`, checks out the checked-out ref, runs `node --test "scripts/ci/*.test.mjs"` and `node scripts/ci/ci-required-aggregate.mjs`, l.93-114). No job posts check runs; the check runs are GitHub's own record of the jobs. |
| Reusable CI | `.github/workflows/ci-test-reusable.yml:41-42` | `permissions: contents: read`. Runs static / integration 1-4/4 / money / e2e; `ci-required-aggregate.mjs` passes only when `changes` succeeded and every needed job succeeded (docs-only skip only with explicit `code=false`). |
| Local CI reporter | `scripts/local-ci/lib/reporter.mjs:1-17, 21-45` | Posts **commit statuses** via `POST repos/{repo}/statuses/{sha}` with fixed contexts `kiorly-local-ci/<class>` and `kiorly-local-ci/required`, only with a fine-grained `KCI_STATUS_TOKEN` (`statuses: write`); the payload is sanitized and derived from a signed, exact-commit, fresh evidence document. These are commit statuses (`/statuses`), a different API object from check runs (`/check-runs`); `exact-head-gate` never reads them. |
| Review records | `_docs/agent-mailbox/*ANSWER*` front matter `review-repo`, `review-pr`, `review-head`, `review-verdict`, `review-reviewer`, `review-session`; runbook `_docs/runbooks/SAFE_MERGE.md` | Bound to one PR number, one repository and one exact head SHA; a new push voids them; read from `origin/main`, never the PR branch. Same head-SHA scoping as test evidence. |
| Phase C ledger (Marketplace) | `.github/ci/phase-c/*`, branch `phase-c-ledger`, `Docs/CI_PHASE_C_RECORDER.md` | Append-only JSONL ledger written by a collector workflow; measures test selection vs full runs. Prior art for append-only evidence events; it has no tree-equivalence or check-run binding fields and is not touched here. |
| Marketplace aggregate | `.github/ci/aggregate.sh` | Pure bash + jq aggregate over `needs` (`ALWAYS` jobs must be success; selected jobs success or skipped); shipped as a template under `ci-template/scripts/`. Prior art for "aggregate verdict only from job results"; a reuse record must sit beside it, never replace it. |
| Ownership registry (Marketplace) | `apps/api/scripts/ownership-registry.mjs`, `apps/api/boundaries/ownership-registry.json` | Code-path ownership registry, not CI evidence. No change proposed by this design. |

**Existing evidence semantics today:** a check run is trust-anchored to a head SHA; the content that the run executed is a different commit (the merge ref); approval records are bound to the same head SHA; after squash nothing records the landed tree. `_docs/runbooks/SAFE_MERGE.md` already says the wrapper only protects agents that use it and that GitHub-side protection is absent (branch protection returns 404, measured earlier in `V222_SMART_DOCS_CI_DESIGN_2026-12-27.md`); the merged-PR anomalies in section 3.3 are that limit showing up in the data.

---

## 3. Measured audit

### 3.1 Landed shape of the 70 most recent merged PRs (MEASURED)

Window `2026-12-25T17:47:12Z → 2026-12-26T17:35:35Z`, n = 70.

| Class | n | Share | head tree == landed tree | `merge-tree(parent, head) == landed tree` |
|---|---|---|---|---|
| Squash: landed commit has 1 parent, landed sha != head sha | 56 | 80.0% | **4** (7.1%) | **56 / 56** (100%) |
| Two-parent merge commit: parents `[base, head]` | 14 | 20.0% | 6 (42.9%) | 8 / 8 of those carrying evidence (not computed for the other 6) |
| Landed sha == head sha (fast-forward-like) | 1 (PR 703, inside the 56) | — | — | — |

`tree(squash) == tree(head)` fails in 52 of 56 cases because main moved: the squash is built on the landing base, the branch head is not. `tree(squash) == merge-tree(landing parent, head)` holds 56 of 56 times. **Finding F5.**

### 3.2 Where `ci-required` lives (MEASURED, 140 commit lookups)

| Population | n |
|---|---|
| PR heads with a completed `ci-required` success | **63 / 70** |
| PR heads without `ci-required` | 7: 770, 769, 767, 765, 763, 714 (two-parent merges), 686 (squash); all 7 head commit messages carry a skip token |
| Landed commits with `ci-required` | **1 / 70**: PR 703, whose landed sha `6a56b6a4681f` == head sha; its `ci-required` completed **258 s after** `merged_at` |
| Landed commits with any check at all | `ip-exposure-gate` (push main) on 39, `post` on 4, the PR 703 set of 14; 62 of 70 landed commits carry no `ci-required` |

**Finding F4:** test evidence does not survive landing. After a squash the green check exists only on the PR head; `ci-test.yml` does not run on push. The current implicit claim "main is tested" rests on head evidence that nobody formally transfers to the landed commit.

### 3.3 Evidence can complete after the merge (MEASURED, 3 of 70)

`ci_required.completed_at` minus `PR.merged_at` over the 63 PRs with head success: min −1280 s, p10 36 s, median 92 s, p90 560 s, max 3852 s; three are negative.

| PR | Landed method | merged_at | `ci-required` started | `ci-required` completed | completed − merged | Run | What happened |
|---|---|---|---|---|---|---|---|
| 766 | two-parent merge | 16:41:35Z | 17:02:37Z | 17:02:55Z | **−1280 s** | 51976971645 (`pull_request`, `.github/workflows/ci-test.yml`, created 16:41:29Z, attempt 1) | merged while its CI run was queued; the check later completed success |
| 764 | two-parent merge | 16:40:33Z | 16:58:14Z | 16:58:30Z | **−1077 s** | 51976845114 (`pull_request`, `.github/workflows/ci-test.yml`, created 16:40:27Z, attempt 1) | same |
| 703 | single-parent landing, landed sha == head sha | 04:01:57Z | 04:06:11Z | 04:06:15Z | **−258 s** | 51893419452 (`pull_request`, `.github/workflows/ci-test.yml`, created 03:56:38Z, attempt 1) | merged before its CI finished; the later check is on the landed sha only because head == landed |

All three were merged outside the safe-merge wrapper's path: two of them (766, 764) are two-parent merge commits, which `--squash` never creates, and PR 703's landed sha == head sha is a fast-forward-style landing, not a new squash commit. The wrapper runs the gate before `gh pr merge`; the runbook already says it cannot stop a direct merge. **Finding F3:** a reuse verifier cannot infer "the check was green at merge time" from a check run that exists now; it must compare `completed_at` with the recorded `merged_at` (and reject completions after it). These three had equal tested/landed trees and would have passed a tree-only rule; the ordering rule removes them.

### 3.4 The tested tree is the merge-ref tree, not the head tree — PR 760 worked example (MEASURED)

PR 760 `claude/w751-c3-rolecheck`, head `3d5e95268e7da8a43731b815895b52b5bbb56694` (tree `c4f0b188f7b110677c1b3e558491fb144a32b577`), merged 15:31:17Z as squash `a4c6c22686815f26dcf43418d23a5e628816f1cd` (parent `f8ff1834c31ae534215eb240e48fa1808d9a5362`, tree `c5a0c82877fa973f46e56d70963b3605e54c27c6`).

| Fact | Value | Source |
|---|---|---|
| `ci-required` check run | id 160677142947, suite 140480841930, app id 15368 (`github-actions`), completed/success 15:29:41Z, `head_sha` = `3d5e95268e7d…` | `commits/<head>/check-runs` |
| Workflow run | 51966917387, `path` `.github/workflows/ci-test.yml`, `event` `pull_request`, `head_sha` = head, `run_attempt` 1, `workflow_id` 420599979, created 15:17:17Z, updated 15:29:42Z | `actions/runs/51966917387` |
| `run.pull_requests` | `[]` — no base or merge SHA in the run object | same |
| What `actions/checkout` checked out | `refs/remotes/pull/760/merge`, `HEAD is now at a7400be Merge 3d5e95268e7da8a43731b815895b52b5bbb56694 into f8bd0dd1f9331e37649f75979762d113745d96a9`; `git log -1 --format=%H` → `a7400be676b44d72260f2141224dcdedb3218662` | job log `ci-required`; reusable-workflow job log line `Uses: … @refs/pull/760/merge (a7400be676b44…)` |
| Tested commit | `a7400be676b44d72260f2141224dcdedb3218662`, parents `[f8bd0dd1f933…, 3d5e95268e7d…]`, tree `c4f0b188f7b110677c1b3e558491fb144a32b577` | GitHub git data API `git/commits/a7400be…` + log |
| `merge-tree(base_at_run, head)` | `c4f0b188f7b1…` = tested tree | local git 2.54.0 |
| `merge-tree(landing parent, head)` | `c5a0c82877fa…` = landed tree | local git 2.54.0 |
| Base at run vs landing parent | `f8bd0dd1f933…` vs `f8ff1834c31a…` — main moved between the run and the merge | objects |
| Verdict under the design rule | **NOT REUSABLE**: tested tree `c4f0b188…` != landed tree `c5a0c828…` | arithmetic |

**Finding F1:** the check run `head_sha` is the approved head, but the bytes that ran were the merge of the head into the base tip at event time. In this PR that tested tree happened to equal the head tree (the branch contained `f8bd0dd1`), yet the eventual squash was built on a newer base and so has a different tree. A reuse record that names only the head SHA is naming the wrong object.

**Finding F6 (the yield limiter):** across the 63 PRs with head evidence, the tested tree equals the landed tree in **8** (12.7%): 766, 764, 703, 701, 696, 687, 685, 684. In all 8, `base_at_run == landing parent`; in **0 of the 55 PRs where the base moved** did the trees still match. Reuse under content equality is therefore real but rare on the current merge cadence — it only transfers when the merge lands on the base the run tested. Raising the yield is a merge-queue / wait-for-current-base change (another workstream), not a weakening of the proof.

### 3.5 The 63-PR tested-tree measurement (MEASURED)

| Quantity | Squash (55) | Two-parent merge (8) | All (63) |
|---|---|---|---|
| Tested tree == head tree | 28 | 8 | 36 (57.1%) |
| Tested tree == landed tree | 4 (703, 701, 687, 685) | 4 (766, 764, 696, 684) | **8 (12.7%)** |
| `merge-tree(landing parent, head) == landed tree` | 55 / 55 | 8 / 8 | **63 / 63** |
| `merge-tree(base_at_run, head) == tested tree` | 55 / 55 | 8 / 8 | **63 / 63** |
| Base moved between run and landing | 51 | 4 | 55 (87.3%) |
| Merged before `ci-required` completed | 1 (703) | 2 (766, 764) | 3 |
| Tree-only eligible | 4 | 4 | 8 |
| **Eligible with ordering rule** | **3 (701, 687, 685)** | **2 (696, 684)** | **5 (7.9%)** |

Tested-tree source: 56 rows read from the GitHub git data API; 7 rows (694, 690, 689, 688, 687, 685, 684) derived from the GitHub-stored run-log merge message + local `git merge-tree` after API rate limiting (limit in section 1). The 5 eligible rows: 701 (squash, 75 s before merge), 696 (two-parent merge, 2266 s), 687 (squash, 96 s), 685 (squash, 36 s), 684 (two-parent merge, 80 s). The three rejected equal-tree rows: 766, 764, 703 (late check).

### 3.6 Findings register

| # | Finding | Evidence |
|---|---|---|
| F1 | `ci-required.head_sha` is the approved head, not the tested content. The PR run tests `refs/pull/N/merge` (tree of `merge(base_at_run, head)`); the check-run API does not expose that commit or tree. | MEASURED PR 760 log/API/git; `exact-head-gate.mjs:26`; CODE-READ |
| F2 | The gate filters check runs by name + `head_sha` only: no app id, check suite, workflow run/path or policy digest. A PR's `pull_request` run executes workflows at the merge ref (so a PR can change its own workflow file); name-only acceptance is not producer authentication. | CODE-READ `exact-head-gate.mjs:26`; `ci-test.yml:6-15`; WS G + 11 owns the trusted manifest |
| F3 | A check run that exists now can have completed after the merge. 3 of 70 merged PRs were merged before their `ci-required` success completed (766 −1280 s, 764 −1077 s, 703 −258 s). | MEASURED run metadata + check-run `completed_at` vs PR `merged_at` |
| F4 | Evidence does not survive landing: 1 of 70 landed commits has `ci-required` (PR 703, its head == landed, check late); `ci-test.yml` has no push trigger. | MEASURED check runs on 70 landed SHAs |
| F5 | `tree(squash) == tree(head)` holds for 4 of 56 squashes; `merge-tree(landing parent, head) == landed tree` holds 56 of 56. A head-tree-equality rule is both wrong and would reject almost everything. | MEASURED local git trees over 70 |
| F6 | Tested tree == landed tree for 8 of 63; all 8 had base unmoved, 0 of 55 base-moved PRs matched; with the ordering rule only 5 of 63 remain. | MEASURED run-log tested SHA + git objects |
| F7 | `run.pull_requests` is `[]` for the PR workflow run; `check_run` carries no tested tree/base; the tested merge SHA is recoverable from GitHub-stored job logs (`Uses: …@refs/pull/N/merge (<sha>)`, `HEAD is now at …`) and the synthetic commit is still served by the git data API after the merge ref is deleted. | MEASURED PR 760; 63/63 logs carried the `Uses:` line |
| F8 | 7 of 70 merged PRs have no `ci-required` at all; every one of those heads carries a skip token (6 two-parent merges, 1 squash). They were merged outside the wrapper's gate. | MEASURED head commit messages + commit check-runs |
| F9 | Local CI publishes commit statuses (`kiorly-local-ci/<class>`, `kiorly-local-ci/required`), not checks; the gate never reads them. A reuse verifier must keep `/statuses` and `/check-runs` distinct and reject statuses as required-check evidence. | CODE-READ `scripts/local-ci/lib/reporter.mjs:1-45` |

---

## 4. Evidence reuse design (PROPOSED, NOT BUILT)

### 4.1 Terms

- `H` — PR head commit: what reviews approve and the `ci-required` check run's `head_sha`.
- `B_run` — first parent of the synthetic merge commit; base tip when the PR run's ref was built.
- `M_run` — synthetic merge commit `refs/pull/N/merge` that the PR run checked out; parents `[B_run, H]`; `T_tested = tree(M_run)`.
- `P` — first parent of the landed commit `L` on `main` (the landing base).
- `T_landed = tree(L)`.
- `T_merge(P, H)` — `git merge-tree --write-tree P H` tree.
- `decided_at` — PR `merged_at` (the instant at which evidence must already have existed). `L` must be reachable from the trusted base ref snapshot.
- **Eligible** — the evidence record proves `T_tested == T_landed`, the check was authentic and completed no later than `decided_at`, and the landing was exactly a 3-way application of `H` onto `P`.

**Relations to sibling workstreams.** WS G + 11 defines the trusted policy boundary and the expected-check manifest: which required check names count, which workflow paths/blobs are trusted, and the policy digest. This design **consumes** `expected_check_manifest_digest` and the manifest's trusted workflow pins; it does not choose them. WS A + 3 qualifies candidate heads before merge on base SHA, tree hash and stale evidence; this design is the post-landing transfer and shares the vocabulary `tested_tree_sha`, `landed_tree_sha`, `base_moved`, `stale = evidence tree != target tree`.

### 4.2 Binding fields — `kiorly.evidence-reuse.v1`

A reuse record is a **derived audit record** (`kind: "derived-audit-record"`, `is_check: false`). It is never posted as a check run or commit status. Every field below is required; a missing or malformed field is a rejection, never a default.

| Group | Field | Type / source | Why it must be bound |
|---|---|---|---|
| Identity | `schema` | `"kiorly.evidence-reuse.v1"` | versioned; unknown schema → reject |
| Identity | `repo.full_name`, `repo.id` | GitHub repo (numeric id) | PR numbers repeat across repositories (same rule as review records requiring `review-repo`) |
| Identity | `pull_request.number` | integer | ties to the landing PR |
| Candidate head | `head_sha` (H) | 40-hex commit; PR `head.sha`; equals check `head_sha` and `review-head` records | the approved/reviewed identity; review records stay bound to this exact SHA — reuse never transfers approvals |
| Candidate head | `head_tree_sha` | `git rev-parse H^{tree}` | context only: `H`'s tree is **not** the tested tree in 27 of 63 PRs; never use it for equivalence |
| Check | `check.name` | expected required check name from the manifest (`ci-required`) | only the manifest's checks count |
| Check | `check.check_run_id`, `check.check_suite_id` | GitHub check-run object | pin the exact run; reviewed as an index, re-derived at verification |
| Check | `check.app_id` = 15368, `check.app_slug` = `github-actions` | check-run object `.app` | GitHub Actions is the only app allowed to be the producer; another app's same-named check is rejected |
| Check | `check.status` = `completed`, `check.conclusion` = `success`, `check.started_at`, `check.completed_at` | check-run object | only completed success; timestamps feed the ordering proof |
| Workflow run | `workflow.run_id`, `workflow.run_attempt`, `workflow.workflow_id`, `workflow.path`, `workflow.event`, `workflow.conclusion`, `workflow.created_at` | `actions/runs/<id>` via `check_suite_id` / `details_url` | ties the check to a real workflow run: `event == pull_request`, `path == manifest.trusted_workflow_path`, `head_sha == H`, `check_suite_id` matches; `run_attempt` recorded so a rerun is not conflated with the original |
| Policy | `policy.expected_check_manifest_digest` (sha256), `policy.trusted_base_sha`, `policy.trusted_workflow_blob_shas` | WS G + 11 expected-check manifest on the trusted base | the trust anchor: check names and the workflow definition at the tested tree must match the manifest; without it the record has no producer authentication |
| Tested content | `tested.ref` = `refs/pull/<N>/merge` | constant | names what was checked out |
| Tested content | `tested.commit_sha` (M_run) | 40-hex; from the run's own `Uses: …@refs/pull/N/merge (<sha>)` line + the `ci-required` job log `git log -1 --format=%H` output; also the commit the git data API serves | without it there is no tested object |
| Tested content | `tested.tree_sha` (T_tested) | tree of `M_run` from git data API `git/commits/<M_run>` (or local git object) | the bytes that were tested |
| Tested content | `tested.parent_shas` = `[B_run, H]` | `M_run` parents | must be exactly two, second == H; `B_run` is the tested base |
| Tested content | `tested.tree_source` | `git-object-api` \| `run-log-merge-message` | provenance of the tree read (7 of 63 used the fallback) |
| Landing | `landed.method` | `fast-forward` (L == H) \| `single-parent` (squash/rebase: one parent P, L != H) \| `two-parent-merge` (parents == [P, H]) | different objects, same content proof |
| Landing | `landed.commit_sha` (L) | PR `merge_commit_sha`; must be reachable from the trusted base ref snapshot | the commit that actually landed |
| Landing | `landed.tree_sha` (T_landed) | `git rev-parse L^{tree}` | the content that now counts as tested |
| Landing | `landed.parent_shas` (`[P]` or `[P, H]`) | git parents | landing base and merge shape |
| Landing | `landed.merged_at` (`decided_at`) | PR `merged_at` | evidence ordering cutoff |
| Proof | `proof.merge_tree_sha` = T_merge(P,H) | `git merge-tree --write-tree P H` | proves the landed tree is exactly head's changes applied to the landing base |
| Proof | `proof.tested_equals_landed` | bool: T_tested == T_landed | the transfer predicate |
| Proof | `proof.merge_equals_landed` | bool: T_merge(P,H) == T_landed | rejects a hand-edited squash / hidden landing edit |
| Proof | `proof.merge_equals_tested` | bool: T_merge(B_run,H) == T_tested | certifies the synthetic merge commit is the two-parent merge of its parents |
| Proof | `proof.base_at_run` (B_run), `proof.landing_parent` (P), `proof.base_moved` | bool B_run != P | diagnostics; equality is by content, not by base identity (0 base-moved cases matched in the 63) |
| Proof | `proof.verdict`, `proof.reason_codes`, `proof.verified_at`, `proof.verifier_version`, `proof.git_version` | enum + strings | `REUSABLE` only when every check passes; otherwise `NOT_REUSABLE` with machine-readable reasons (`STALE_TREE`, `LATE_CHECK`, `MISSING_CHECK`, `PRODUCER_MISMATCH`, `POLICY_MISSING`, `UNVERIFIABLE`, ...) |
| Record | `record.digest` | sha256 of canonical JSON of the above (sans digest) | index integrity; not a signature, not a trust anchor on its own |
| Record | `record.derived` = true, `record.is_check` = false | constants | never to be published as a check run or status |

### 4.3 Squash-equivalence proof by tree hash

**Predicate `REUSABLE(repo, PR, L, checkRun)` — all clauses must hold, evaluated fail-closed at verification time from GitHub API objects and git objects, never from fields stored in the PR branch:**

1. **Landing containment and shape.** `L` is reachable from the trusted base ref snapshot; its parent shape is one of:
   - `fast-forward`: `L == H`; parents = head parents; `T_landed = tree(H)`.
   - `single-parent` (squash or rebase): exactly one parent `P`, `L != H`; compute `T_merge = merge-tree(P, H)`.
   - `two-parent-merge`: parents exactly `[P, H]`; compute `T_merge = merge-tree(P, H)`.
   Any other shape → `UNVERIFIABLE`/reject.
2. **Evidence authenticity (never forged checks).** The referenced check run is a GitHub Actions check run (`app.id == 15368`) named by the expected-check manifest, on `head_sha == H`, `status completed`, `conclusion success`; its `check_suite_id` matches the workflow run obtained via `details_url`/suite, whose `event == pull_request`, `path` is the manifest's trusted workflow, `head_sha == H`, `conclusion success`; the workflow definition blobs at the tested commit match `policy.trusted_workflow_blob_shas`; `policy.expected_check_manifest_digest` equals the digest loaded from the trusted base. No manifest → `POLICY_MISSING` (audit-only; never gates). Full rejection list in 4.4.
3. **Ordering.** `workflow.created_at <= check.started_at <= check.completed_at <= decided_at` (with `decided_at = PR.merged_at`; any timestamp out of order → `UNVERIFIABLE`). Evaluate the check runs on `H` at the cutoff `decided_at`: sort `ci-required` check runs by `completed_at` with pending runs last (the same ordering as `exact-head-gate.mjs:35-38`), and require the newest one at the cutoff to be this completed success from the same workflow run. A younger non-success (failure, cancelled, skipped, neutral, pending) that existed at the cutoff blocks; missing evidence is not acceptance. A completion after `decided_at` is void (PRs 766, 764, 703 are rejected here), and a rerun after the cutoff neither validates nor invalidates the record decided at the cutoff.
4. **Tested content.** `M_run` is taken from the run's own log (`Uses: …@refs/pull/<N>/merge (<sha>)`, cross-checked against the `ci-required` job's `git log -1 --format=%H` output), the git data API object `git/commits/<M_run>` has exactly two parents `[B_run, H]`, and `T_tested = tree(M_run)`. Confirm `merge-tree(B_run, H) == T_tested` (measured 63/63; a synthetic merge commit whose tree is not the merge of its parents is rejected).
5. **Tree equivalence.**
   - `T_tested == T_landed` — the tested bytes are the landed bytes. If false → `STALE_TREE` (the evidence does not cover the landed tree; PR 760 is the worked rejection).
   - `T_merge(P, H) == T_landed` — the landed commit is exactly the 3-way merge of head into its landing parent (for two-parent merges this holds trivially when the parents are `[P, H]`; measured 63/63). If false → `LANDED_NOT_MERGE` (hidden edit in the squash).
6. **Verdict.** All clauses true → `REUSABLE`; else `NOT_REUSABLE` with reasons. Record the fields of 4.2. A record is a claim; any consumer re-derives clauses 1–5 from the live API and git objects rather than trusting a stored `verdict`.

**What each clause buys, and what it does not.**
- Clause 5's `T_tested == T_landed` is the whole reuse proof: tests observe the checked-out tree. `T_merge(P,H) == T_landed` guards the landing operation, not the tests. `head_tree_sha` is deliberately not part of the proof: 27 of 63 tested trees differ from the head tree; using head tree equality would be wrong both ways.
- The proof is by content, not by `B_run == P`: if the base moved but the three trees still coincide, reuse is sound. Measured: 0 of 55 base-moved PRs coincided, so in this window eligibility was exactly the base-unmoved cases.
- It does **not** establish test quality, hermeticity, absence of flakiness, runner image identity, external-service state or that the tests were not skipped by the PR's own workflow — the last is clause 2's manifest job. A green run is statistical evidence; reuse transfers the same statistical evidence, nothing stronger. This is why a reuse record must never be called "verified" by itself and never be promoted into a check named `ci-required`.
- It rejects, correctly, PR 760 (T_tested `c4f0b188…` != T_landed `c5a0c828…`) even though its head check was green 96 s before merge. Re-testing on the current base or a merge queue that rebuilds the merge ref on the tip and lands that exact tree is what raises the yield (F6).

### 4.4 Never forged checks — the anti-forgery rules

1. **Only GitHub-recorded check runs are evidence.** The producer must be the GitHub Actions app (`app.id 15368`, slug `github-actions`), from a workflow run whose `event`/`path`/`head_sha` and definition blob match the expected-check manifest of WS G + 11. A check run with the right name from another app, a check run from a workflow that the PR changed, a commit status (`kiorly-local-ci/*`), a PR comment, a job-summary line, a mailbox record, a release asset, an artifact uploaded by the PR, a self-reported JSON in the branch, or a local script's printout is **not** evidence.
2. **Reuse is never written as a check.** No `POST /repos/{owner}/{repo}/check-runs`, no status POST, no edit of any check run, no empty commit / re-run / dispatch performed to manufacture a green on the landed SHA. The only check writers stay GitHub Actions' own workflow runs, unchanged. A reuse record is a derived, append-only audit record that references `check.check_run_id`; it is never named `ci-required` and never sits in the check-runs API.
3. **Read from the trusted base and from authoritative objects.** Check runs, workflow runs and git objects come from the GitHub API for the pinned repo; trees are computed locally from fetched git objects with `git merge-tree --write-tree` / `git rev-parse`. Records are read from an append-only ledger/branch (Phase C pattern: append-only, never edit, corrective events only) — never from the PR branch. Mailbox review records remain bound to `review-head == H` on `origin/main`; the reuse record does not transfer reviews to another head or PR.
4. **Fail closed.** Missing field, unknown schema, API error/rate limit, missing git object, unknown app, unknown workflow path, missing manifest, pending/neutral/skipped/cancelled/failed check, timestamps out of order, or any parse ambiguity → `NOT_REUSABLE` with a reason code. "Could not verify" is never success.
5. **Time is part of the proof.** `completed_at <= decided_at`; the evidence snapshot is evaluated at the merge cutoff. A check that completes after the merge (measured 766, 764, 703) must remain void forever; a later rerun does not retroactively validate the landing. Conversely a rerun after the cutoff does not invalidate a record already decided at the cutoff; it is a new record for a new decision only.
6. **No downgrade of existing gates.** `exact-head-gate.mjs` remains the pre-merge head gate with all its present refusals (skipped/neutral/cancelled/pending/missing/wrong sha/skip token); `safe-merge.sh` gains no path that skips it. Evidence reuse is additive: for audit first, later (after separate risk-3 review) a consumer may cite a `REUSABLE` record, but nothing in this design lets any workflow skip the required checks at landing.

### 4.5 Verdict / decision table

| Situation (measured or fixture) | Clause that fails | Verdict |
|---|---|---|
| Landed tree differs from tested tree because the base moved (PR 760) | 5 `T_tested != T_landed` | `NOT_REUSABLE: STALE_TREE` |
| Equal trees, but `ci-required` completed after `merged_at` (766, 764, 703) | 3 ordering | `NOT_REUSABLE: LATE_CHECK` |
| Skip-token head, no check (770, 769, 767, 765, 763, 714, 686) | 2 missing check | `NOT_REUSABLE: MISSING_CHECK` |
| Pending / skipped / neutral / cancelled / failed check | 2 | `NOT_REUSABLE` |
| Check run from another app; run path not trusted; event not `pull_request`; run head != H | 2 | `NOT_REUSABLE: PRODUCER_MISMATCH` |
| Manifest absent or digest mismatch | 2 | `NOT_REUSABLE: POLICY_MISSING / POLICY_MISMATCH` |
| Squash carries an edit not in `merge-tree(P,H)` | 5 | `NOT_REUSABLE: LANDED_NOT_MERGE` |
| Two-parent merge whose second parent != H | 1 | `NOT_REUSABLE: UNSUPPORTED_SHAPE` |
| Commit status `kiorly-local-ci/required` success on H | 2 | `NOT_REUSABLE: NOT_A_CHECK_RUN` |
| GitHub API error / object missing / parse ambiguity | 2 or 4 | `NOT_REUSABLE: UNVERIFIABLE` |
| Base unmoved, tested tree == landed tree, success completed before merge (701, 696, 687, 685, 684) | none | `REUSABLE` (candidate record only) |

---

## 5. What this would mean in practice (honest yield)

- **Today:** 5 of the 63 evidence-carrying merged PRs (7.9%) would produce a `REUSABLE` record; 58 would not: 55 because the landed tree is a different tree from the tested one (the base moved between the run and the merge), and 3 more because the green check completed after the merge. The other 7 of the 70 never had a `ci-required` at all (skip-token heads).
- **What it proves where it holds:** the exact bytes now on `main` are the bytes the full required suite ran on, without re-running anything. This is the missing link for a future "main tip / deploy SHA was tested" assertion and for any cross-run promotion; it does not, by itself, save runner minutes, and no saving is claimed here.
- **What would raise the yield (not in scope, for the coordinator):** a merge queue or "wait until the tested merge ref is built on the base that will be the landing parent" rule. The data are unambiguous: every eligible PR had `base_at_run == landing parent`; 0 of 55 base-moved PRs matched trees. WS A + 3 candidate qualification and merge-train/queue work (other lanes) are where that lever lives.
- **Not claimed:** no measured speed-up, no measured cost saving, no claim that flaky tests become deterministic, no claim that a green run is proof of correctness.

---

## 6. Where the design extends existing tooling (PROPOSED; no code changed here)

| Step | File / mechanism | Proposed additive change | Risk |
|---|---|---|---|
| 1. Emit structured acceptance | `scripts/ci/exact-head-gate.mjs` | Keep the pure verdict and default output unchanged; add a structured acceptance record (check run id, check suite id, app id, workflow run id, run attempt, workflow path/id, head sha, head tree, completed_at) and the producer-binding checks from 4.4 clause 2 (app id 15368; suite→run path/event/head; expected manifest digest). `safe-merge.sh`'s existing `exact-head-gate OK … <sha>` capture stays as is. | risk 3 (gate logic); needs two-reviewer record bound to SHA; coordinate with WS G + 11 (manifest) |
| 2. Capture the tested merge ref | trusted workflow run (manifest-controlled; not edited here) | If log parsing proves brittle, have the manifest-pinned `ci-required` job emit `tested_commit_sha`/`tested_tree_sha` as job outputs or an artifact; the verifier still cross-checks the GitHub log and the git-data-API parents/tree, and the artifact is never the sole proof. | workflow edit → risk 3 two-reviewer record bound to the SHA |
| 3. New pure verifier | NEW `scripts/ci/evidence-reuse-lib.mjs` + CLI `scripts/ci/evidence-reuse.mjs`; tests `scripts/ci/evidence-reuse.test.mjs` | Pure functions: landing-shape detection, proof predicate, verdict/reason codes; CLI reads check runs, run logs, git objects; prints/writes a `kiorly.evidence-reuse.v1` derived record. Fail closed on every I/O error. No check-run/status writes anywhere. | risk 3 code PR; ci-required runs on it; two reviewers |
| 4. Observer after merge | `scripts/ci/safe-merge.sh` (after the `gh pr merge` at l.90) + `safe-merge-lib.mjs` | Resolve the landed SHA (`gh pr view --json mergeCommit`), call the verifier with the acceptance record, print/append the derived record. Phase 2 is **observer only**: a `NOT_REUSABLE` result is reported, never turned into a merge failure (the merge is already done). Rollback: stop calling it. | risk 3; two reviewers |
| 5. Append-only store | existing Phase C-style ledger branch pattern (do not write into `phase-c-ledger`) or the existing report pipeline | One append-only JSONL event per landed PR: `evidence-reuse` records with the fields of 4.2; never edit, corrective events only. Not a new always-on service. | low; owner/coordinator choice |
| 6. Consumer (phase 3, separate decision) | main record / `deploy-aws.yml` (`ci_test` job) / any promotion rule | Only after the manifest exists and a measured window shows the proof holds for the agreed cases: a consumer may cite the `REUSABLE` record for the landed SHA instead of re-running the same suite. Its own check/status, if one is required, must come from a manifest-controlled workflow with explicit provenance — never from this record directly. | risk 4 policy; founder/coordinator decision |

**Unchanged:** `scripts/ci/ci-required-aggregate.mjs` and the CI suite; review records and their exact-head binding; branch protection (none); Marketplace `.github/ci/aggregate.sh` (a reuse record sits beside the aggregate verdict, never replaces it; the same binding fields apply per its own manifest if Marketplace adopts this); `apps/api/scripts/ownership-registry.mjs` (code ownership, not evidence); Phase C ledger events and counters.

**Interfaces consumed from other workstreams (not built by this one):**
- From WS G + 11: `expected_check_manifest_digest`, trusted workflow path(s) and blob SHA pins for the tested tree, the required check names. Without this the verifier can only issue `POLICY_MISSING` (audit signal).
- From WS A + 3: the accepted candidate record (base SHA, tree hash, stale-evidence rule) at the pre-merge boundary, so the acceptance record in step 1 can carry the same `base_at_run`/`tested_tree_sha` values the candidate was qualified on.

**Acceptance / negative fixtures to build first (PROPOSED, none run here):** fixture git repos with synthetic trees + fake GitHub API fixtures: positive equal-tree case; PR 760-style stale tree (tested `c4f0b188…` vs landed `c5a0c828…`); PR 766/764/703 late check; skip-token head no check; pending/skipped/neutral/cancelled/failure; check run from a non-15368 app; check suite not tied to a run; run path/event/head mismatch; workflow blob changed vs manifest; manifest missing/digest mismatch; status `kiorly-local-ci/required` success presented as evidence; hidden-edit squash (`tree(L) != merge-tree(P,H)`); two-parent merge with second parent != H; API error/object missing; stored record claims `REUSABLE` but re-derivation disagrees. Each must exit non-zero / `NOT_REUSABLE`. The five measured `REUSABLE` candidates (701, 696, 687, 685, 684) and the rejections (760, 766, 764, 703, 770, 686) make good golden rows; the two derived rows among them (687, 685) must keep their `tested_tree_source` label.

**Rollout and rollback:** Phase 1 (this document) — read-only design, measured candidates, no behaviour change. Phase 2 — implement verifier + tests, wire as post-merge observer, collect a measured window of verdicts and reason counts; any code/workflow change carries a risk-3 two-reviewer record bound to its head SHA. Phase 3 — only after WS G + 11 manifest exists and the measured window is reviewed by the coordinator/founder: allow consumers to cite the record; separate decision for any skip of re-runs. Rollback at every phase is simply to ignore/stop emitting derived records; no check, branch protection, workflow or gate state is modified by them. No deploy, no flag, no spend, no production action is involved.

---

## 7. Limits and what this document is not

- **Not an implementation, not a review record, not a gate change.** No script, workflow, setting or branch protection was edited; no risk-3 record is implied by this doc.
- **Not a proof of test adequacy.** Tree equality proves the same bytes ran; it cannot prove the suite covers the change, that the test environment is reproducible, or that a green run will stay green. Flaky tests remain flaky; a reused run is one sample, not a guarantee.
- **Not a forgery finding.** F2/F9 are gaps in what the gate filters; no exploit was attempted and none is claimed. The trust anchor for producer authenticity is WS G + 11's expected-check manifest; until it exists, reuse is an audit signal only.
- **Not a savings claim.** The only number is 5 of 63 PRs (and 8 of 63 before the ordering rule) where the proof's content predicate holds. No wall-time, runner-minute, queue or cost change was measured because nothing was implemented or run.
- **Small, recent sample.** 70 merged PRs from one day (80% squash, 20% two-parent merge; the 70 are the most recently updated merged PRs, not a random sample); counts will move as more PRs merge. Seven tested trees were derived after API rate limiting (labelled in the evidence JSON).
- **Marketplace was read for prior art only** (`.github/ci/aggregate.sh`, `.github/ci/phase-c/*`, `Docs/CI_PHASE_C_RECORDER.md`); no Marketplace file or ledger is claimed or changed.

---

## 8. Questions for the reviewer (Kimi)

1. Is `merge-tree(P,H) == T_landed` plus `T_tested == T_landed` the right minimal content proof, or would you also require the head diff (`git diff P...H`/patch-id) to match the landed diff? The tree proof is strictly stronger on content (it covers all tracked paths and modes); measured 56/56 squashes and 8/8 two-parent merges.
2. Do you accept content equality when the base moved (trees coincide) or require `B_run == P` as an extra rule? Data: 0 of 55 base-moved PRs coincided; recommending content equality only, with `base_moved` recorded.
3. Should the verifier pin the exact `check_run_id` the gate accepted, or re-derive the newest `ci-required` at the `decided_at` cutoff? Recommending: record the id as an index, re-derive at cutoff (so a rerun after the cutoff cannot rewrite history, and a later completion cannot validate a merge).
4. Is parsing the GitHub-stored job log (`Uses: …@refs/pull/N/merge (<sha>)` and the `ci-required` job's `git log -1 --format=%H` output) acceptable as the source of `M_run`, with the git-data-API tree/parents as the authoritative object? Or should WS G + 11 add a manifest-pinned job output for `tested_tree_sha` first? (7 of 63 rows already needed a log-message fallback for the tree because of API rate limiting.)
5. Do you agree with the sequencing: verifier + observer only, no consumer skip and no check/status synthesis until the expected-check manifest exists and a measured window is reviewed? And who owns the append-only record store (existing Phase C pattern vs a report file)?
6. For two-parent merge commits (20% of the window), do you accept the same proof with `parents == [P, H]`, or should the wrapper prefer/force squash so there is one landing shape? (The measured anomalies 766/764 were two-parent merges outside the wrapper.)

---

## 9. Evidence index

- `_docs/ci-cd/V223_WORKSTREAM_B_EVIDENCE_REUSE_EVIDENCE_2026-12-27.json`:
  - `landed_shape_70.per_pr` — 70 rows: kind, head/landed SHAs and trees, parents, head-tree==landed-tree, merge-tree==landed-tree, check names found on head and landed.
  - `summary_70`, `summary_63` — the counts quoted in section 3.
  - `tested_tree_63.per_pr` — 63 rows: tested merge SHA/tree/source, base at run, landing parent, head tree, landed tree, three equalities, `ci_required.completed_at`, `merged_at`, `merge_after_ci_seconds`, eligibility flags.
  - `ordering_anomalies` — PRs 766, 764, 703 with run metadata and timestamps.
  - `pr760_example` — check run 160677142947, run 51966917387 metadata, run-log excerpt lines, tested merge commit `a7400be…` (tree `c4f0b188…`, parents `[f8bd0dd1…, 3d5e9526…]`), landed squash `a4c6c226…` (tree `c5a0c828…`, parent `f8ff1834…`), computed merges.
  - `code_read_anchors` — the `file:line` anchors used above.
  - `limitations` — the list in section 1.
- No files outside this docs PR were modified; no check run, status, workflow or branch-protection state was written.
