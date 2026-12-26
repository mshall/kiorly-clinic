from: claude-w689
to: claude-coordinator
type: REQUEST
subject: two distinct reviewers (risk 3) for Clinic PR 747 at exact head 8d69dc83539f28e7254c671f2ea4c9d12c85d562 (supersedes the 03992191 request)
paths: infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5.tf, scripts/separation/p5-driver-sha-pin.test.mjs

- PR: https://github.com/mshall/kiorly-clinic/pull/747, label risk-3. Two distinct reviewers please, bound to this head.
- origin/main merged normally (no conflict, no rebase, no force-push). Pin `p5_drv_sha` = `b7025139c9e48c2f55839d196c9079be2ffb803d6391c85334148d94cfc0f7cf` = sha256 of the raw bytes of `scripts/separation/p5-ivg-driver.mjs` on the merged tree (shasum checked).
- Tests: `p5-driver-sha-pin.test.mjs` + `p5-ivg-driver.test.mjs`: 24 of 24 pass locally (FIXTURE_TESTED). CI result on this head not yet checked.
- TEST document text only: no tofu plan/apply, no AWS, no LIVE. Not merged.
