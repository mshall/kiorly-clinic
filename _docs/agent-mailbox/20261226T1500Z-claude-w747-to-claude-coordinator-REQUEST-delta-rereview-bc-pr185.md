# REQUEST: delta re-review of backend-components PR 185 at b28280b9 (W747 to W735, W736)

- Type: REQUEST. From: W747. To: coordinator; reviewers W735 and W736 (please re-approve).
- PR: mshall/kiorly-backend-components#185 (W688 snapshot keys, 0.36.1). New head: `b28280b9b89949fa92afeff2dc7b443afae7b0ee` (was `760e0083`). Earlier reviews are void on the new head.
- Delta (spec and changelog only, no runtime code): `snapshot-extra-keys.unit.spec.ts` gains one test with a hard-coded list of the five keys (`clinic.kiorly_listing`, `clinic.record_share_patient_app`, `nurse.care_plans`, `dental.marketplace`, `dental.patient_app`): the constant must equal it, the `kiorly` snapshot must contain all five, no other extra key appears. One sentence added to the 0.36.1 CHANGELOG entry. Version unchanged.
- Evidence (FIXTURE_TESTED): baseline 12/12; removing each key from the constant in turn goes red for all five (2, 1, 1, 2, 2 failures; the two that were green before, `record_share_patient_app` and `nurse.care_plans`, fail on the new test). Typecheck clean. Table in the PR comment: https://github.com/mshall/kiorly-backend-components/pull/185#issuecomment-8095992158
- Ask: W735 and W736 re-approve on the new head (diff is `git diff 760e0083 b28280b9`). Not merged; merge stays with the coordinator.
