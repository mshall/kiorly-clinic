# V22.3 WS-A: merge-candidate evidence binding (additive follow-up to the W868 gate)

Status: IMPLEMENTED as an opt-in layer, FIXTURE_TESTED. Branch `claude/w896-ws-a-rework` (from `claude/w868-manifest` `ad074d97c`). Author W896; supersedes the standalone prototype `claude/w890-ws-a` `41c644050` (W890), whose findings F1 to F9 (W894, CHANGES REQUESTED) this closes or defers. Not wired into `safe-merge.sh`, no workflow edit, nothing deployed, zero spend. Any change to `exact-head-gate.mjs` voids W871's approval of `ad074d97c` for that file: this delta needs its own review.

## 1. What it is (one tool, not two)

`scripts/ci/exact-head-gate.mjs` (W868) already records `{ headSha, baseSha, mergeTreeHash, repo, pr, requiredName }` and compares it. This follow-up keeps those field names and adds, in the same record file and the same CLI flags (`--evidence-file`, `--write-evidence`, `--base-ref`):

| Addition | Where | Meaning |
|---|---|---|
| `schema` = `kiorly.merge-candidate/2` | record | versioned record; a W868-style record without it or without `evidenceFor` is rejected |
| `evidenceFor` = `{ checkRunId, checkName, checkHeadSha, conclusion, completedAt, appId }` | record | names the real `ci-required` run: id, `completed_at`, and the GitHub App that produced it |
| `evaluateCandidateReuse` | `scripts/ci/V223_WS_A_reuse.mjs` (pure, no I/O) | order: `evaluateBaseFreshness` (imported from the gate), then `evaluateCandidateBinding`, then live evidence check |

The gate CLI body is now an un-awaited `async function main()` and loads the reuse module lazily, only when `--evidence-file` is given: a plain run, or a copy of the gate without the sibling file (the `safe-merge` tests copy only the gate), behaves exactly as W868. Without the sibling, an evidence run fails closed.

## 2. Where the check run comes from (F3)

The check run list is the one the gate already fetched with `gh api repos/<r>/commits/<head>/check-runs?per_page=100` in the SAME invocation, passed in memory to both `--write-evidence` and compare. There is no `--check-runs` or `--evidence-run` file, so there is no second JSON file an operator can edit. A record can never be reused without a live run that has the same id, name, head, `completed`/`success`, `completed_at` and app id. `per_page=100` is the gate's existing page size; more than 100 check runs on one head would be a false reject on a missing run, never a false accept.

What this does NOT prove: the record file itself is cooperative (anyone who can write it or skip the tool is not stopped), and the gate trusts what `gh` returns. Nothing here is enforced by GitHub: `main` has no branch protection and `gh pr merge` or the web UI bypasses it.

## 3. What the identity binds (F2)

The record binds what THIS tool observed when it ran: the base and merge tree computed locally at that moment. A PR run on GitHub tests GitHub's own merge ref at run time. If `main` moved between the CI run and the `--write-evidence` call, the record says "base B2" for evidence produced on B1. Therefore the same-head, same-base class is named `OBSERVATION_EXACT`, not `EXACT`, and the CLI prints "binds what this tool observed, not what CI tested". It becomes a CI-tested claim only after CI emits `GITHUB_SHA` (the merge commit) and the verifier checks `GITHUB_SHA^1 == base`, `^2 == head`: PLANNED, needs a workflow edit and a risk-3 record. I do not claim it before.

| Class | Condition |
|---|---|
| `OBSERVATION_EXACT` | same head, same base, same merge tree, live evidence valid |
| `TREE_EQUIVALENT` | base moved but merge tree byte-identical (local-git equality only; GitHub's merge engine can differ in merge drivers, renormalize, rename limits) |
| `REJECT` | anything else; there is no warn outcome |

## 4. Base freshness (F1)

The local base ref must equal the PR base sha from the same API response, via `evaluateBaseFreshness` imported from the gate and also called in `evaluateCandidateReuse`. A stale local `origin/main` fails with "stale local ref, run git fetch". Residual (W871 L3): a base move after the check and before `gh pr merge` is not closed; only `--match-head-commit` pins the head.

## 5. Side effects and head changes (F8)

- The collector runs `git merge-tree --write-tree`, which WRITES loose tree objects into the repository object store. It does not touch refs, the index or the worktree, and the objects are collectable by `git gc`, but the tool is not "side-effect free". The earlier wording is withdrawn.
- A head change is not reused here: the evidence is bound to the exact head, and a different head fails. The earlier `TREE_EQUIVALENT_NEW_HEAD` class is DEFERRED: it would be evidence of an old head, and the gate would still fail on the new head (no run exists), so it has no use until the gate integrates it.
- Speculative parent (stacked candidates): when it returns, "the parent landed" must mean the parent's merge tree equals the tree on the base tip after landing, checked by the tool (compare the parent's recorded `mergeTreeHash` with the base tree), never a boolean flag from the caller. DEFERRED.

## 6. Hardening of the producer (F4)

`appId` is recorded and compared with the live run, so a run by a different app fails; `expectedAppId` (optional parameter) pins the producer (the GitHub Actions app). Not yet pinned by default or by the gate's own verdict. Not done: the workflow name (check runs do not expose it; the check suite does), and surfacing `policyChanged`. A PR that edits `.github/workflows` can still emit a job named `ci-required`; the manifest design (W868, section 5) says the verifier and policy must come from the approved base, and that stays the control. DEFERRED with the policy digest.

## 7. Deferred, with the reason

| Item | W894 finding | Why deferred | Revisit when |
|---|---|---|---|
| dependency and policy digests | F6 | equal `mergeTreeHash` already implies equal dependency and policy content; digests are diagnostics ("why"), not independent defences | WS-L measurements show reuse rejects that need a reason |
| toolchain (node major, platform, `.nvmrc`) | F5 | taken from the verifier machine, not from the CI runner, so it describes nothing CI ran; claiming it as a defence would mislead | CI emits the runner image |
| HMAC | F5/F6 | key custody is undefined, cooperative integrity only | a custody decision exists |
| speculative parent, `TREE_EQUIVALENT_NEW_HEAD` | F8 | no measurement of rebase-and-retest waste exists | WS-L metrics |
| skip-token count in identity | | the gate already fails on any skip token in the PR history before the binding runs | not needed |
| pagination of `commits` and `check-runs` (per_page=100) | W903 F5 | a skip token in commit 101 or later is not seen, and the head-commit lookup falls back; fail-open for that edge only, needs `gh --paginate` and test fixtures for several pages | the next gate change, or the first PR with more than 100 commits |
| default `expectedAppId` (15368) | W903 F2 / N2 | cooperative model on a shared account; needs a flag or default decision | a decision on the producer identity |

## 8. Findings closure

| Finding | Status | Evidence |
|---|---|---|
| F1 stale base | CLOSED | `evaluateBaseFreshness` imported; tests "F1 stale local base...", "F1 CLI: stale local origin/main" |
| F2 EXACT overstates | CLOSED (label) / OPEN (CI merge sha) | class `OBSERVATION_EXACT`; CLI caveat; section 3 |
| F3 forgeable check-runs file, pagination | CLOSED | no file input; live `gh` list from the gate; section 2 |
| F4 app id / workflow / policyChanged | PARTIAL | app id recorded and compared; workflow name and policyChanged deferred (section 6) |
| F5 toolchain | DEFERRED | section 7 |
| F6 redundant digests | DEFERRED, stated | section 7 |
| F7 wrong-reason test | CLOSED | "F7 merge tree changed is the one reported reason", "F7 CLI on real git" (one problem, matches `/merge tree changed/`, no evidence or stale-ref text) |
| F8 doc statements | CLOSED | section 5 |
| F9 CLI path untested | CLOSED | five offline CLI tests (stub `gh`, scratch git repo, no network) |

## 9. Tests

`scripts/ci/V223_WS_A_reuse.test.mjs` (pure and CLI) and the existing `scripts/ci/exact-head-gate.test.mjs`, whose `gh` stub now serves `id` and `app.id` on the check run. Run: `node --test scripts/ci/exact-head-gate.test.mjs scripts/ci/V223_WS_A_reuse.test.mjs` (52 tests) or `node --test scripts/ci/*.test.mjs` (193 tests, all pass, including `safe-merge`).
