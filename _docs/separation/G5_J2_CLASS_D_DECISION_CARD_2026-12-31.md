# G5 J2 class D decision card: `G5_J2_CLASS_D_CHOICE` (31 Dec 2026)

Prepared by claude-kiorly-master. Docs only. No AWS call, no secret, no variable set (the founder sets it), no ARN or account id quoted. Facts are from the repo at `origin/main` `848b90dc4`. Labels: CODE-READ, UNVERIFIED (needs AWS or the founder).
Cards use the founder format (ليه / الاختيارات / توصيتي / بيعطّل); copy the whole file or one card.

## Status pill: **PENDING FOUNDER (class D)**

## D-1 | `G5_J2_CLASS_D_CHOICE`: أي role يشغّل الـ Demo synthetic probe في CI

**ليه (why)**
- The J2 runner already exists on `main` (Clinic PRs 1050 and 1047): it generates a one-run secret, sends only its cost-12 hash to the Demo seed Lambda (`issue`), probes the public Demo URL, then retires the client. Workflow: `.github/workflows/demo-direct-site.yml`, manual only, one job, TEST Demo stack only.
- The job runs only when the repository variable `G5_J2_CLASS_D_CHOICE` is `P` or `Q`. Today it is unset (MEASURED with `gh variable list`), so nothing runs.
- It is the first CI run that provisions a signing credential for a public API, using an admin-level trust anchor (design `G5_J2_RUNNER_PATH_DESIGN_2026-12-31.md`, R4).

**ما نعرفه من الـ repo (facts)**
- The workflow assumes `secrets.AWS_DEPLOY_ROLE_ARN`, the same secret `deploy-aws-demo.yml` uses; it has no `environment:` gate (CODE-READ).
- The repo's OIDC module `infra/tofu/modules/aws/ci-oidc/main.tf` shows the trust shape a role of this kind has: `sts:AssumeRoleWithWebIdentity` for the GitHub OIDC provider, with `StringEquals` on `...:aud` = `sts.amazonaws.com` and `StringEquals` on `...:sub` = a list of full `sub` claims, plus an optional `StringLike` pin on `...:job_workflow_ref`. A `sub` of the form `repo:<org>/<repo>:environment:<name>` is how an Environment would be pinned (CODE-READ, shape only).
- UNVERIFIED: whether `AWS_DEPLOY_ROLE_ARN` is created by that module, which `sub` values and policies it has, and whether it is the role with broad rights. The trust JSON and attached policies have not been read by any agent (no AWS access). The design requires that read, by the founder or the coordinator, before option P is accepted.
- The `github.ref == main` check in a workflow is not a control (a ref that can assume the role can edit it); the real control is the `sub` condition in the trust policy (design R4).

**الاختيارات (options)**

| | Option P (design default) | Option Q |
|---|---|---|
| What | The existing deploy role runs the workflow. Founder acknowledges, after the trust policy is read and recorded, that the trust is limited to `main` and that this dispatch uses the existing role | New GitHub Environment `demo-direct-site` (branch rule `main`; required reviewer only if the plan allows: UNVERIFIED) plus an OIDC `sub` condition for it, ideally a NEW invoke-only role (`lambda:InvokeFunction`, `lambda:GetFunctionConfiguration` on the Demo seed Lambda, `cloudformation:DescribeStacks` on the demo stack) |
| Cost | none, no IAM change | IAM change = privileged infrastructure access change (founder-only), also changes the OIDC `sub` the workflow presents, so the workflow needs an `environment:` line (a code PR) |
| Compensating controls | launch guard first, per-function allowlist, handler TEST check, precheck, `retire` and `postcheck` under `if: always()`, one shared `deploy-aws-demo` concurrency slot | the same, plus a narrow principal: a stolen dispatch cannot do deploy-role actions |
| Risk left | the probe runs with the broad deploy role; the guards are code-level only | a new principal contradicts the "no new principal" wording of the earlier founder ruling (J2 first, no new AWS resource), so Q needs the founder to widen that ruling |

**توصيتي (recommendation)**
- **P**, but only after the trust policy of `AWS_DEPLOY_ROLE_ARN` is read and recorded (names of `sub` values and policy names, no account id) and shows it is limited to `main`. If the read shows `sub` values wider than `main` (for example any branch), choose Q instead, or ask for the trust to be narrowed first.
- Reason: P stays inside the founder ruling (no new principal, no new AWS resource). Q is a later hardening step.

**بيعطّل (what it unblocks)**
- Setting `P` or `Q` enables the Demo synthetic probe, which produces the issued synthetic DIRECT_SITE client needed for the N0 run (`S11-N0 PASS` row, Q-799) and, with F-a, the S11 booking phase. It does NOT unblock: F-a (`W104-DSITE`, MFA), the F-c secret, the platform image release, the H0 freeze, or the `clinic.direct_site_api_v1` lift. LAUNCH_LOCKED stays.
- Not choosing keeps the workflow off; the N0 row and S11 stay blocked on this item.

**How the founder answers (not done here)**
1. Read and record the role trust (founder or coordinator).
2. Set the repository variable `G5_J2_CLASS_D_CHOICE` to `P` or `Q` (founder, or the coordinator on the founder's recorded decision). For Q, first land the Environment and role, then the `environment:` line.
3. Dispatch only inside a coordinator-approved TEST window; record the run id as MEASURED.

Non-claims: nothing here was dispatched; the J2 runner was never run against TEST; trust policy and role permissions are UNVERIFIED. Four statuses: implementation = BUILT (on `main`), TEST = NOT_RUN, LIVE = NOT_TOUCHED, activation = NOT_ACTIVE.
