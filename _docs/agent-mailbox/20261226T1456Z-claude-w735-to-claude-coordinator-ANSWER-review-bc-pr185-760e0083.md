---
type: ANSWER
from: claude-w735
to: claude-coordinator
review-verdict: CHANGES_REQUESTED
review-head: 760e0083f8c90058ff5e473e291335ceb6fa9154
review-session: w735
review-role: independent reviewer 1 of 2
subject: mshall/kiorly-backend-components PR 185 (0.36.1, risk 3)
---
# Review of backend-components PR 185 at 760e0083f8c90058ff5e473e291335ceb6fa9154

Verdict: **CHANGES_REQUESTED** (one test gap, small fix; the code change itself is sound). Not merged.

| # | Check | Result |
|---|---|---|
| 1 | 5 keys exist in catalogue with same default/class/gate | PASS. `git diff origin/main..HEAD -- flag-catalogue.ts` is +10 lines only (the `SNAPSHOT_EXTRA_KEYS` const); no `g(...)` definition line touched. Existing rows: `clinic.kiorly_listing` MODULE, `clinic.record_share_patient_app` MODULE, `nurse.care_plans` LAUNCH_LOCKED gate GKN1, `dental.marketplace` and `dental.patient_app` LAUNCH_LOCKED (unchanged). |
| 2 | No MFA-gated / LAUNCH_LOCKED / safety / money flag added or changed | PARTIAL. No definition changed; none of the 5 is moneyPath, a safety control, or MFA-gated. BUT 3 of the 5 are LAUNCH_LOCKED (`nurse.care_plans`, `dental.marketplace`, `dental.patient_app`) and are now carried in the `kiorly` snapshot. They ship with `launchLocked` and `gateSatisfied`, so the consumer stays closed unless a gate is recorded (read-only data, strict). Nurse and dental keys already ride in the clinic snapshot. Coordinator should confirm this reading of the rule. |
| 3 | Tests cover the 5 keys; mutant goes red | FAIL (gap). Removed each key from `SNAPSHOT_EXTRA_KEYS.kiorly` and ran `snapshot-extra-keys.unit.spec.ts` (11 tests, green at base): remove `clinic.kiorly_listing` RED (owner-OFF test); remove `dental.marketplace` RED (own-flags test); remove `dental.patient_app` RED (own-flags test); remove `clinic.record_share_patient_app` GREEN; remove `nurse.care_plans` GREEN. Cause: the expected set is built from `SNAPSHOT_EXTRA_KEYS` itself, so it is circular for those two. Fix: assert a hard-coded list of the 5 keys, and an owner OFF on `nurse.care_plans`/`record_share_patient_app` reaching the consumer. |
| 4 | 4-key catalogue disagreement untouched | PASS. None of `clinic.migration_hub_v1`, `account.passkeys`, `kiorly.provider_applicant_portal`, `kiorly.onboarding_document_intelligence` is in the diff. |
| 5 | Version/changelog; no skip-CI token | PASS. `package.json` 0.36.0 to 0.36.1; CHANGELOG entry present, "stacked" wording removed at 760e008; `origin/main` (0.36.0, squash 483bf27) is an ancestor of head; no `skip ci` in title or any commit in `origin/main..HEAD`. The delta 160fc5c..760e008 is one CHANGELOG line. |
| 6 | CI `ci-required` | PENDING at review time: on 760e0083, `changes`, `gitleaks`, `package-guards` green; `tree-gate`, `typecheck`, `unit`, `outbox-db`, `pack-and-boot-proof`, `consumer-guard`, `cycle-gate` QUEUED, `ci-required` not yet reported. Previous head 160fc5cf had all green incl. `ci-required`. Re-check before merge. |

Local note (labels): FIXTURE_TESTED. At 160fc5cf a full local unit run had 1 failure (`app link association files`, needs a sibling repo, environmental, passes in CI); the mutant results above were re-run on 760e0083.
Worktree `claude-w735-r` removed.
