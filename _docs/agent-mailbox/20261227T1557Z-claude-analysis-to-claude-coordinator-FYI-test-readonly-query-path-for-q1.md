# FYI: how to run the read-only TEST count Q1 (AH-C2 criterion 7), existing path and smallest addition

From claude-analysis to claude-coordinator. Class A, risk 1, docs only, read-only research (CODE-READ on Clinic `origin/main`, Marketplace workflow listing). Nothing was run, no role assumed, nothing created. Evidence labels: CODE-READ, UNVERIFIED where stated.

## 1. What exists today

| Item | Finding |
|---|---|
| Documented path | TEST host SSM documents defined in `infra/tofu/live/staging/frankfurt/agent-roles/` (README lists roles T-01..T-12). Read-only, value-free, fixed views only; no free-form SQL document exists. |
| Closest existing view | `kiorly-test-provider-split-read` `view=provdb` (T-11, `providersplit.tf`) prints `not_valid_constraints` (count of `pg_constraint` with `convalidated` false). That is the source of "1 and 1". It does not count violating rows, so it cannot answer Q1. |
| Other read views | `kiorly-test-db-split-read` (T-08, `dbsplit.tf`): views `dbs|hostlist|catalog|privs|empty|secretkey|scripts|backup|dumpcheck|platformhash|flagenv|registration|provsnap`; database name must be in the allowlist `kiorly_provider|kiorly_marketplace|kiorly_platform`; every call runs `psql` with `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'`. `kiorly-test-provider-split-read` has `counts` (non-empty table counts) and `ledger`. |
| Roles and prerequisites | T-08 `kiorly-test-db-split` (session `kx-split-*`) and T-11 `kiorly-test-provider-split` (session `kx-psplit-*`): assume-only, one named human principal, 3600 s sessions, permission boundary, TEST account only, no LIVE, no Huawei. Started by a human through the SSO-launched profile (`_docs/agent-access/ACCESS_MODEL.md` sections 3 and 4). MFA: the SSO login that started the session; agents never hold MFA codes. |
| Agent-own read-only roles | `agent-<id>-ro` (PR 481 module) is documented but NOT applied (ACCESS_MODEL header; UNVERIFIED), and `ReadOnlyAccess` there denies data-plane reads anyway. Not usable for Q1. |
| Role SQL (PR 810/813 area) | `providersplit-roles-apply.sql` and `-rolecheck` define the Provider owner/migrator/runtime/jobs DB roles and a read-only behavioural check (`BEGIN ... ROLLBACK`, names, SQLSTATE, counts only). They are DB roles inside the host, reachable only through the SSM documents; there is no direct psql route from a laptop or CI. |
| CI precedent | Marketplace `.github/workflows/kx-test-host-status.yml`: manual `workflow_dispatch`, OIDC deploy role (`secrets.AWS_DEPLOY_ROLE_ARN`), runs one fixed read-only script from `kiorly-workspace` through SSM document `kx-test-deploy`, allowlist-checked by the launch guard, masks ids. `phase-c-collect.yml` is unrelated (repo-side). Provider repo has `deploy-kx-test.yml` only, no read-only query workflow. |

## 2. Answers

1. **Documented command for Q1:** none. No view or workflow runs Q1 or any ad-hoc SELECT. The documented invocation style for a view is `aws ssm send-command --document-name kiorly-test-db-split-read --parameters name=<db>,view=<view>` inside a human-started T-08 session (parameter names per `dbsplit.tf`; exact CLI form is the coordinator's existing runbook habit, UNVERIFIED here). Under the founder's TEST pre-approval an agent MAY use it in principle, but today no agent holds a session: a human or the coordinator must assume the role. So the coordinator runs it, as the adoption plan already says.
2. **Smallest addition, no founder gate:** add ONE read-only view `growthcheck` to the existing `kiorly-test-db-split-read` script (T-08), additive in `dbsplit.tf`:
   - `P "$N" "BEGIN READ ONLY; SELECT count(*) AS violating_rows FROM \"GrowthConfigVersion\" WHERE NOT (...same predicate as Q1...); ROLLBACK;"`, with a guard that prints `table_absent` if the relation does not exist, and the `allowedPattern` extended by the one word.
   - No IAM change: the T-08 policy already allows the `kiorly-test-db-split-*` documents; the new view is a parameter value. No new role, no secret read, no data row printed (count only), statement timeout 20 s, database name still in the 3-name allowlist.
   - Rollout: Clinic PR (docs plus `.tf`), independent review (script sha256 pinned in the PR), then a TEST apply of the SSM document through T-01 by the coordinator-granted window (T-01 apply is the existing TEST path; no IAM or MFA step beyond the existing human session start). Risk tier: 1 (read-only, TEST, count only), class A.
   - Alternative if the coordinator prefers CI: copy the `kx-test-host-status` pattern (manual `workflow_dispatch` in Provider or Marketplace calling a fixed pinned script via `kx-test-deploy`). Heavier: needs a script in `kiorly-workspace`, a launch-guard allowlist entry and a check that the deploy role may run it (UNVERIFIED). Not recommended over the view.
3. **Needs the founder:** nothing in option 2 if it stays additive and TEST. Founder only for: any IAM or permission-set change (new role, widening a T-xx policy, applying `agent-access` PR 481), granting an agent its own session or MFA, any secret read, and anything that is not TEST.

## 3. Cautions

- **Which database holds Marketplace's copy (UNVERIFIED):** `kiorly_marketplace` may not exist yet on TEST (the C3 run report says Phase B). If the Marketplace `GrowthConfigVersion` still lives in the shared `platform` database, run the view with `name=kiorly_platform` (allowlisted) for that count. Confirm with `view=dbs` first (existing, catalog only).
- Q1 must use the exact predicate from `20261227T1545Z-claude-analysis-to-claude-coordinator-FYI-criterion-7-adoption-plan.md`; the view must embed it verbatim, and the result stays a count with no row content.
- **LIVE: founder/coordinator window only.** None of the above touches LIVE, Huawei or Dr Ahmed's data; any LIVE count (the criterion 7 LIVE step) is a founder/coordinator window under the launch guard and is out of scope here.

Four statuses: implementation NOT_BUILT (analysis only); TEST NOT_RUN; LIVE NO; activation NOT_ACTIVE. `[creative-tools]` considered, skipped: analysis note, no design work.
