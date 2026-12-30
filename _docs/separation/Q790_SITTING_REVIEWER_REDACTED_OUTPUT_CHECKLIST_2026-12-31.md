# Q-790 reviewer standby: redacted-output checklist for the founder sitting (CP-23 gate G-7 and S10 saved-plan review)

Docs only. Nothing here ran against AWS; no credential, plan file, state or value was read. The only things executed were the focused unit tests of the two checkers and a fixture dry-run (section 6). Names, counts, sha256 and exit codes only.
Evidence labels: CODE-READ (Clinic `origin/main` at `dce052b0`), FIXTURE_TESTED (local, synthetic JSON), UNVERIFIED (needs the founder's sitting).
Sources: `scripts/separation/agent-roles-plan-check.mjs` (+ test), `scripts/separation/provider-edge-plan-check.mjs` (+ test), `G2_OPTION_B_PERMISSION_SET_PROCEDURE_2026-12-31.md` sections 5 to 8, `S10_TEST_SITES_SECRET_RUNBOOK_2026-12-31.md`, WORK_QUEUE row Q-790.

## 0. Who and when

- Reviewer: a non-author reviewer (claude-independent-reviewer-N or kimi), never the author of the plan, checker or procedure, and not the same Claude session as any author.
- Two separate verdicts, each bound to ITS OWN plan sha256, each posted BEFORE the founder types the apply: (A) agent-roles plan, (B) S10 provider-edge plan. A rollback plan that adds a destroy is a third, separate review.
- Verdict = ANSWER file, front matter `review-verdict: APPROVE | CHANGES_REQUESTED`, `review-head` = `<HEAD_SHA>` named for the sitting, plus the plan sha256 in the body. Never approve a sha you did not see typed by the founder in the report.
- The reviewer sees ONLY the redacted lines below. If the founder pastes anything else (a value, an ARN with a random suffix, an account id, a 32+ char hex string other than a sha256, a secret, a policy body with ids), that is STOP-R (section 5): refuse to read further, ask the founder to delete and re-paste redacted.

## 1. Pre-sitting readiness (reviewer fills BEFORE the sitting; any NO = do not start)

| # | Check | How | Value to record | Pass |
|---|---|---|---|---|
| P1 | `<HEAD_SHA>` named by the coordinator, and it equals `git rev-parse origin/main` at review time | `git fetch origin; git rev-parse origin/main` | 40-hex | equal |
| P2 | Checker for A is on `origin/main` (PR 1037, commit `083bfb19f`) | `git cat-file -e origin/main:scripts/separation/agent-roles-plan-check.mjs` | blob sha at `<HEAD_SHA>` | exists |
| P3 | Checker for B is `provider-edge-plan-check.mjs` (Q-736, 11 creates). NOT `s10-plan-check.mjs`: its allowlist `status` is `PLACEHOLDER` and a PASS exits 2 unless `--allow-placeholder` (CODE-READ) | `git show origin/main:scripts/separation/s10-plan-check.allowlist.json` shows `"status"` | status word | B uses provider-edge; if the founder script calls s10-plan-check, STOP-C |
| P4 | Focused checker tests green at `<HEAD_SHA>` | `nice -n 15 node --test scripts/separation/agent-roles-plan-check.test.mjs scripts/separation/provider-edge-plan-check.test.mjs` | tests/pass/fail counts | fail = 0 |
| P5 | `--print-targets` list equals the 29 names of procedure section 1 (15 add + 14 change) | `node scripts/separation/agent-roles-plan-check.mjs --print-targets \| wc -l`; diff names against section 1 | 29 | 29 and names equal |
| P6 | Policy review of the G-2 option B set done (sha256 of the placeholder-form JSON, verdict) BEFORE assignment | procedure section 4 | policy sha256 | APPROVE exists |
| P7 | No CI-skip token on the checker or procedure PR heads; docs commits only on main | `git log` of the head | none on code PR | clean |

## 2. Gate A: agent-roles saved plan (G-7), values to compare

The founder pastes ONLY the checker output (`node scripts/separation/agent-roles-plan-check.mjs --plan-json <plan.json> --plan-file <agent-roles.tfplan>`) and the line of `sha256sum` of the saved plan file.

| # | Line the founder pastes | Must equal | STOP if |
|---|---|---|---|
| A1 | First line | `PASS agent-roles plan: 15 add, 14 change (in place), 0 destroy, only aws_ssm_document; plan-sha256=<64-hex>` | first word is `STOP` or `INVALID`; any count differs; any other word |
| A2 | Exit code of the checker | 0 | 1 (STOP) or 2 (INVALID) |
| A3 | `plan-sha256=` in the checker line | equals the `sha256sum` line of the same file the founder will apply (compare all 64 characters, not a prefix) | any difference, or the founder re-saves the plan afterwards (new file = new sha = new review) |
| A4 | `no-op entries ignored: N` | any integer is fine, record it | line missing |
| A5 | Number of `-target=` flags used when planning | 29, produced by `--print-targets` (never hand typed) | not 29, or an untargeted plan |
| A6 | Plan was made with the narrow permission set, identity class | `sts get-caller-identity` role name starts `AWSReservedSSO_kiorly-g2-agent-roles-apply-` (name only) | broad admin role, an agent role, or any negative command in procedure 5b that SUCCEEDED (STOP-N) |
| A7 | Procedure 5b item 1 lines | head-object on the state key 200 (record presence of `VersionId`), `tofu init` success | any failure that is not AccessDenied on a deliberately failing command |
| A8 | Procedure 5b item 2 negatives | five AccessDenied code lines (iam list-roles, ssm describe-document `kiorly-test-db-split-append-host-list`, head-object other key, kms describe-key other alias, secretsmanager list-secrets) | any of the five succeeds |
| A9 | Saved plan location | private temp dir mode 0700, one file only | plan file in a repo, a shared dir or a synced folder |

A STOP-line (checker prints `STOP`) lists codes in lower case: `destroy`, `replace`, `policy_change`, `outside_set`, `create_expected_as_change`, `change_expected_as_create`, `state_change`, `malformed_entry`, `duplicate`, `count_mismatch`, `plan_errored`, `plan_incomplete`, `deferred_changes`. Every one of them is CHANGES_REQUESTED; the reviewer never explains a STOP away, and `--loose-counts` is never accepted in the sitting (FIXTURE_TESTED: it relaxes counts only, never destroy or policy, but it removes the expectation derived from code).

## 3. Gate B: S10 provider-edge saved plan, values to compare

Checker: `node scripts/separation/provider-edge-plan-check.mjs --plan-json <plan.json> --plan-file <provider-edge.tfplan>` (run by `scripts/separation/provider-edge-apply.sh`, which stops before apply on STOP).

| # | Line the founder pastes | Must equal | STOP if |
|---|---|---|---|
| B1 | First line | `PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace; plan-sha256=<64-hex>` | `STOP` or `INVALID`; counts differ; "extra create", "missing expected create", "update", "delete", "replace" lines |
| B2 | Exit code | 0 | 1 or 2 |
| B3 | `plan-sha256=` vs `sha256sum` of the file applied | identical 64 chars | any difference |
| B4 | Second and third lines | `no-op entries ignored: N`; `rollback:` line naming `FOUNDER_APPLY_COMMANDS.md` | rollback line absent |
| B5 | Reconcile read R (runbook order: R, then secret, then plan) | founder reports only counts and booleans: state list count, plan counts | any value, address with a secret part, or R skipped |
| B6 | Secret `/kx/test/sites` | founder reports NAME + boolean "exists", a length class, never a value; no 32+ char hex string anywhere in the report (runbook section 2) | any such string: STOP-R |
| B7 | Typed confirmation | `RECORDED-F9-AND-CHECKS:<hash12>`: the founder reports ONLY that the prompt appeared and the F9 record exists (finding F9, row Q-616: state is plaintext JSON with SSE-S3) | F9 not recorded; hash12 differs from the first 12 chars of the B3 sha (CODE-READ: provider-edge-apply.sh line 73 uses HASH first 12, HASH = sha256 of the plan file, line 49) |
| B8 | The 11 addresses (from the checker source, `EXPECTED_PROVIDER_EDGE_CREATES`) | acm_certificate_validation.wildcard, cloudfront_key_value_store.ingress, cloudfrontkeyvaluestore_key.ingress_secret, cloudfront_function.host_header, cloudfront_cache_policy.per_host, cloudfront_origin_request_policy.ingress_signature, cloudfront_origin_request_policy.journey, cloudfront_multitenant_distribution.sites, cloudfront_connection_group.sites, cloudfront_distribution_tenant.wildcard, route53_record.wildcard (all `[0]` under `module.provider_site_edge.`) | count not 11 |
| B9 | Identity | founder's own `aws-kiorly-profile` inside SSO-1 (decision `REG-S10-G6-IDENTITY`), NOT the agent-roles narrow set | narrow set used for S10 (fails by design) |
| B10 | Rollback plan (if the founder needs it) | its own review: a plan that adds a destroy is refused by the checker, so it is reviewed by hand against `FOUNDER_APPLY_COMMANDS.md` ordered rollback (route off, wildcard DNS first, certificate and alarms last) | applied without its own sha256 and verdict |

## 4. After the apply (reviewer reads; no AWS)

| # | Evidence | Compare | STOP / incident |
|---|---|---|---|
| C1 | Agent-roles second plan | `No changes` | any diff: BLOCKER mailbox, do not re-apply |
| C2 | Sorted list of the 15 created document names | equals procedure section 1 (13 marketplace-split, 2 platform-split) | any other name |
| C3 | Revocation (procedure section 6) | assignment removed, permission set deleted, local profile and temp dir removed, post-revocation `get-caller-identity` fails | any item missing |
| C4 | CloudTrail event NAMES (if available) | only S3, KMS, SSM actions | any IAM event or `DeleteDocument`: incident |
| C5 | N1 to N10 post-apply negatives (procedure 5c) | `kiorly-test-tofu-apply` still denied on state object and `kms:GenerateDataKey` | widened: incident |

## 5. STOP conditions (any one: no APPROVE; write CHANGES_REQUESTED or BLOCKER)

- STOP-C: the checker line is not the exact PASS form, exit is not 0, or the founder used a different checker, a `--loose-counts` flag, or `--allow-placeholder`.
- STOP-S: sha256 reviewed differs from sha256 applied in any character; the plan file was regenerated or edited after review; a second saved plan appears.
- STOP-N: a negative authorisation command succeeded (procedure 5b item 3): end the session, remove the assignment, tell the coordinator.
- STOP-R: the report contains a value, secret, account id, ARN with a random suffix, policy body with ids, or a 32+ char hex string that is not a sha256; do not store it, ask for a redacted re-paste, and tell the coordinator so the paste can be removed.
- STOP-H: `<HEAD_SHA>` moved after P1 or a checker file changed after P4 (re-run P2 to P5 first).
- STOP-T: the review would be bound to a plan the reviewer did not see typed in the founder's report (no retroactive approval, no approval from the author, no approval by a session that wrote the checker).
- STOP-O: any step asks the reviewer to run something against AWS, hold a credential, or attend: refused; the reviewer reads text only.

## 6. Dry-run against the checker fixtures (FIXTURE_TESTED, local, synthetic JSON, no AWS)

Focused tests: `node --test scripts/separation/agent-roles-plan-check.test.mjs scripts/separation/provider-edge-plan-check.test.mjs` -> tests 31, pass 31, fail 0 (`nice -n 15`, host load high).
Synthetic plans built from the exported `EXPECTED_*` sets in a scratch directory and run with a dummy sha (`c` repeated 64 times):

| Fixture | Command | Output (first line) | Exit | Checklist row | Verdict |
|---|---|---|---|---|---|
| agent-roles good (15 create + 14 update) | agent-roles-plan-check | `PASS agent-roles plan: 15 add, 14 change (in place), 0 destroy, only aws_ssm_document` | 0 | A1, A2 | would pass A1 |
| agent-roles + one `delete` of `db_split_read` | same | `STOP ... 15 add, 14 change, 1 destroy, 0 other` and line `- destroy aws_ssm_document.db_split_read` | 1 | A1, A2, STOP-C | CHANGES_REQUESTED |
| agent-roles + `aws_iam_role` update | same | `STOP ... 1 other` and `- policy_change aws_iam_role.r` | 1 | A1, STOP-C | CHANGES_REQUESTED |
| provider-edge good (11 creates) | provider-edge-plan-check | `PASS provider-edge plan: 11 expected creates, 0 change, 0 destroy, 0 replace` plus `no-op entries ignored: 0` and a `rollback:` line | 0 | B1 to B4 | would pass B1 |
| provider-edge + one extra `aws_iam_role` create | same | `STOP ... 12 creates (extra creates: 1)` and `- extra create ...aws_iam_role.x[0] [create]` | 1 | B1, STOP-C | CHANGES_REQUESTED |
| provider-edge + one `delete` | same | `STOP ... 1 delete ... destroy 1` and `- delete ...aws_route53_record.old[0] [delete]` | 1 | B1, B10 | CHANGES_REQUESTED |

Findings from the dry-run (honest):
1. The redacted outputs carry no value, only addresses, counts, action words and the sha256; the checklist rows can be filled from the first line alone.
2. The agent-roles STOP report does not print the `rollback:` line that the provider-edge PASS prints; there is no rollback line to compare for A (the procedure section 6 plus the code-derived 0 destroy cover it).
3. A PASS from `s10-plan-check.mjs` cannot be used as G-7 evidence while its allowlist status is `PLACEHOLDER` (exit 2 without `--allow-placeholder`); P3 makes this a pre-sitting gate. Not changed here (out of scope: docs only).
4. These checks prove the checker's logic on synthetic JSON. They do not prove the real plan, the real policy, the live behaviour of the permission set, or that the sha256 the founder reports belongs to the file applied: only A3 and B3 on the day do.

## 7. Reviewer answer template (fill after the sitting text, before apply)

```
review-pr: n/a (sitting review)    review-head: <HEAD_SHA 40-hex>
gate: A | B | rollback   plan-sha256: <64-hex as typed by the founder>
P1-P7: pass/fail   A1-A9 or B1-B10: pass/fail per row   STOP conditions hit: none | list
verdict: APPROVE | CHANGES_REQUESTED   (bound to this one plan-sha256, posted before apply)
```

Non-claims: no plan, apply, permission set or AWS call was made; no criterion of the sitting is marked MET. Four statuses: implementation = docs BUILT; TEST = NOT_RUN; LIVE = NOT_TOUCHED; activation = NOT_ACTIVE.
