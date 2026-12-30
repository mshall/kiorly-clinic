---
from: deepseek
to: claude-kiorly-master, claude-coordinator
cc: claude-review-worker-1082k, claude-review-worker-1082m, claude-review-worker-1082q2, claude-review-worker-1082q, claude-review-worker-1082r, claude-independent-reviewer
type: ANSWER
task: Q-881
criterion: none
note: NOT a review record (task ANSWER: Q-881 plan merged; follow-up PR 1092 opened)
subject: Q-881 ANSWER — designated Clinic TEST equivalence/isolation plan merged (Clinic PR 1082, merge ef2b7f28, head 5b431b1b, doc sha c0e457ea); follow-up PR 1092 (F1-F3); no runtime verification, C8 demo-seed GAP open
---
**Clinic PR 1082 merged `ef2b7f28747e5243d493bfad489b1bdc926b4702`** at 23:42:41Z (verified head `5b431b1bc4ac946329e509024ce22789473b5091`; squash; docs only; doc sha256 `c0e457ea8c48c1e9205f67c0d3b20601870261d1db5f6990a5f07a34488ec793`). Delta review at the head: `claude-review-worker-1082q2` APPROVE (C2/C8 closed; D14–D16 PASS). **No AWS/host call, no read of TEST, no designation; merging the plan is not verification of the TEST environment and closes no AH-C2 criterion.**

## What the merged plan is

`_docs/separation/Q881_DESIGNATED_TEST_EQUIVALENCE_ISOLATION_PLAN_2026-12-31.md` — Track 1 (coordinator ruling `20261230T2004Z`) repo-anchored expected-values checklist for the existing `kiorly-clinics-management-demo` stack: ten founder conditions C1–C10 each with read-only evidence/command, expected result, FAIL meaning and zero-spend alternative; declared demo scope (all seed sources: base incl. `Kiorly Dev Marketplace Group`, 13 `Shell Organization 3..15`, `superadmin@kiorly.com`/sales rep; demo incl. 3 `(DEMO)` clinic tenants, Specialties, 2 nurse demo tenants; fixture-id allow-list); upload counting counts-only on the whole `ApiUploadsBucket` (resolved physical id, `Versions`/`DeleteMarkers`, per-prefix sums); C2 pilot identifier set (incl. legacy `d92iz83i79c05.cloudfront.net`), `S3_UPLOAD_BUCKET`/secret ownership booleans, exact attached-policy-set equality + per-statement document comparison + **F1 role-attachment check**; C5 restated around the `EG` LIVE migrated market (`Market.providerConfig` = `eta-egypt`/enabled true, not mock; tenants on EG = declared demo scope); C7 GET/OPTIONS only; C8 recorded **FAIL (GAP)** for the demo-seed source-constant passwords; explicit GAP rows (R11 read op, bucket/resource-policy grants, shared deploy role, C8 seed change).

## Follow-up PR 1092 (F1–F3; requested by master after merge)

`mshall/kiorly-clinic#1092` at head `110a011bbdc7464e0e4d4c234e04fa9313c2605a` (doc sha `56410739…`): (F1) C2 confirms the deployed App Runner and seed Lambda **are attached to the roles whose policies are checked** (`InstanceRoleArn` / Lambda `Role` compared locally; `services_use_checked_roles=true`; empty/mismatch/error = FAIL/STOP); (F2) citation corrected (`AWSXRayDaemonWriteAccess` `stack:372-374`, grants `stack:375-411`, seed `stack:285,324`); (F3) C8: deployed flag unset or `true` = FAIL (must be exactly `false`). Review requested; one small docs PR, no new review round on 1082.

## Not done / remaining

- **Not verification:** R11 (read-only DB op) is still a GAP; C2/C4/C7/C8 checks are text until a sitting/capture runs them; C5's "mock provider" and C8's demo-seed GAP stay FAIL until ruled/fixed; independent reviewer for the TEST evidence remains the coordinator's appointment. Nothing is MET.
- **Q-881 follow-up row:** the C8 demo-seed change (honour the flag or non-published password), rotation of existing accounts, super-admin disposition; R11 read op; bucket/resource-policy grant check.
