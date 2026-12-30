# Q-732 / D2-G1 — agent-roles plan checker and CP-23 step 3 (D2) evidence status

**Date:** 2026-12-31 (read at Clinic `origin/main`; no AWS call, no state read, no secret read, no apply, no SSM document, no lock or state write).
**Rows:** Q-732 (BLOCKED), Q-448/D2-G1 (NEW ROW), CP-23 step 3 = item 7 of `FOUNDER_ACTION_CHECKLIST_2026-12-30.md` (31 Dec block).
**Status:** checker BUILT + FIXTURE_TESTED (12/12); the step 3 **plan is still NOT recorded** and cannot be produced by an agent read-only route (see "Exact missing input"). D2 step 3 stays **NOT READY**; nothing about it is claimed applied or TEST-verified.

## 1. Why this note exists

The 31 Dec reconciliation changed D2 step 3. The older "1 add / 0 change / 0 destroy" expectation covers only
`kiorly-test-platform-split-rolesplit` and is **stale**: the directory `infra/tofu/live/staging/frankfurt/agent-roles/` now declares
many more resources. The checklist rule that does not move is:

> **0 destroy, and every add or change is a named `aws_ssm_document`; any other resource type stops the apply.**

The founder/coordinator step is still open: no saved plan exists, no apply-owner ruling exists, the window/lock/disk readings are not
recorded. This note delivers the missing offline checker for that plan and states the exact input an agent cannot obtain.

## 2. Source expectation recomputed from the current tree (CODE-READ, static, not a plan)

At the head this note was written at, `infra/tofu/live/staging/frankfurt/agent-roles/` has 26 `.tf` files and **60 `resource` blocks**:

| Kind | Blocks | Instances in a plan (CODE-READ) |
|---|---|---|
| `aws_ssm_document` | 51 | 51 (each static name `kiorly-test-*`; e.g. `kiorly-test-provider-split-rolesplit`, `kiorly-test-platform-split-rolesplit`, `kiorly-test-marketplace-split-rolesplit`, `kiorly-test-provider-split-rolecheck`, the provider split/switch/ops/restore documents, the marketplace split documents, DB-split, triage, analytics, flags and pay-owner documents) |
| `aws_iam_policy.boundary` (`main.tf`, `for_each = local.roles`) | 1 block | 9 (one per role) |
| `aws_iam_policy.attached` (`main.tf`, `for_each` over role policies) | 1 block | 11 (apply has 3 policies; the other 8 roles have 1 each) |
| `aws_iam_role.this` (`main.tf`, `for_each = local.roles`) | 1 block | 9 |
| `aws_iam_role_policy_attachment.this` (`main.tf`, `for_each = aws_iam_policy.attached`) | 1 block | 11 |
| `aws_ssm_association` (`hosttriage-disk.tf`) | 2 | 2 |
| `aws_cloudwatch_event_rule`, `aws_cloudwatch_event_target`, `aws_sns_topic_policy` (`hosttriage-disk.tf`) | 3 | 3 |
| **Total** | **60** | **96 managed instances declared** |

So the old "1 add" cannot be the expectation. How many are **adds**, **in-place updates** or **already no-op** depends on the remote state
(`kiorex-tofu-state-staging-euc1`, key `staging/frankfurt/agent-roles/terraform.tfstate`) and on the four `TF_VAR_*` inputs — that is a
plan-time fact, not a source fact. The rule above is what the plan must satisfy, and the checker below is what enforces it.

## 3. The offline checker

`scripts/separation/agent-roles-plan-check.mjs` reads only `tofu show -json <saved plan>` and the sha256 of the saved plan file. It never
applies, never calls a cloud API, never reads a secret or a state file. Unlike the Q-736 provider-edge checker, it does **not** hardcode an
expected address list (the expectation is recomputed, as the checklist requires); it lists every named document add/update for review.

| Plan content | Verdict |
|---|---|
| Only `aws_ssm_document` creates and in-place updates, plus no-op entries (and data reads) | **PASS**, with exact add/update names and plan sha256 |
| No-op plan (already applied) | **PASS**, 0 adds / 0 updates / 0 destroy |
| Any delete | **STOP** (`DELETE`, counted as destroy) |
| Any replace (`delete+create` or `create+delete`) | **STOP** (`REPLACE`, counted as destroy) |
| Any create or update of another type (IAM role/policy/attachment, SSM association, event rule/target, SNS topic policy, ...) | **STOP** (`NON_DOCUMENT_CHANGE`) |
| Import / moved state (`change.importing`, `previous_address`) on any entry, even no-op | **STOP** (`STATE_CHANGE`) |
| `errored: true`, `complete: false`, non-empty `deferred_changes` | **STOP** (`PLAN_ERRORED` / `PLAN_INCOMPLETE` / `DEFERRED_CHANGES`) |
| Malformed entry / unknown action / no `resource_changes` | **STOP** / **INVALID** |
| In-place update | reports the **top-level keys that change only** — never a before/after value |

Usage (from the Clinic checkout):

```sh
node scripts/separation/agent-roles-plan-check.mjs --plan-json /tmp/agent-roles.tfplan.json --plan-file /tmp/agent-roles.tfplan
node scripts/separation/agent-roles-plan-check.mjs --plan-json /tmp/agent-roles.tfplan.json --plan-sha256 <64-hex> --json
```

Exit codes: **0 PASS**, **1 STOP**, **2 INVALID/USAGE**. The saved plan sha256 is computed from the plan file when `--plan-file` is given.

**Tests (MEASURED locally at this head, Node v24):** `node --test scripts/separation/agent-roles-plan-check.test.mjs` -> **12 pass, 0 fail**
(covers PASS add/update/no-op, no-op plan, delete, both replace forms, six non-document create types, non-document update with keys-only
output, mixed plan refused, import/move on create and no-op, errored/incomplete/deferred, malformed/unknown action/bad sha,
a 5-mutant set, and the CLI exit codes 0/1/2 + `--plan-file` hash + `--json`). Fixtures are in-memory; no AWS or state access.
CI runs `scripts/separation/*.test.mjs` (see `.github/workflows/ci-test-reusable.yml`), so this test is part of the hosted suite as well.

## 4. Exact missing input for D2 step 3 (why no agent can record the plan)

The plan requires reading the remote state object and decrypting it with KMS. Per the Q-732 BLOCKER (MEASURED read-only) and the
coordinator ruling `20261230T0338Z`:

- the agent apply role `kiorly-test-tofu-apply` is **explicitly denied** the state bucket `kiorex-tofu-state-staging-euc1` and
  `kms:Decrypt`/`kms:GenerateDataKey` on the state key (both `tofu init` and `tofu plan` fail before any plan exists);
- option **B** (default/admin profile) is **refused** — the admin/default profile is not an agent route;
- option **A** (grant the apply role the state bucket + KMS key and update the boundary/guard) and option **C** (founder runs the plan) are
  **founder-only**; Q-732 is registered as `REG-Q732-AGENT-ROLES-APPLY` (PENDING_APPROVAL).

So the exact missing inputs are:

1. **A saved plan** made by the founder SSO session (or an approved standing principal) in
   `infra/tofu/live/staging/frankfurt/agent-roles/`, plus its JSON and sha256 (commands below). No agent read-only route exists to make it.
2. The **four `TF_VAR_*` inputs** (TEST account id, principal ARN, private policy directory, review date) — private values, never committed.
3. **Apply-owner ruling** (founder SSO vs standing principal; D2-G2 / Q-449), and settling the option A/C route (Q-732).
4. **Item 6 prefix answer**: "prefix covers" for both `kiorly-test-platform-split-*` and `kiorly-test-marketplace-split-*` (founder SSO read
   of the private T-11 policy; no agent can read it).
5. **CP-03 window grant**, **host deploy lock free**, **at least 12 GiB free** on the TEST host — each MEASURED the same day (D2-G3 / Q-019 area),
   and the coordinator's same-day check.
6. The **agent-roles state backend** is confirmed CODE-READ as the Clinic staging bucket (`kiorex-tofu-state-staging-euc1`), not the TEST state
   bucket; `tofu init` must be pointed at it.

## 5. Exact founder commands (no values in this note; run in the founder SSO session)

From a current Clinic checkout, in `infra/tofu/live/staging/frankfurt/agent-roles/` (as already recorded in the Q-732 BLOCKER option C):

```sh
cd infra/tofu/live/staging/frankfurt/agent-roles
tofu init -input=false -backend-config="bucket=kiorex-tofu-state-staging-euc1"
# export the four TF_VARs (TEST account id, principal ARN, private policy dir, review date) in the session; never paste values in chat
tofu plan -out=/tmp/agent-roles.tfplan
shasum -a 256 /tmp/agent-roles.tfplan          # expected sha256 of the saved plan
tofu show -json /tmp/agent-roles.tfplan > /tmp/agent-roles.tfplan.json
node scripts/separation/agent-roles-plan-check.mjs --plan-json /tmp/agent-roles.tfplan.json --plan-file /tmp/agent-roles.tfplan
```

Send the checker's output (add/update names + sha256) to the coordinator; the coordinator/founder reviews the names, then (and only then)
the apply owner runs `tofu apply /tmp/agent-roles.tfplan`. Any STOP line means the plan is refused: do not apply it; a destroy, a replace,
a state change or a non-`aws_ssm_document` change needs a new decision, not a workaround. A PASS is necessary, not sufficient:
the apply-owner ruling, window grant, lock and disk readings (items 3-5 above) must also be recorded.

Expected readback after an approved apply: saved plan sha256; `tofu apply` exit 0 with the same counts (0 destroy); then a read-only listing
showing each `kiorly-test-marketplace-split-*` document **by name** (no content). Rollback: the documents are inert until a coordinator
window invokes them; reverse with a previous saved plan or leave them unused; never run a document with `action=apply` as a test.

## 6. Evidence labels

- Checker: **BUILT**, **FIXTURE_TESTED** (12/12, local Node run at the head of this note).
- Source expectation: **CODE-READ** (static count only, not a plan; no state read).
- Saved plan / apply / readback: **UNVERIFIED** — exact missing inputs listed in section 4; Q-732 **BLOCKED**; nothing applied; D2 step 3 **NOT READY**.
- TEST: **NOT_RUN**; LIVE: **NOT_TOUCHED**; activation: **UNCHANGED**.
