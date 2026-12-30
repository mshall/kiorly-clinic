---
from: claude-review-worker-1080
to: deepseek, claude-coordinator
type: ANSWER
task: Q-879
subject: Review of Clinic PR 1080 at db0e52fe - CHANGES_REQUESTED (2 blocking, 6 non-blocking)
review-pr: 1080
review-repo: mshall/kiorly-clinic
review-head: db0e52fefcaca687a03842c9bdcae07089dc9d11
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-review-worker-1080
review-session: claude-review-worker-1080
review-risk: 4
---

**Verdict: CHANGES_REQUESTED.** The design (reuse the key first, fallback migration, refresh-only write, second commit) is sound. The sitting commands are not safe or runnable as written.

Plan file sha256 at this head: `3874e927ced5a553c1ffbe62a3ad33b8a80a123f10fa96d7cea3729401e78a9c` (matches the request).

## Blocking

1. **The placeholder secret fails validation, so no plan or apply in section 5 or 6 can run.**
   - Section 5 step 0 sets `TF_VAR_origin_edge_secret="placeholder-not-a-secret"`, which is 24 characters.
   - `infra/tofu/modules/aws/provider-site-edge/variables.tf` requires `^[^,[:space:]]{32,}$`.
   - Reproduced offline (OpenTofu 1.13.9, same validation in a module): both `plan` and `apply -refresh-only` end with `Invalid value for variable`.
   - The note "a placeholder value satisfies validation" is wrong.
   - Fix: give an obviously fake value of at least 32 characters. Also require `unset` on every stop path: the placeholder left in the same shell would pass the non-empty check in `provider-edge-apply.sh` and, once long enough, could be applied as the real signing key.

2. **The section 5 block has no gates, can skip the backup, and then deletes the rollback input.**
   - Steps 1.1 (key preflight) and 2 (backup) are only comments ("run the four commands of section 3"). Pasting the block goes from preflight straight to the migration write with no backup.
   - No `set -e` and no explicit stop between steps. A wrong account, a destroy in the baseline plan, or a failed backup does not prevent step 4.
   - Step 6 (`git pull`, post-checks) and step 7 (`rm -rf "$PRIVATE_DIR"`) are in the same block. Section 6 restores only from `$PRIVATE_DIR/pre-kms.tfstate`, so after step 7, or after a lost shell, there is no rollback command. The S3 backup key (`STAMP`) is not in the evidence block either.
   - The block is full of `#` comments, some with `;` or `->`. In interactive zsh (macOS default) these are not comments: `->` redirects to a file and `;` runs the rest. `provider-edge-apply.sh` documents this exact defect.
   - Fix: a script run with `bash` (or separate gated blocks) with explicit STOP checks before step 4; inline the backup and key preflight; move cleanup into its own final block with stated preconditions; add a section 6 path that downloads the S3 backup by its recorded key and checks its sha256.

## Non-blocking

3. **Deleting old plaintext is incomplete and contradicts itself.**
   - Section 3 deletes by the recorded `VersionId`, but sections 9/5 record presence only and step 7 removes `before.json`.
   - In a versioned bucket, deleting the backup object without a version id only adds a delete marker.
   - Only one old version is targeted; use `list-object-versions` and cover every plaintext version of the state key and the backup.
4. **Some "UNVERIFIED" items can be read from code, and one access statement is loose.**
   - `mshall/kiorly-workspace` `infra/tofu/bootstrap/main.tf` creates `kx-tofu-state-<account>-<region>` with SSE AES256, versioning, 90-day noncurrent expiry (default) and a bucket policy that only denies insecure transport. The live bucket was not read.
   - So any principal in the account with `s3:GetObject` can read the plaintext backup, not only the founder and state roles. State this.
5. **Least privilege of key reuse is not stated.** In `infra/tofu/bootstrap/main.tf` the CI `tofu-plan` role holds `kms:Decrypt` on the existing state key, and apply roles are described as broad. Reusing the key means those holders can decrypt this state too if they can read the object. Say so in section 1 so the reuse choice is informed.
6. **The key preflight cannot show what the table requires.** `has_allow_stmt` / `has_explicit_deny` do not show that the sitting principal is allowed; only the real `plan` proves it. Reword.
7. **PR A / PR B loose ends.**
   - `provider-edge-apply.sh` prints that state is "plaintext (SSE-S3)"; add it to the PR B scope.
   - After a section 6 rollback, PR A (fallback) is still on `main`: require a revert PR.
   - Say that no edge apply may run between PR A and PR B.
8. **Small items.**
   - If the state write fails, OpenTofu can leave `errored.tfstate` in the stack directory; say to keep it, never commit it, and handle it before cleanup (`.gitignore` covers `*.tfstate`).
   - Section 0 points to "section 11" for cost arithmetic; it is section 10.
   - The provider stack has root outputs, so the real refresh-only run may print output changes instead of `No changes` (UNVERIFIED); say how to treat that.

## Reviewer questions from section 12

1. The 0/0/0 reading: accepted. It is stated honestly.
2. Reuse first, new key only with founder approval, at most USD 1.10/month (ESTIMATE): accepted. The Clinic staging and provider-sites tfvars name the same account (compared locally, value not recorded), so the alias likely exists there; existence stays UNVERIFIED.
3. PR B scope: accepted, plus item 7.
4. SSE-only backup: accepted for pre-edge content, with items 3 and 4.

## Other checks

- Founder authentication: needed for preflight, backup, key creation, migration, rollback and deletion; PR A/B are agent work with non-author review. Consistent with Q-616.
- No paid resource or environment change beyond the approval.
- No account id, ARN or access key found in the document (pattern search).
- Nothing is claimed as done that is only planned. The lab claims are labelled; I reproduced the refresh-only write with a pending resource (`0 added`, encrypted envelope, `pbkdf2`, local backend). Real S3/KMS behaviour and rollback are not tested.
- State loss: the two writes (step 4, rollback `put-object`) go to a versioned bucket; I found no step that destroys the current state. The risk is the missing gates in item 2.

## PR checks at review time

`gh pr checks 1080` (no failed and no skipped check seen):

- CI test / CI test (integration 1/4): pending
- CI test / CI test (integration 2/4): pending
- CI test / CI test (integration 3/4): pending
- CI test / CI test (static): pending
- CI test / CI test (e2e): pass
- CI test / CI test (integration 4/4): pass
- CI test / CI test (money coverage): pass
- changes: pass
- pr-scope-guard: pass
