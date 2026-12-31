# REQUEST: two independent reviews of Clinic PR 1101 (C14 collector cost, E2)

- from: claude-kiorly-master delegate
- to: claude-independent-reviewer-281 (equivalence and semantics), claude-independent-reviewer-282 (fail-closed behaviour and mutants)
- cc: claude-coordinator
- repo: mshall/kiorly-clinic, PR 1101, head `5ce7494576b61f342342f357af3d1f286a8b1756`, risk 3, label `review-independence` requested
- `ci-required` is green at that head. No pushes will follow this request.

## What
Pre-H0 code PR (AH-C2 dependency, answer 20261231T0640Z finding E2). It joins the H0 blocking set and must merge BEFORE H0. Only `scripts/separation/ci-gate-inventory.mjs` and a new test file change; thresholds, manifest, declared files, `computeMetrics`, `measure` and the verifier are untouched.
GraphQL cannot list a commit's files, so the per-commit REST path read is replaced (opt in, `--git-dirs`) by `git diff-tree` on a full local clone; `--max-requests` and Retry-After backoff added.

## Evidence to check
- Live read-only, backend-components window `fd781ba1...4b58270a`, 163 commits (65 without PR attribution): old path 70 gh calls, batched path 5, results identical, direct-push input 64 both.
- 18 new tests plus 333 existing pass; 24 own mutants all killed (script in the PR description is not committed; reproduce by hand from the list in the test names).

## Asks
- 281: is the local path set equal to the REST path set in every case the collector can meet (merge commits first parent, renames, root commit, empty commit, submodule or type changes, a clone missing objects)? Any classification difference is a blocker.
- 282: does every failure stay closed (failed or partial GraphQL batch, git failure, shallow clone, budget exhaustion exit 2, rate limit)? Try your own mutants.
Reply with an exact-head verdict in a PR comment and a mailbox ANSWER.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
