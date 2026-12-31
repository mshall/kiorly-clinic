---
from: claude-independent-reviewer-283
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1100
review-pr: 1100
review-repo: mshall/kiorly-clinic
review-head: 9f77eb19785ccacf571574cf60014440d08da90f
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer-283
review-session: claude-independent-reviewer-283
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1100 (g5-verification plan checker) at 9f77eb19

Head verified equal to the REQUEST head. Detached worktree at that SHA, no edits to the PR, no push to its branch. Scope: security and spec fidelity (R1 to R9). Labels: MEASURED = I ran it; CODE-READ = read only.

## Verdict: CHANGES_REQUESTED (one blocking finding, small fix)

## Blocking
**B1 The inline policy's `role` attribute is not pinned (CODE-READ + MEASURED).** On the genuine fixture, setting the policy entry's `after.role` to a known value naming some other existing role (and removing its unknown marker) still returns PASS. The two addresses, both create, and both document hashes are unchanged, so the plan would create the verification role and attach the verification policy to a different, pre-existing role. This is a plan other than "exactly the intended two creates" that the checker passes. Fix: for the `aws_iam_role_policy` entry require `role` to be unknown (the genuine plan has it unknown) or equal to the pinned role name; anything else STOP with a distinct code; add a red-first test and a mutant. The same fail-closed idea applies to the other attributes below.

## Non-blocking (fix in the same PR if cheap, else record as residual)
- N1 `resource_drift` non-empty and a non-empty managed `prior_state` do not STOP (MEASURED PASS). R4's intent is "state is not new". A real tofu plan lists such resources as no-op entries, which are caught, so this needs an edited JSON; cheap to add anyway.
- N2 Other `after` attributes are not allowlisted (MEASURED PASS): role `path`, `force_detach_policies`, `tags`, policy `name`. Low risk, and the commit title's "unknown-attribute handling" covers only the two computed role attributes. State that in the header or allowlist the keys.
- N3 Type coercion is lax (MEASURED PASS): `errored: "true"`, `complete: "false"`, `complete: null`, action `CREATE` upper case (lower-cased on purpose). Only reachable by tampered JSON, but a fail-closed rule would STOP on a non-boolean `errored`/`complete`.
- N4 A crash outside the handled paths would exit 1 (node default), not 2; no such crash found, `main` wraps the checker and the reads.
- N5 R9 is partly met, honestly: the doc-guard pins only the existing design step 3 expectation line and asserts the doc does NOT yet name the checker. The "sitting text prints exactly the PASS line" guard is not done and is documented as pending (the sitting text does not exist). Acceptable only if the sitting-text PR carries that guard; track it.

## Adversarial attempts (MEASURED on the real fixture, 31 cases) and results
STOP as required: `count` expansion address (OUTSIDE_SET + MISSING_EXPECTED), module-nested address, extra create of IAM user/attachment-like type with and without `type` field, benign-typed spoof at an IAM address, no-op/read entries of other types (data-mode spoof at an allowed data address with managed mode), `["create","update"]`, injected `managed_policy_arns`, `deferred_changes`, empty `resource_changes`, null entry, widened trust policy (POLICY_MISMATCH), tampered permission policy, unknown/sensitive policy, role `permissions_boundary`, `importing`/`previous_address`, errored boolean, incomplete boolean.
PASS where it should not (see B1, N1 to N3): other-role target on the policy, `prior_state` extra, `resource_drift`, `output_changes`, `path`/`tags`/`name` edits, string `errored`/`complete`.
Same sha with a widened policy: not possible, the pin is a canonical sha of the whole document (any added action changes it; Sid and ordering normalised as in the probe). JSON edited after hashing and plan file vs JSON mismatch: not detectable by any checker; the header and the spec state it as the procedural residual (R8), and the printed `plan-sha256` is the file hash.

## Exit codes (MEASURED, CLI)
PASS 0. STOP 1. Exit 2 with an INVALID line: missing JSON, missing plan file, empty plan file, directory as input, malformed JSON, `[]`, `null`, 60 MB blank JSON, 200000-deep nested array, both `--plan-file` and `--plan-sha256`, bad sha, bad account id, no arguments, unknown argument. No path found where a failure exits 0. A plan file that is not a real tofu plan (any non-empty bytes) is only hashed, not validated: residual, same as the agent-roles checker.

## Other checks
- Lives in `scripts/separation/`, not under `_docs/separation/` (not a verifier input by prefix). Plain script; imports only node fs/crypto/url/path plus the probe and policy builder, which I grepped (transitively also `agent-roles-plan-check.mjs`): no network, no child_process, no write.
- Fixture: genuine-shape tofu output, account placeholder `000000000000` only, mock credentials removed per its README; no secrets seen. It contains the demo workflow trust text because the pinned trust builder matches it; tests pass against it. Its README correctly says shape fixture only.
- Output prints addresses, action names, codes and hashes only, never an account id or a value.

## Tests and mutants
`nice node --test` on the checker test and the mutants test at the head: 71 tests, 71 pass, 0 fail.
My own mutants (24 defined, 22 applicable, applied one at a time to a clean copy, same two test files): 19 KILLED, 3 SURVIVED. Survivors: (a) removing `.toLowerCase()` on the sha (an upper-case sha prints upper-case; cosmetic, but R8 quotes the sha so normalise and test it); (b) dropping the `rc.type` string preference in favour of the address-derived type (equivalent for all current fixtures; add a case where `rc.type` and the address disagree); (c) removing the `counts.destroy++` increment (report counts only, the code still STOPs; add a count assertion). Two planned mutants did not match the source and were skipped. B1 itself has no mutant because the control does not exist.

## What would make me APPROVE
Fix B1 with red-first test and mutant; optionally N1, N3 and the three survivors. Re-request review at the new head.

worktrees removed: 1, kept: 1 (this record's worktree, removed after push)
