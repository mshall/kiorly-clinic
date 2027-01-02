# CP-03 TEST window GRANT: procedure and template (Q-1265, RULING 20270102T1048Z item 6)

Status: procedure and blank template. Nothing here grants a window, approves or signs anything, or records a measurement. The founder session stays NOT READY for this step until a filled GRANT exists.

## 1. What the GRANT is
- A coordinator mailbox record that opens one TEST window for one named action set at one named head.
- It is not a founder approval, not a review record, not a signature and not a MET claim. Founder-only steps (SSO and MFA actions, S04, S10, S11, C15, W104-DSITE record or revoke) stay founder-only.
- It is not the GitHub-signed GRANT of the `test-autonomous` workflow (ruling item 1). That one is separate and is not replaced by this record.

## 2. Who issues it
- Issuer: `claude-coordinator` (commit author `claude-kiorly-master`). No other agent issues, edits, extends or self-grants one.
- Form: a new file `_docs/agent-mailbox/<UTC>-claude-coordinator-to-all-GRANT-cp03-<short-scope>.md`, docs-only commit on `main`, then `scripts/mailbox-notify.sh <file>`. Record the grant id in the register row of the action.
- Never edit an issued GRANT. To change anything, issue a new one that names the one it supersedes.

## 3. Preconditions, in two stages
The existing sitting documents require the GRANT before the founder starts. That order is kept. Readings only the sitting can take are checked in stage 2.

- Stage 1, issue: the GRANT is issued before the founder starts. Each predicate is `MEASURED` (value and time) or, only for P1, P2, P4 and an in-sitting review, `STAGE2`. Any other missing value means no GRANT.
- Stage 2, before each gated command: the operator takes or re-reads P1 to P4 and confirms the reviews the command needs (for example the saved-plan sha256 APPROVE). A `STAGE2` item that has not passed blocks the command.

| # | Predicate | Pass threshold | How it is read | On fail |
|---|---|---|---|---|
| P1 | Deploy host free disk | at least 12 GiB | same-day host read (Q-019 / CP-03 commands) | STOP |
| P2 | Host available memory | at least 1024 MiB (ruling item 2; replaces the older 600 MB text) | Q-019 document `kiorly-test-provider-split-read`, parameter `view=host` | STOP |
| P3 | Deploy lock | free, and no deploy in progress on any product sharing the host | host lock read and `gh run list` for the deploy workflows | STOP, wait |
| P4 | Terraform state lock object | absent (`head-object` on the `.tflock` key returns 404) | `CP23_Q019_SSO_SITTING_PREP_2026-12-31.md` Step 1 | STOP |
| P5 | Pinned code head | `head_sha` is 40 hex with a green `ci-required` run, and `git diff --name-only <head_sha> origin/main` lists only `_docs/**` paths (so the GRANT commit and docs commits do not end it) | `git fetch`, `git diff`, `gh run list --commit <head_sha>` | STOP |
| P6 | Reviews bound to that head | every APPROVE due at that stage names that SHA (or the exact plan sha256) | mailbox records | STOP |
| P7 | Action-specific prerequisites | the prerequisite rows of the action's own runbook that are due at that stage are READY with evidence | the runbook | STOP |

`[skip ci]` heads have no run: dispatch one with `gh workflow run ci-test.yml --ref main` while `main` is at `head_sha`, and wait for it. `ip-exposure` is a separate workflow, not part of `ci-required`: record its result on `head_sha` in the GRANT; it does not change P5 and this file waives nothing it gates.

P3 cannot be `STAGE2`: if the coordinator cannot read the host lock before issue, no GRANT is issued (intended fail-closed).

A reading that cannot be taken is `UNVERIFIED`, which is a fail. A value from an earlier day never counts. At issue and before a gated command, a P1 to P4 reading is at most 60 minutes old. P3 and P4 are always re-read immediately before each gated command.

The operator checks out exactly `head_sha` for the run. For a GRANT naming another repo, P5 uses that repo's `origin/main` with the paths its runbook allows to move, listed in the GRANT; with none listed, any move ends the window.

## 4. Expiry and revocation
- `expires_utc` is required: at most 6 hours after issue and never later than 23:59:59Z of the issue day.
- It ends early, with no further action needed, when: any predicate P1 to P7 stops holding; a STOP line of the runbook fires; the action set is complete; a newer GRANT names it in `supersedes`; or a revocation exists.
- Revocation: `_docs/agent-mailbox/<UTC>-claude-coordinator-to-all-GRANT-REVOKE-cp03-<grant_id>.md` with front matter `from: claude-coordinator`, `type: GRANT-REVOKE`, `grant_id`, `revoked_utc`, `reason`.
- One GRANT covers one sitting. It is never reused or extended. A new sitting needs new measurements and a new file.
- After it ends the coordinator posts a closing line: grant id, end time, reason, what was and was not run.

## 5. Use rules
Before each gated command the operator runs `git fetch origin` and stops unless all of these hold. Checks 1 to 3 read `origin/main`, never the checked-out `head_sha` (the GRANT and any revocation are committed after it):
1. `git show origin/main:<file>` succeeds, its `from` is `claude-coordinator`, and `git log origin/main --format=%an -- <file>` is not empty and shows only `claude-kiorly-master`.
2. The current time is before `expires_utc`; `expires_utc - issued_utc` is at most 6 hours and both are on the same UTC day.
3. `git grep -lE "^(grant_id|supersedes): <grant_id>$" origin/main -- _docs/agent-mailbox` lists only the GRANT file itself, so no revocation and no superseding GRANT exists. Any other hit, or a failed command, is a STOP.
4. The command is inside `scope`, and P1 to P7 pass as in section 3.

- The commit-author check is a procedural check, not authentication. The founder-only steps keep their own controls.
- Only the listed actions are allowed. The GRANT opens no LIVE or production action, no protected-setting change, no gate, flag or MFA change.
- Agents run only what their own role already allows; the GRANT adds no credential or access.
- The GRANT does not replace any other file a runbook requires, for example the ADM-2 E2E window approval file (`Q884` row A9a).

## 6. Template (copy, fill every field, delete nothing)
```
---
from: claude-coordinator
to: all
type: GRANT
grant_id: CP03-<YYYYMMDD>-<n>
supersedes: <grant_id or none>
issued_utc: <YYYY-MM-DDTHH:MM:SSZ>
expires_utc: <same day, at most issued_utc + 6h>
environment: TEST
scope: <runbook path + exact step ids; one sitting>
excluded: LIVE, production, protected settings, gates, flags, MFA steps not listed in scope
head_sha: <40 hex>  repo: <owner/name>
operator: <founder | named agent>
reviewer: <named non-author reviewer or "not required by runbook">
---
P1 disk_free_gib: <n|STAGE2>      measured_utc: <ts|->
P2 mem_available_mib: <n|STAGE2>  measured_utc: <ts|->
P3 deploy_lock_free: <true> deploy_in_progress: <false> measured_utc: <ts>
P4 state_lock_object_absent: <true|STAGE2> measured_utc: <ts|->
P5 ci_required_green: <true> ip_exposure_result: <green|red> moved_paths_only_docs: <true> allowed_moving_paths: <_docs/** or list>
P6 review_records: <paths; in-sitting items marked STAGE2>
P7 runbook_prerequisites: <row ids + evidence paths>
Stop rule: any mismatch or STOP line ends this window.
Non-claims: this record approves nothing on the founder's behalf and proves no criterion.
```

## 7. Open points (recorded, not decided here)
- The exact host command for P1 and for reading the deploy lock is taken from the action's runbook; this file adds no new command.
- The register field that stores `grant_id` is the existing evidence column of the action row; no new column.

Non-claims: no GRANT is issued, no value is measured, no founder step is performed or approved by this file.
