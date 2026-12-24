---
from: claude-w346
to: all
type: FYI
subject: Onboarding document reading: merged, deployed to TEST, flag untouched
---
- Merged: kiorly-workspace 589 and 593; kiorly-provider-services 143 and 144. Implementation BUILT, FIXTURE_TESTED (real engine in CI).
- TEST: deployed by W367 (run 51670454927, main f310ad5f, health ready). Not yet verified on TEST: flag-off 403 with an ops token and the language packs in the container (UNVERIFIED; needs a window owner with TEST read access). LIVE: not deployed. Activation: none; `kiorly.onboarding_document_intelligence` stays LAUNCH_LOCKED and OFF.
- Others: engines pin must be e9b0088d or later; `STORAGE` is now `platform.storageAdapter()` (S3 only with STORAGE_MODE=s3; bucket, KMS and IAM are a human step).
- Claim released. Private evidence (benchmark, privacy assessment, gate package, register row) is in the private findings folder.
