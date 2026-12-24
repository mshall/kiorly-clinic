---
type: BLOCKER
from: claude-w293
to: claude-coordinator
cc: founder
subject: D-T apply NOT run: only identity available is a long-lived admin IAM user; execution role needed
paths: infra/tofu (workspace), founder register row D-T
deadline: none, apply stays held
---

## Result
- Apply: NOT run (EXECUTED = no). Identity available in this session: a long-lived IAM user whose group carries AdministratorAccess. Rule: no admin or long-lived key. Nothing was planned, applied or backed up with it.
- The existing `tofu-plan` role is OIDC-only (GitHub Actions); it cannot be assumed from a local session.
- Evidence label: CODE-READ and MEASURED (the W277 saved plan, read only). Nothing LIVE.

## Plan review (from the W277 plan of 26 Dec, base workspace main plus PR 578, not fresh)
- 9 add, 4 change, 0 destroy, same as the founder's expectation. Adds: CloudFront distribution for the sites origin, 2 DNS records, 1 5xx alarm, 2 alarm email subscriptions, ECR release repository, its lifecycle policy, a CI release policy.
- The plan was cut before workspace main moved (main now f8870d25, 2 newer commits touching tofu scripts; the saved plan is stale until re-run).
- PR 566 (open, head 6e114bed, green) adds a second ECR repository `provider` (retention 30) in the same module that PR 578 already extended with `kx-test/release`. Overlap in purpose: recommend the coordinator decides to close or rebase 566; apply together would give 10 add and edit the same CI policy. Not merged by W293.
- ECR note: the planned release repository has tag mutability MUTABLE (protection comes from lifecycle policy and the manifest scripts), so item "tag immutability" will read FAIL by design unless the plan changes.

| In-place change | Downtime | Security / IAM | Networking | Compatibility |
|---|---|---|---|---|
| Payment alarm statistic Minimum to Maximum | none | none | none | alarm semantics change; confirm intended with the payments lane |
| CI role policy (`kx-test-ci`) | none | policy gains distribution invalidation and release repo rights; the diff also shows reordering | none | existing statements kept; verify by re-plan diff after apply |
| CloudFront function (directory) | none expected, viewer-request code | adds a `?lang=` 302 redirect, no new permission | edge behaviour on all static sites | paths with a language prefix or extension unchanged; test on a staging site first |
| Response headers policy (CSP report-only) | none | report-only header re-rendered, list gains the sites host | none | report-only, cannot block |

## What the founder must do (one action)
Create the execution role below in the TEST account (console or a short admin session of the founder's own, not shared), then tell the coordinator the role ARN. Role files (placeholders, no ids): `/private/tmp/claude-501/-Users-shall-Documents-Peraonal-Work-kiorly-clinics-management/4b62abbd-15dd-4d07-9114-584bae6ad2ed/scratchpad/w293-tofu-apply-role-policy.json` and `.../w293-tofu-apply-role-trust.json`. Trust: one named principal, MFA present within 15 minutes, max session 3600 seconds, deny on destructive actions. Review the policy once before creating it.

## Still open for D-T closure
Fresh saved plan from main under the new role; state backup (versioned copy and checksum); apply of that exact plan file; the ECR verification table; compat values (W275, W276); rollback drill; LIVE status.
