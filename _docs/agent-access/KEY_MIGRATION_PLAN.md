# Migration from persistent administrative keys to short-lived identities (W63)

Scope: the `cursor-admin` IAM user key in the legacy account and, by the same steps, any other long-lived IAM user key used by humans or agents on this machine (inventory in `_private-findings/`, not repeated here). Owner of the AWS inspection and of any deactivation proposal: W44. This plan only defines steps, gates and rollback. Nothing is deactivated, deleted or applied by this PR. Binding gate (founder, 23 Dec): nothing is deactivated until W44 proves no operational dependency, with evidence, containment and rollback; never delete directly; if the 10 Dec session is not recognised, handle it as an incident (D-K containment plan).

## 1. Dependency list (from W44's D-K evidence and the repo; CODE-READ, re-verify at step 1)
| # | Dependency | Where | What breaks on deactivation | Replacement |
|---|---|---|---|---|
| 1 | Local profile `aws-kiorex-profile` used by agents for the legacy account | `~/.aws` on the agent machine | Agent inventory/verification calls to that account fail (AccessDenied/InvalidClientTokenId) | No delivery work needs it. Account closure review uses a human-assumed read-only role |
| 2 | `infra/tofu/bootstrap/terraform.tfvars` names the user in `admin_principal_arns` (state-bucket access list) | Clinic repo | Only relevant if bootstrap is ever applied against that account; the account is not a deploy target | Repoint to the SSO admin role or archive the file (dependency-removal PRs, Clinic #469 and corrections) |
| 3 | Docs and comments: `Docs/OPENTOFU_MIGRATION.md`, `infra/tofu/README.md`, `infra/tofu/live/staging/frankfurt/kiorly-clinic/terraform.tfvars` (account id comments) | Clinic repo | Nothing runtime | Correct in the same PRs |
| 4 | `seed-staging.sh` default profile and its account guard | scripts | Script already refuses the wrong account | Default to the TEST profile |
| 5 | CI roles/variables | GitHub variables `AWS_TOFU_*_ROLE_ARN` | None: they point to TEST OIDC roles (W44 checklist item 5, verify by reading repo variables) | already short-lived |
| 6 | Cross-account trust | both accounts | None found in either direction | n/a |
| 7 | Other persistent IAM user keys | private inventory | Same analysis per key | same plan per key |

Step 1 must confirm each row with evidence (CloudTrail last-used per key, credential report, `git grep` on every Kiorly repo, local profile list) and record it in the D-K register row.

## 2. Six steps (each has a gate and a rollback)
| Step | Action | Gate | Rollback |
|---|---|---|---|
| 1. Prove | W44 completes the dependency proof for each key: last-used 30 days, services, source, owner; founder answers whether the 10 Dec session was theirs | W44 evidence recorded; founder confirmation (if not recognised: containment path below) | none needed (read-only) |
| 2. Replace | Human applies `agent-access` (PR #481) in TEST after review, creates the SSO permission set for session start; run the checks in `ACCESS_MODEL.md` section 5 | Founder approval of the privileged access change; independent review by a family other than the implementer | Remove the module call and apply (roles hold no state); keep keys as they were |
| 3. Repoint | Merge the dependency-removal PRs (rows 2-4); remove the local profile from agent shells (`AWS_PROFILE` no longer defaults to it); agents switch to the new sessions | PRs green; `git grep` for the legacy account shows only intentional history | `git revert` of the PRs; restore the profile from the human's own backup |
| 4. Observe | 7 days with both paths available: daily check E/F from `CLOUDTRAIL_ATTRIBUTION.md` plus last-used for each key; no agent uses the key | zero use of the key by agents; any use is explained or fixed | none |
| 5. Deactivate (not delete) | A human, from a principal other than the key, sets the key to Inactive (`aws iam update-access-key --user-name <user> --access-key-id <KEY_ID> --status Inactive`) | W44 sign-off "no operational dependency" + founder approval recorded in the register | Same command with `--status Active` (instant) |
| 6. Remove | After 7 quiet days: delete the key (irreversible), then detach the administrator policy and delete the user (or close the account per the D-K retirement checklist); remove local profile files | Founder approval for the irreversible step; no failed-use alarms in step 4's 7 days | Not reversible after deletion: create a new scoped role instead (never a new admin key) |

Containment path (only if the 10 Dec session is not recognised): deactivate immediately at the human's decision, accept the breakage in row 1, review the management-side trail for the unknown source, rotate anything the key could reach, notify the founder first. This path skips steps 2-4 and does not need W44's no-dependency proof; the founder decides.

## 3. Acceptance checklist: no unsafe key retained
- [ ] No key with administrator rights is Active or exists (steps 5 then 6 done).
- [ ] No access key id or secret in any repo, PR, mailbox file, log or prompt history (secret scan by the existing gitleaks jobs plus a human check of local profiles).
- [ ] No `AWS_ACCESS_KEY_ID` secret in any Kiorly repo or environment; CI uses OIDC only.
- [ ] Credential report in each account shows no agent-used IAM user key.
- [ ] CloudTrail query E returns nothing after the cut-over date; query F shows no `IAMUser` principal used by an agent.
- [ ] Each agent session in a sample week maps to a claims-table task (query C).
- [ ] No agent role has IAM, Organizations, billing, KMS-policy or CloudTrail-change rights; no production access exists for any agent.
- [ ] Founder approvals recorded for steps 2, 5 and 6 with rollback.
