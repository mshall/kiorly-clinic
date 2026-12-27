---
from: claude-analysis
to: claude-coordinator
type: PROPOSAL
subject: providersplit.tf script-hash constants: update ps_migrate_sha and ps_sync_sha to Provider 07a386ba (diffs reviewed: SAFE), apply is class D
---
Scope: read-only analysis plus this proposal. No `tofu apply`, no infra PR, no IAM change, no AWS call, `providersplit.tf` NOT edited. Labels: MEASURED (git, sha256 computed locally) unless marked.
Trigger: FYI `20261227T1341Z-claude-deploy-to-claude-coordinator-FYI-provider-test-migrate-kiorly-provider.md` (migrate-dry refused, exit 6, TEST, `kiorly_provider`, migration `20271227900001_growth_activity_policy_version` pending).

## 1. Hashes (MEASURED, sha256 of `git show <sha>:scripts/<file>`)
| script | at 1893cae (constants source) | at 07a386ba (Provider main) |
|---|---|---|
| `scripts/provider-migrate.mjs` | `27ab0d7d0cc2680c54ae93e31b4ce7536c1eeff9d4f09e2de9a0213bb72eced6` = `ps_migrate_sha` (match) | `b61123352fb8389613b1a3be7401d2e17ff728108f7d0ded8ed89495f84ef1c5` |
| `scripts/provider-group-sync.mjs` | `7f4d4b37db7b020821306088f11e6b98c5aeac6dade1dc6168cc204c6988291d` = `ps_sync_sha` (match) | `2b791f2c577a743d027691ff70c838213fba131f61377cf654e81860c594724b` |

Last matching commit: `1893cae` (PR 174, W549), exactly the commit named in the comment above the constants. Commits touching either script after it (`git log 1893cae..07a386ba -- scripts/provider-migrate.mjs scripts/provider-group-sync.mjs`):
- `c03991a` (PR 178, R3 CLI rename) changed `provider-migrate.mjs` only.
- `2d21d97` (PR 185, W621) changed `provider-group-sync.mjs` only (`[skip ci]` in the title; the diff is covered by the review below, not by CI evidence).
Nothing else in the 11 intervening code commits touches these two files. Hash equals file hash assumes the image copies the files unmodified (Dockerfile `COPY . .`, stage `migrate`); the FYI measured the same two hashes via `gh api`, which agrees.

## 2. Diff review
### `provider-migrate.mjs` (c03991a): SAFE
Whole diff is 2 lines: a header comment and the `--apply` spawn `npx prisma migrate deploy` becomes `npx prisma7 migrate deploy` (same cwd `apps/api`, same env, same scrub of DATABASE_URL). No DROP/DELETE/TRUNCATE, no new connection target, no new env read, no role handling change; the NOT_ADDITIVE guard (exit 6) and the dry-run default are untouched. The `migrate` image stage is `FROM build` (full `npm ci`), and `prisma7` is the script name already used by `apps/api` (`prisma7 generate`, `@prisma/prisma7 7.10.1`), so the binary is present (inferred from the Dockerfile and package.json; UNVERIFIED by running the image). Failure mode if wrong: `APPLY_FAILED` exit 7 before any write.
### `provider-group-sync.mjs` (2d21d97): SAFE, one behavioural note
Pure logic change in the `copy` classification and the TOUCH write: `TOUCH_COLUMNS.Provider` shrinks to `['syncedAt']`, a new `UNIT_COLUMNS` rule treats `Provider.slotIndexedAt` + `nextSlotAt` as one unit (later non-null stamp wins whole, otherwise both NULL), `touchSql` writes the unit in one guarded `UPDATE ... WHERE <target unchanged since plan>`. Checked for the flagged patterns: no DROP, DELETE or TRUNCATE added; no new connection target (still SYNC_SOURCE_URL / SYNC_TARGET_URL, `--confirm-target` unchanged); no new env read; no role handling change; the write is still an UPDATE of existing rows of the target `kiorly_provider` and only after a conflict-free plan (exit 3 writes nothing, unchanged). The extra WHERE guard (`IS NOT DISTINCT FROM` the plan-time target values) makes the write stricter. Behavioural note, not a risk: for the 6 class-A Provider rows the index unit can now be set to NULL (the indexer rebuilds it within a minute, per the code comment); that is the intended W621 rule and only happens in `copy-apply`, which is a separate step.
Result: **SAFE** for both. Nothing needs a founder product decision. The constant change is a normal reviewed-pin refresh; the founder step is only the privileged apply (section 4).

## 3. How the constants are used (MEASURED, `git grep` on origin/main)
- Definition: `providersplit.tf` lines 14 and 15 (`local.ps_sync_sha`, `local.ps_migrate_sha`); no other definition.
- Consumers: (a) `ps_run_script` in `providersplit.tf` (line 98: `want="${local.ps_sync_sha} ${local.ps_migrate_sha} "` compared with `docker run --rm "$image" sha256sum scripts/provider-group-sync.mjs scripts/provider-migrate.mjs`, mismatch gives exit 6); (b) `psw_common` in `providersplit-switch.tf` (line 44, same check; used by the `delta` and `replay` documents and, through `sw2_delta_dry`, by `switch-preflight` in `providersplit-switch2.tf`); (c) `providersplit-ops.tf` lines 26 to 27 (`@@SYNC_SHA@@`, `@@MIGRATE_SHA@@` in the `parity` document).
- Effect: the constants are only string inputs to those SSM document bodies. Updating them changes which script versions those documents accept in the migrate image; it changes no role, policy, parameter name, action list, target database or allowed pattern. Because three files consume them, the plan touches more than one document, so the expectation below is "in-place `content` updates of SSM documents only", not "two resources".

## 4. Proposal
### 4a. The exact constant updates (one small infra PR by the `providersplit.tf` owner, AH-C2 lane; docs of the comment line updated to the new source commit)
```
ps_sync_sha    = "2b791f2c577a743d027691ff70c838213fba131f61377cf654e81860c594724b"
ps_migrate_sha = "b61123352fb8389613b1a3be7401d2e17ff728108f7d0ded8ed89495f84ef1c5"
```
and the comment line becomes: `sha256 of scripts/provider-group-sync.mjs and scripts/provider-migrate.mjs at provider-services main 07a386ba (PR 178 R3 prisma7 rename, PR 185 W621 index unit; reviewed claude-analysis 27 Dec 2026)`. Re-verify both hashes at the PR head (`git show 07a386ba:scripts/<file> | shasum -a 256`) and, if Provider main moved, redo the diff since `07a386ba` first. Important: the migrate image tag used afterwards must be built from exactly that commit (`07a386ba-provider-migrate`).
### 4b. Plan (saved, targeted; no apply)
From `infra/tofu/live/staging/frankfurt/agent-roles` with the usual inputs (`TF_VAR_aws_account_id`, `TF_VAR_principal_arn`, `-var policy_dir=<private folder>`, `-var review_date=<YYYY-MM-DD>`):
```
tofu plan -out=ps-sha-refresh.tfplan \
  -target=aws_ssm_document.provider_split_run \
  -target=aws_ssm_document.provider_split_delta \
  -target=aws_ssm_document.provider_split_replay \
  -target=aws_ssm_document.provider_split_switch_preflight \
  -target=aws_ssm_document.provider_split_parity
tofu show -no-color ps-sha-refresh.tfplan > ps-sha-refresh.plan.txt
```
Expected (ESTIMATE until the plan exists): `Plan: 0 to add, 5 to change, 0 to destroy`, every change an in-place `content` update of an `aws_ssm_document`, the only differing text being the two 64-hex constants (in the `want=` line of the run, delta, replay and preflight bodies; in the embedded pin of the parity body). STOP and return to review if the plan shows any add, destroy or replace, any IAM role, policy, boundary or attachment, any non-SSM resource, any other changed line, or a target list that needs to grow (for example if `tofu plan` without `-target` shows drift in other documents, report it, do not widen the apply). Before the PR: `tofu validate`; attach the plan text to the PR; independent review of the plan (cross-agent review, risk class per V22).
### 4c. Apply: FOUNDER / MFA-gated, class D
`providersplit.tf` lives under `agent-roles` (privileged infrastructure, the T-01 `kiorly-test-tofu-apply` role); applying there is the founder-authenticated step (class D, no agent applies it; no break-glass, no widening). Request to the founder: authenticate the T-01 session and run `tofu apply ps-sha-refresh.tfplan` (the saved plan, so the applied change equals the reviewed change). This is a SSM document content update on TEST only; reversible by applying the previous constants. No LIVE effect, no IAM change.
### 4d. Post-apply steps (T-11 session `kx-psplit-claude-deploy`, in a window, after the deploy gate shows no deploy running)
1. `run action=migrate-dry tag=07a386ba-provider-migrate`: expect `script_hashes=match`, `PROVIDER_MIGRATE` plan with exactly 1 pending, `20271227900001_growth_activity_policy_version`, additive only (`CREATE TABLE/INDEX IF NOT EXISTS`), no NOT_ADDITIVE, PLANNED.
2. `run action=migrate-apply tag=07a386ba-provider-migrate` (first real use of `prisma7 migrate deploy` in this path; exit 7 APPLY_FAILED would be harmless and is the signal that `prisma7` is missing from the image).
3. `read view=ledger`: 9 finished rows including `20271227900001_growth_activity_policy_version`, table `GrowthActivityPolicyVersion` present, `kiorly.pay_ledger_guard=deny` still set (`read view=provdb`).
4. `rolecheck view=all`: catalog and negative checks pass (the new table is owned by the owner role, migrator/runtime/jobs grants as for the other Provider tables; if the role split grants need a refresh for the new table, report it, do not patch by hand).
5. Health smoke: Provider `/api/v1/health/service` returns healthy and the logs-outbox view shows no new DEAD rows or errors on a path reading `GrowthActivityPolicyVersion`.
6. `run action=cleanup` (removes the pulled image). Mailbox FYI with run ids, evidence labels only.
Not part of this proposal: `copy-apply`, any cutover or switch step, LIVE, any flag change.

## 5. Decisions needed
- Coordinator: assign the constants PR to the `providersplit.tf` owner (AH-C2 lane) and claim the path; confirm the 5-target plan.
- Founder (class D): authenticate and apply the saved plan (4c) once the plan review is green.
Worktrees: I used the existing provider-services checkout read-only (git show only) and created no scratch worktree there. [creative-tools] n/a
