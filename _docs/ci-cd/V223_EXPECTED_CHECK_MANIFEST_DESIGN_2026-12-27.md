# V22.3 WS-G+11 / WS-A+3: trusted expected-check manifest, false-green fixtures, candidate binding

Status: DESIGN (sections 1-6, 8) plus one small BUILT piece (section 7: candidate binding in `scripts/ci/exact-head-gate.mjs`, unit tested). Nothing here is deployed, nothing changes `ci.yml`, no new service, zero spend. Any workflow edit needs a risk-3 two-reviewer record bound to the SHA (STEER rule). Reviewer: Kimi (adversarial) for G+11, DeepSeek for A+3.

Evidence read (read-only): marketplace `.github/workflows/ci.yml` (job `ci-required`, lines ~785-806), `.github/ci/aggregate.sh`, `test-aggregate.sh`, `two-service-verdict.sh`; Clinic `scripts/ci/exact-head-gate.mjs`, `ci-required-aggregate.mjs`; W864 ANSWER on PR 594 (flake in two-service shard 10, `ci-required` green at 13:25:49Z, `two-service` aggregate failed at 13:26:00Z).

## 1. What is wrong today (MEASURED from the files above)

| # | Gap | Where |
|---|---|---|
| G1 | `two-service` aggregate is not in `ci-required.needs`, so a selected failing two-service never fails the merge signal | `ci.yml` `ci-required.needs` |
| G2 | The expected set of checks lives in the same PR that is being judged: `needs`, `ALWAYS`, `SELECTABLE`, `aggregate.sh`, `changed-zones.mjs` and `test-aggregate.sh` are all read from the PR's own checkout (event `pull_request` runs the PR's workflow file) | `ci.yml`, `ci-required` checkout |
| G3 | The selector decides what is "legitimately skipped" and is itself PR-controlled; a PR that edits it can classify itself as docs-only | `changed-zones.mjs`, step `id: f` |
| G4 | `aggregate.sh` accepts any `result` string it does not know as a fail only by accident (`!= success`), and a job absent from `needs` is only caught if it is also in `ALWAYS`/`SELECTABLE` | `aggregate.sh` |
| G5 | No candidate binding: green says "this head" but not "this head on this base"; main has no branch protection (W864: `branches/main/protection` = 404) so `ci-required` is the only signal and is checked only by the cooperative local gate | `exact-head-gate.mjs`, `safe-merge.sh` |

## 2. The expected-check manifest

One committed file, `.github/ci/expected-checks.json` (marketplace) and `scripts/ci/expected-checks.json` (Clinic), schema `kiorly.expected-checks/1`:

```json
{
  "schema": "kiorly.expected-checks/1",
  "policyVersion": 7,
  "requiredAggregate": "ci-required",
  "always": ["gate", "secrets", "api", "static", "changes", "workspaces", "security-edge", "boot-check", "two-service"],
  "selectable": {
    "api-integration": { "selector": "integration" },
    "mobile": { "selector": "mobile" },
    "web-apps": { "selector": "web" },
    "playwright-hermetic": { "selector": "playwright" },
    "site-audit": { "selector": "site_audit" }
  },
  "exclusions": [
    { "check": "api-integration", "when": "scope=docs-only", "reason": "no code path changed; classifier output 'integration=false' recomputed from the base policy", "approvedBy": "<review record id>" }
  ],
  "unknownConclusion": "fail",
  "protectedPaths": [".github/workflows/**", ".github/ci/**", "scripts/ci/**", ".github/ci/expected-checks.json"]
}
```

Fields: **checks that must run** = `always` plus every `selectable` job whose selector is true; **legit exclusions** = each needs a named `reason` and the review record that approved it, and applies only for the selector value recomputed by the trusted evaluator (section 3), never for a value the PR job reports about itself; **policy version** = integer bumped on every edit, copied into the aggregate output and into the evidence record; **exact candidate** = `headSha`, `baseSha`, `mergeTreeHash` (section 7). `two-service` sits in `always` because its own aggregate job already encodes "unselected = skipped shards = pass" (`two-service-verdict.sh`), so it is always-on at the aggregate level.

## 3. How the aggregate rejects bad states

The evaluator is `aggregate.sh` extended (or a small `expected-check-verdict.mjs` next to it), driven by the manifest from the trusted base (section 5), and fed `needs` plus the recomputed selector outputs. Every row is a fail unless stated.

| State | Rule |
|---|---|
| missing | an `always` or selected-selectable name is absent from `needs` (today: caught only if listed in `ALWAYS`; new: the name set is compared both ways) |
| skipped unexpectedly | `skipped` is accepted only for a selectable job whose selector is `false` as recomputed by the trusted classifier, and for `two-service` shards by the existing verdict script; skipped because an upstream job broke is a fail |
| unexpected presence | a job in `needs` that is neither in the manifest nor ignored explicitly (a new required-looking job or a renamed one) fails: the manifest must be updated by an approved change first |
| stale | a check run whose `head_sha` differs from the candidate head, or evidence whose `baseSha`/`mergeTreeHash` changed with a different tree, fails (exact-head-gate, section 7) |
| wrong candidate | check runs on another sha, another PR, or a record bound to another head fail |
| unknown conclusion | anything other than `success` (and the allowed `skipped`) fails: `neutral`, `stale`, `action_required`, `timed_out`, `cancelled`, `failure`, empty, a value never seen before. The exact-head-gate already uses this polarity |
| policy version | the aggregate prints `policyVersion` and the base SHA the policy was read from; a record carrying a different version than the policy at the base is stale |

## 4. Adding `two-service` to `ci-required` (order matters)

1. **Flake first** (WS-I+14, Claude worker): drain in-flight port handlers and quiesce the provider refresh in `growth-market-zy-ssr.int.spec.ts` `afterAll` before `close()`; acceptance = shard 10 green N consecutive local runs with `--detectOpenHandles` (N recorded). Not done here.
2. **Then the gate** (one risk-3 PR, two reviewers): add `two-service` to `ci-required.needs` and to `ALWAYS`; add `test-aggregate.sh` cases (failure, cancelled, missing, skipped-while-selected all fail; success passes; unselected + skipped passes). Keep `two-service-verdict.sh` semantics unchanged.
3. Promoting before step 1 would make `ci-required` flaky (W864 section 5), so this PR is blocked on step 1. Status: PLANNED.

## 5. Trust boundary (stated honestly)

| Layer | What it gives | Enforced by | Limit |
|---|---|---|---|
| Policy source | the manifest, `aggregate.sh`, the selector and its tests are read from the **approved base** (`origin/main` at the candidate's base SHA), never from the PR checkout | a trusted evaluator that checks out the base: either a `pull_request_target` workflow limited to read-only token and no PR-code execution, or the local gate using `git show origin/main:<path>` | `pull_request_target` produces a check that nothing requires (no branch protection), so it is advisory on GitHub's side |
| Protected paths | a PR touching `protectedPaths` is classified code, risk 3, two reviewers, and the evaluator runs the base policy against the head diff, so editing the classifier cannot lower its own bar | local `safe-merge.sh` (author/reviewer record by SHA) plus the evaluator | cooperative |
| Merge | `exact-head-gate` + `safe-merge.sh` refuse unless ci-required is green on the exact head, no skip token, bound candidate | **cooperative local enforcement**: `gh pr merge` or the web UI bypasses it; `--no-verify` bypasses hooks | main has no branch protection; GitHub Free personal account, zero spend, so no server-side required checks or rulesets are available to us |
| Workflow permissions | manifest `protectedPaths` covers `permissions:` changes; evaluator rejects added `write` scopes, `pull_request_target`, or `secrets: inherit` in a PR that is not approved at risk 3 | evaluator + review record | detection happens at the local gate, not on GitHub |

Conclusion: **nothing in this design is server-enforced.** It converts PR-controlled policy into base-controlled policy and makes every bypass a deliberate, visible act (a manual merge that skips the local tool), but an agent or person with push or merge rights who skips the tools is not stopped. The only server-enforced options (branch protection, rulesets, required status checks) are an owner decision outside the zero-spend rule and are listed as such, not assumed.

## 6. Negative fixtures (each must FAIL the gate unless the column says otherwise)

Fixture ids use the form `NF-xx`. Sources of truth: manifest + trusted evaluator; unit-testable as pure functions over a `needs` JSON, a file list and a manifest; none needs a network call.

| ID | Scenario | Expected result |
|---|---|---|
| NF-01 | PR edits `changed-zones.mjs` (or `aggregate.sh`) so its own diff classifies docs-only and skips everything | evaluator runs the BASE classifier on the head file list: protected path => code, `api-integration` selected; if it was skipped => FAIL "selected and skipped"; PR also needs risk-3 two-review record |
| NF-02 | PR removes a job from `ci-required.needs` / `ALWAYS` (a required check disappears) | name-set comparison against the base manifest: FAIL "missing: <job>" |
| NF-03 | PR renames a required job (`two-service` -> `two-service-x`) | FAIL: old name missing and new name unexpected |
| NF-04 | `ci-required` shows success while a subordinate (e.g. `two-service` aggregate) failed (G1 today) | FAIL after section 4 step 2; before it, evaluator reading the manifest flags `two-service` as missing from `needs`. Fixture is PR 594's shape |
| NF-05 | aggregate hides a failed subordinate by marking it `continue-on-error` or `if: always()` with `exit 0` | the job result in `needs` must be `success`; a job-level `continue-on-error` that swallows a failure is caught by the protected-path rule on workflow edits (risk 3) and by the manifest check that `unknownConclusion=fail` |
| NF-06 | forged evidence: a record claims head H but check runs belong to head H' | FAIL "no ci-required check run on exact head" (BUILT, existing test) |
| NF-07 | stale evidence: record from before the base moved and the merge tree changed | FAIL "merge tree changed ... stale" (BUILT, new tests) |
| NF-08 | stale evidence, base moved but merge tree identical | PASS (same content merged); documented, tested |
| NF-09 | record partial, empty fields, malformed sha, two undefined values equal each other | FAIL (BUILT, new tests) |
| NF-10 | skip token in the head or any PR commit message on a code PR | FAIL (BUILT, existing tests; also `no-skip-token-on-code.sh`) |
| NF-11 | skip token on a docs-only commit | PASS for the token rule only if every touched path is docs; evaluator still requires `ci-required` on the exact head |
| NF-12 | PR changes workflow `permissions:` (adds `contents: write`, `pull-requests: write`, `id-token: write`) or switches the trigger to `pull_request_target` | protected-path change: classified code, risk 3, FAIL until the two-reviewer record bound to the head exists |
| NF-13 | unknown conclusion strings (`neutral`, `stale`, `action_required`, `weird`, empty) on any manifest check | FAIL |
| NF-14 | check run completed before a later rerun of the same name failed on the same head | latest completion decides: FAIL (BUILT, existing test) |
| NF-15 | exclusion used without `reason`, or whose selector value is reported by the PR job rather than recomputed | manifest schema validation FAIL |
| NF-16 | policy version in the record differs from the base policy | FAIL "stale policy" |
| NF-17 | head merges cleanly into an old base but conflicts with the current base | `git merge-tree` exits non-zero: gate FAIL "could not compute the candidate merge tree" (BUILT in the CLI path; the pure function cannot be handed a conflict) |

## 7. BUILT: candidate binding in `exact-head-gate.mjs` (WS-A+3)

Additive, opt-in, default behaviour of the gate unchanged (all existing gate and `safe-merge` tests still pass: 61 tests in the two files, 0 failed, including the 10 new ones). New pure function `evaluateCandidateBinding({ record, current })` plus CLI flags:

- `--evidence-file <path>` with `--write-evidence`: after the existing verdict passes, record `{ headSha, baseSha, mergeTreeHash, repo, pr, requiredName }` where `mergeTreeHash` = first line of `git merge-tree --write-tree <baseSha> <headSha>` (git >= 2.38) and `baseSha` is `--base-ref` (default `origin/main`) resolved now.
- `--evidence-file <path>` without `--write-evidence`: recompute the same values and compare. Fail-closed on a missing file, malformed JSON, a missing/short/uppercase field, a different head, a changed merge tree, a merge conflict, or old git. A moved base with an **identical** merge tree passes (squash-equivalence by tree). Caveat: this equates the trees computed by the LOCAL git; GitHub's own merge engine and config (merge drivers, `merge.renormalize`, rename limits) can differ, so it is evidence of equal content, not a guarantee of what GitHub would produce.
- W871 review fixes (C1-C4): the local base ref must equal the PR's real base tip from the API (stale local `origin/main` fails closed, remedy `git fetch origin`); `--write-evidence` or `--base-ref` without `--evidence-file` and any flag value starting with `-` are usage errors (exit 2); the record's `repo`, `pr` and `requiredName` are compared; CLI-level tests use a stubbed `gh` and a scratch git repo (write, compare, moved base, stale ref, conflict, malformed record). Still cooperative, not server-enforced.

What it proves and what it does not (label: BUILT, FIXTURE_TESTED; not wired into `safe-merge.sh`, not deployed):

- It binds the candidate **this tool observed green**. It does not prove CI tested that tree: GitHub does not expose the `refs/pull/N/merge` commit in the check run. To close that, `ci-required` should print `GITHUB_SHA` (the merge commit) and `needs.changes.outputs.scope` into its check-run summary, and the gate should compare the merge commit's tree with the recomputed tree. Needs a workflow edit: DESIGNED, UNVERIFIED, blocked on a risk-3 record.
- Wiring into `safe-merge.sh` (write at first green, compare immediately before `gh pr merge --match-head-commit`) is deferred: it changes the merge path and needs the DeepSeek review. Status: PLANNED.

## 8. Status table

| Workstream | Item | Status | Evidence |
|---|---|---|---|
| G+11 | manifest schema, evaluator rules, trust boundary, fixtures NF-01..17 | PLANNED (design) | this file |
| G+11 | `two-service` into `ci-required` | PLANNED, BLOCKED on flake fix (WS-I+14) | W864 ANSWER |
| G+11 | evaluator + manifest implementation | PLANNED | none; needs risk-3 workflow PR |
| A+3 | `evaluateCandidateBinding` + CLI flags | IMPLEMENTED (local branch, not pushed) | 10 new tests in `scripts/ci/exact-head-gate.test.mjs` pass |
| A+3 | CI emits merge sha; wire into `safe-merge.sh` | PLANNED | section 7 |
| A+3 | speculative candidates | design only until measured | no measurement exists |

Not verified: no real GitHub run was used; the CLI path (`gh`, `git merge-tree` on a real PR) was checked only for syntax and a manual `git merge-tree` call, not end to end.
