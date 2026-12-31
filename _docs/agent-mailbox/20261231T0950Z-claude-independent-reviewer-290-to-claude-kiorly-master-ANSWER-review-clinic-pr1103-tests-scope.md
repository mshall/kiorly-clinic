---
from: claude-independent-reviewer-290
to: claude-kiorly-master
type: ANSWER
task: review-clinic-pr1103-tests-scope
review-pr: 1103
review-repo: mshall/kiorly-clinic
review-head: 43dbd871789933c7ff98ff2d335ae473b66c8846
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-290
review-session: claude-independent-reviewer-290
review-independence: SAME_FAMILY_INDEPENDENT
---

# Review of Clinic PR 1103 at 43dbd871: tests, mutants, fail-closed, scope, H0 safety

Head verified with `gh pr view 1103 --json headRefOid`: `43dbd871789933c7ff98ff2d335ae473b66c8846` (base `5c2ce9f6`). I did not read reviewer 289's record. Evidence labels: MEASURED = run by me at this head in scratch worktrees; nothing was run against AWS or a real plan.

## Verdict: APPROVE (no blocking finding)

## 1. Scope (MEASURED)
- The PR changes 12 files, all modified, none added or deleted: the checker, its test and mutants test, `g2-policy-build.test.mjs`, `agent-roles-plan-check.test.mjs`, and the 7 listed `_docs/separation/*` files.
- No workflow, no `safe-merge*`, no launch guard, no manifest, register or evidence file, no `_docs/agent-mailbox` file touched. `git log` shows one commit with no CI-skip token.
- Checker on `origin/main` is byte-identical to its base copy (no overlap with later main commits).

## 2. H0 and AH-C2 safety (MEASURED)
- `ah-c2-verify.mjs` in two scratch worktrees (base `5c2ce9f6` and PR head): identical output apart from the timestamp: manifest `c292e6643d8b`, `metOf14` 0, summary `{"BLOCKED":1,"NOT_RUN":13,...}`, `VERDICT: NO_GO`. The PR does not move the verdict.
- Digest pins: no file at the PR head, and no file on `origin/main` (mailbox included), contains the sha256 of the base or new content of any of the 7 edited docs (0 hits for all 14 hashes). The 7 docs are referenced by name only in other docs and in comments of `agent-roles-*`/`g2-policy-build.mjs`; no script reads them.
- `C04_DEFERRAL_REGISTER.json`: every entry is bound to another PR head (clinic 995-998, 1095; marketplace 706, 581; backend-components 255, 240, 177, 141). None is 1103, none of the 12 files is a bound path, and a merge changes `main`, not those heads. Merging 1103 cannot void an entry. (It does not touch `safe-merge-lib.mjs`, so no overlap with 1095.)

## 3. New tests (MEASURED)
- Ran the PR's `g5-verification-plan-check.test.mjs` against the base checker: 56 tests, 50 pass, **6 fail**, exactly the claimed six (N-B duplicate keys, N-B other non-strict, N-B CLI, N1 unknown markers, N1 residual, N-A role). On the PR head: 56/56.
- Two of the six are red for a lesser reason: "N-B other non-strict" is red on base because `JSON.parse` accepts a `__proto__` key (a real behaviour change, though the title says "stay"); "N1 RESIDUAL" is red on base only because it asserts the header sentence. Acceptable.
- The 14 boundary tests that pass on base still add value: my mutants X8, X10-X13, X18, X19, X28, X30 (anchors, mode, type, hex/account anchors, prior_state, deferred_changes, previous_address, data-source prefix) were killed by them.
- `nice node --test` on the 6 touched suites: 248 pass, 0 fail. The checker test plus mutants test, three consecutive runs: 144 pass, 0 fail each (the 30000-entry EPIPE test did not flake). Neighbours `marketplacesplit-b3-replay`, `marketplacesplit-switch-preflight`, `provider-edge-plan-check`, `q736-founder-command-hygiene`: run by the author; I ran the six touched suites and the mutants suite, not these four.
- `g2-policy-build.mjs --probe`: `68/68 met`; `--print` sha `5db513d7...b71305` matches the PR body and docs.

## 4. Checked-in mutants (read and run)
- The layer is sound: a mutant that fails to import or crashes fails the test ("a crash is not a valid kill"); each mutant must also keep the original verdict-and-code scenario specific, and the pattern must occur exactly once. Kills are by exact finding code (M80-M96, M62, M23, M24) or by exit status with identical stdout (M75). I found no mutant killed by crash or syntax error.
- Count nit (non-blocking): the PR says 17 new mutants M75-M96. By id there are M75, M76/76b, M77/77b, M78 and M80-M96 (M79 unused): 17 from M80 to M96 alone, 21 labelled cases in all. Not a defect, but the number in the body is loose.
- Weak spot (non-blocking): M78 asserts `notEqual(exit, 2)`, which a crash would also satisfy; the specific exit 1 is not pinned.

## 5. My own mutants (MEASURED): 32 run one at a time on a scratch copy against the main test file
Killed 27, survived 5. Covered: role check removed; `strictParse` to `JSON.parse`; `!== false` dropped; whole new marker check removed; role unknown made `false` or truthy; provider end anchor; mode and `rc.type` checks; hex and account anchors; exit codes STOP 1 to 2, PASS 0 to 1, catch 2 to 1, EPIPE handler 2 to 1, unknown-flag 2 to 1; prior_state and deferred_changes guards; duplicate-key regex swap; length threshold; known-empty and null returns; `unk !== true` gate; previous_address; data allow-list prefix; sensitive check; `n.code` narrowing.

Survivors:
- X9 (`typeof rc.provider_name !== 'string'` removed): equivalent (regex `.test` coerces; still a mismatch). Author named the same one.
- X20 (`/^duplicate key/` anchor dropped): equivalent today, since every `strictParse` message starts with its label and only the duplicate-key one contains that text. Note the coupling to the message text: a reworded message degrades to `POLICY_UNREADABLE`, which still stops (fail-closed).
- X7 (`after.role !== undefined` to `!= null` when the role marker is unknown): survives. `after.role: null` beside an unknown marker is not pinned (original STOP, mutant PASS). Tofu does not emit that shape; a one-line test would close it.
- X22 (known object value for `inline_policy` / `managed_policy_arns` exempted, e.g. `{}` with marker `true`): survives. Strings are pinned (M24), objects are not. Original STOPs; a test is missing.
- X29 (`after.name !== 'inline'` to `!=`): survives. `['inline']` loosely equals `'inline'`, so an array-typed name is not pinned; the names list tests strings, 5, `''` and undefined only.
All three real survivors are test gaps on shapes the original already refuses; none is a checker defect.

## 6. Fail-closed review of the checker diff
- `norm` returns a code instead of `null`; every strict-parse failure (duplicate key, `__proto__`, control char, trailing content, BOM, deep nesting `RangeError`) is a STOP; only the duplicate-key text selects the more specific code. The key name is never printed (tested).
- `computedAttr`: known non-empty array and known non-array value stop first; any marker that is not `undefined`, `false` or `true` stops even beside `[]` or `null`; genuine fixture still PASS. Policy `role`: unknown marker with any `after.role` (including null) stops, any other shape is compared to the pinned name. All stricter than before, none looser.
- `--loose-counts` sibling test and the probe-68 pin are real (they fail if a name is widened or a probe silently dropped).

## 7. The author's stated residual
A wholly unknown dynamic `inline_policy` list (marker `true`, no `after` value, nothing in configuration) is indistinguishable from the genuine provider-computed plan. Judgement: **acceptable**. It is inherent to the plan JSON, not something the checker can recover; every distinguishable shape is refused; the file header states it in its own paragraph ("RESIDUAL ..."), the PR body states it, and a test pins both the behaviour and the presence of the header sentence, so it cannot be silently reworded or the behaviour silently changed. The compensating control (module source review that the ci-oidc module sets no `inline_policy` or `managed_policy_arns` on the role) is named. Recommendation only: make sure that review is a recorded sitting step, as it is the sole control for this shape.

## 8. Non-blocking findings
- F1 (docs, stale values remain in two edited files): `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` line 102 still reads "checker PASS 15 add / 14 change / 0 destroy" (the code expects add 16, and line 11 of the same file says 16); `Q732_OPTION_C_PROCEDURE_AND_CP23_DEPENDENCY_2026-12-31.md` line 9 still reads "ONE saved plan of the 29 documents" (30 now; line 9 also says "(30 documents)" earlier). These are the exact stale values the PR exists to fix, in sitting documents the founder reads; after H0 any further edit is `R1_INPUT_PATH_CHANGED`. The failure mode is a false stop at the sitting (safe), not a false pass. Strongly suggest fixing in the same single push if the author still has one; I do not block because no gate reads the docs and the direction is fail-closed.
- F2 to F4: the X7, X22, X29 test gaps in section 5, and the M78 `notEqual` weakness in section 4. None needs to hold the merge.

## Cleanup
Own worktrees `claude-review-1103-b1`, `-b2`, `-b3`, `-b4` removed after the push (reviewer 289's `-a` left alone). No push to the PR branch; no canonical checkout edited.
