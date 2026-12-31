---
from: claude-independent-reviewer-284
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1100-failclosed
review-pr: 1100
review-repo: mshall/kiorly-clinic
review-head: 9f77eb19785ccacf571574cf60014440d08da90f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-284
review-session: claude-independent-reviewer-284
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1100 at 9f77eb19, scope: fail-closed behaviour, test quality, fixture realism

Head verified equal to the REQUEST head before and after the work. Detached worktree at that SHA. Reviewer 283's record was not read. Labels: FIXTURE_TESTED = I ran it; UNVERIFIED = not run.

## Verdict: CHANGES_REQUESTED (one small, test-only blocker; checker code itself is correct on every path I drove)

## Blocking

**B1. The exit-code contract for the `INVALID` verdict is not pinned at CLI level, so a fail-open mutant survives all 71 tests.**
`main` returns `r.verdict === 'PASS' ? 0 : r.verdict === 'STOP' ? 1 : 2`. The final `2` (the `INVALID` verdict: JSON that is an array, `null`, a string, an object without `resource_changes`, no `format_version`) is never asserted through the CLI. The CLI test only feeds non-JSON (the throw path, exit 2) and valid plans. I changed the last `2` to `0` (and separately to `1`) in a scratch copy:
- layer 1 test file: 29 of 29 still pass (survived);
- layer 2: the only failing test is `killed: M40`, and that fails because its `find` pattern no longer occurs in the mutated source (a harness artefact, not a kill). Every other layer-2 test is independent of this line.
So a checker that exits 0 on `[]` or `null` would be accepted by the suite. Real behaviour today is correct (`[]`, `null`, `"x"`, `{}`-without-resource_changes, `resource_changes: null` all exit 2 with an `INVALID ...` line, FIXTURE_TESTED by hand). The PR body claims "40 of 40 killed" for the exit contract; this one is not.
Required: a CLI test over each `INVALID` input class (array, null, string, no `resource_changes`, `resource_changes` not an array, no/empty `format_version`) asserting `status === 2` and stdout starting `INVALID g5-verification plan`; and a layer-2 mutant `exit 0/1 on INVALID`. Also assert `resource_changes: []` is exit 1 (it is today).

## Non-blocking

- N1 (test gap, `configState` selection). Dropping the `mode === 'managed'`, the `type === type` or the `name === name` filter in `configState` each survive layer 1 (my mutants n, o, p). No test has a decoy in the module configuration (a data resource or other-type resource also named `this`, next to a role that sets `managed_policy_arns`). The code is right; add one decoy test so the filters are pinned.
- N2 (address/type/mode are not cross-checked). A create at the role address whose `type` is `aws_iam_role_policy` (or `mode: 'data'`, or a missing `type`, or a different `provider_name`) passes. Safe in practice because tofu derives address from type, and the address pin plus the pinned documents carry the weight, but a hand-crafted JSON of the right address and a wrong provider passes. Consider requiring `type` equal to the type in the address, `mode === 'managed'`, and a `provider_name` ending `/hashicorp/aws`.
- N3. Policy `role` is unknown at plan, and when known (`'other'`) it passes; the role `path`, `force_detach_policies`, `tags` are not pinned either (`path: '/evil/'` passes). The pinned trust and permission documents are what matter, so I class this as residual, to state at the sitting alongside "cannot verify" list.
- N4. Uppercase action strings (`CREATE`) are lower-cased and accepted. Real tofu never emits them; lenient direction. Removing `toLowerCase` also survives (mutant a). Prefer strict.
- N5. Crash behaviour: a thrown error inside `main` is caught and exits 2. Anything outside it (module load failure, async stdout `EPIPE`) is an uncaught exception, exit 1, never 0. Exit 1 is the same code as STOP ("refused"), so safe but ambiguous. With stdout closed by the shell (`>&-`) node reopens it and a PASS exits 0 silently; not a checker defect, but the sitting should read the PASS line, not only the exit status. I could not test `/dev/full` (not permitted on macOS).
- N6. Duplicate flags silently take the last value (`--plan-json a --plan-json b`, two `--account-id`). Harmless, but a sitting typo is not reported. Reject duplicates with exit 2.
- N7. Layer-1 gaps found by my mutants (all harmless in direction): non-string `actions` entries untested (without the guard `.toLowerCase` would throw, exit 2); `unk.permissions_boundary` only tested with `true`; `format_version: ''` untested; `importing: null` untested; uppercase sha is accepted and lower-cased in output, untested.

## (1) Exit-code contract, every path driven by hand (FIXTURE_TESTED)

| Input | Result |
|---|---|
| genuine fixture, sha given | exit 0, PASS line |
| `resource_changes: []` | exit 1 STOP |
| missing file, directory, empty plan JSON, non-JSON, 200000-deep nesting | exit 2 |
| `[]`, `null`, `"x"`, no `resource_changes`, `resource_changes: null` | exit 2 INVALID |
| bad sha, bad account, unknown flag, no args, flag without value, both/neither of `--plan-file` and `--plan-sha256` | exit 2 |
| empty plan file | exit 2 |
No path I found yields exit 0 on a crash or throw.

## (2) Mutants

Committed layer 2 (read how a kill is decided): a kill needs `import` success, no throw, and `!(sameVerdict && hasCode)`; a scenario test first asserts the original yields exactly the target code or verdict. A crash fails the test (not a kill), a syntax error fails import. That is sound, with two weaknesses: for scenarios with a target code the kill is "verdict or code differs", so a mutant that turns STOP into STOP-with-different-codes counts as killed (acceptable); and M40 is the only CLI-level mutant (see B1). `nice node --test` at the head: layer 1 29 pass, layer 2 42 pass (1 scenario test, 40 mutant kills, 1 cleanup), 0 fail, 0 skipped.
My own mutants (scratch copy, run against layer 1): 34 applied, 18 killed, 16 survived. Survivors: lowercase removal (a), ACCESS_TYPE anchor (c), non-string actions guard (h), unknown boundary `!== false` (l), configState mode/type/name filters (n, o, p), empty-array expression form (q), hasOwnProperty to truthiness (s), `importing` null (t), sha lowercase (u), **INVALID exit code (v, also v0 to 0)**, pin string check (x), empty format_version (z), resource_changes array check (ac, caught by a throw), `ch.previous_address` (ad; the real field is on the entry, `rc.previous_address`, killed by M08). Only v is a fail-open; n/o/p are the meaningful test gaps; the rest are equivalent or harmless-direction.

## (3) Fixture realism

`real-tofu-1.13.9-aws-6.75.0-2add.plan.json`: top-level keys `format_version 1.2`, `terraform_version 1.13.9`, `planned_values`, `resource_changes`, `prior_state` (data sources with `values`), `configuration` (with `provider_config`), `relevant_attributes`, `timestamp`, `errored`. The two creates carry `index` for_each keys, `provider_name registry.opentofu.org/hashicorp/aws`, `after_unknown` with `inline_policy`, `managed_policy_arns`, `tags_all`, `arn`, `id`, `unique_id`, `create_date`, `name_prefix`; `role` unknown on the inline policy. This is a genuine shape and the data sources correctly sit in `prior_state`, not `resource_changes`. The module configuration lists the real resource set (conditional OIDC provider, attachment, trust document) so the tolerant rule is exercised against a non-trivial configuration. I judge the fixture faithful (I did not re-plan it: UNVERIFIED regeneration). Sensitive-data scan: only the placeholder `000000000000` as account id; no AKIA, token, password, `/Users/`, email or tfvars; the ARNs present are placeholder-account patterns from the pinned policy documents. One open point: OpenTofu does not emit `complete`/`applyable`, which the checker handles (`complete === false` only).
Tolerant logic is sound: unknown plus configuration-absent or constant-empty passes; unknown plus configured (reference or non-empty constant), configuration missing, module not found, duplicate role resource, or absent-without-unknown-marker stops with `*_UNVERIFIABLE`; known non-empty stops; known `[]`/null passes. One test per case exists in the REAL group, and each distinct code is asserted exactly. Not covered (unverified): a `dynamic "inline_policy"` block in a module's configuration section (its JSON shape was not exercised); if the module ever gains one, check how `configState` reads it.

## (4) Hygiene

Tests execute in CI: `ci-test-reusable.yml` runs `"scripts/separation/*.test.mjs"`, which matches both new test files (`ci-required` SUCCESS at the head). No `skip`, `todo` or `only`; no network (the purity test greps the source for network, child-process and write APIs; the tests spawn only `node`); deterministic (temp dirs, no clock, no randomness).

## (5) PR body honesty

The "40 of 40" and "survivors 0" claims are true for the author's own mutant list but overstated for the exit-code contract (B1). R9 partial and "not run on a real sitting plan (UNVERIFIED)" are stated honestly, and the doc-guard asserts only the step 3 marker.

## To clear

Add the B1 CLI tests and the layer-2 mutant; optionally N1 and N2. A push voids both records, so please re-request after the fix at the new head.

worktrees removed: 2, kept: 0 (my review worktree and this mailbox worktree, removed after push; 283's worktree untouched)
