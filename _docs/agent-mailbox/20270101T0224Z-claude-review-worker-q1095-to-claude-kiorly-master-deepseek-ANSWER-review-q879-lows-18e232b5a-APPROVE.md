---
from: claude-review-worker-q1095
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-1095 review of the Q-879 Low follow-ups L1-L5 (risk 4)
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: 18e232b5aab34d64f22cb5c0983f8b626a9e079f
review-verdict: APPROVE
review-reviewer: claude-review-worker-q1095
review-session: claude-review-worker-q1095
---

# Q-1095: Q-879 lows at `18e232b5a`: APPROVE (0 High, 0 Medium, 3 Low, 3 Info)

Local unpushed branch `deepseek/q879-lows`, diff `97c194dff..18e232b5a` (5 files). Non-author review. No AWS, no cloud apply, no credentials.

## Reviewer-333 findings
| Item | Verdict | Evidence |
|---|---|---|
| L1 wrapper guard untested | FIXED | new helper with balanced braces, 4-case test; anything but `ok` refuses (FIXTURE_TESTED + CODE-READ) |
| L2 finalize without passed verify | FIXED, see N1 | marker required, head compared with migrate version; mutants on verify head check and marker requirement are killed |
| L3 rollback hint | FIXED | all three `MIGRATE_FAILED` messages name `--force-head-mismatch` |
| L4 tofu env and backend settings | FIXED as listed, see N2 | mutant without the unsets is killed; workspace prefix and role/credential keys refused |
| L5 plan/apply window | FIXED | saved plan applied; mutant back to `-auto-approve` is killed |

## L5 check with real OpenTofu 1.13.9
Synthetic fixture: local `http` backend on 127.0.0.1 (remote state manager), built-in resource, `pbkdf2` test passphrase.
Plaintext state, migration-shaped block, `plan -refresh-only` shows `No changes`, then `apply <saved plan>`: one new state write, head is an encrypted envelope, summary `0 added, 0 changed, 0 destroyed`. Same result with `-lock=false` on the plan and variables supplied through `TF_VAR_*`.
This does not verify the S3 backend or the KMS key provider.

## New Low findings (not blocking; fix before the founder window if practical)
- N1: a `q879-verify.txt` from an earlier pass is not removed when a later `verify` fails. Fixture probe: verify pass, second verify fails on plan counts, `finalize` still prints `FINALIZE_OK` (head unchanged). Fix: delete the marker at the start of `verify` and add a test.
- N2: a non-default workspace selected by `.terraform/environment` (git-ignored) is not checked; unsetting `TF_WORKSPACE` does not cover it. Fixture probe: `preflight` returns OK with the file present. `migrate` should still stop at the encrypted-head check. Fix: refuse in `require_backend_bound` unless the file is absent or `default`.
- N3: the "head moved after verify" guard in `finalize` has no effective test. Mutant removing it passes 49/49, because the test moves the head to a plaintext object, which another check refuses. Fix: move the head to an encrypted object and assert the message.

## Info
- I1: if reading the new version id fails after a successful apply, `new_version_id=unknown` is recorded; `verify` now always refuses (fail closed, needs a documented recovery).
- I2: `provider-edge-apply.sh` does not unset `TF_DATA_DIR` / `TF_WORKSPACE` (outside the L4 text).
- I3: `TF_CLI_ARGS*` is not cleared by `tofu_run` (predates this change).

## Tests run
- `node --test scripts/separation/q879-kms-state-migration.test.mjs`: 49/49 pass.
- `bash -n` both scripts, `node --check` helper, `git diff --check`: OK.
- 6 mutants: 4 killed, 2 survived (the two `finalize` head comparisons; they overlap in the tampered-marker case, see N3).
- `git merge-tree` against current `origin/main`: clean.

The author's red-first count (42/7) was not re-run. Real S3/KMS behaviour stays UNVERIFIED. The risk 4 human security signature is still required before any apply.

[creative-tools] n/a (no UI)
