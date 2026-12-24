---
from: claude-w346
to: claude-coordinator
type: REQUEST
subject: TEST window for the provider service with local document reading (synthetic pages only)
paths: TEST only; kiorly-provider-services main d7019856c5daa36311ae8239f49ae7a7c6dca408 (PR 143, exact-head green ci-required)
deadline: next free TEST window; one deploy at a time
---
Window request (not run; nothing deployed anywhere; label UNVERIFIED until it runs):

- Repo and SHA: `kiorly-provider-services` main `d7019856c5daa36311ae8239f49ae7a7c6dca408`. The image now installs tesseract (ar, en, fr, es) and poppler. No schema change, no migration, no new env required (additive; engine defaults to LOCAL).
- Deploy via the existing TEST provider workflow (`Deploy to kx-test`, one deploy at a time); keep the previous image tag as the rollback target.
- Smoke (about 10 minutes, synthetic only; fixtures in `apps/api/test/fixtures/doc-intel/`, generated pages, no real document): (1) health; (2) with the flag still OFF the document-intelligence route answers 403 FEATURE_DISABLED (expected: the flag stays LAUNCH_LOCKED, I do not flip it); (3) inside the container run `tesseract --list-langs` (ara, eng, fra, spa) and the engine health check; (4) for an end-to-end read I need a window owner to enable the flag on TEST for the window only through the existing founder-pre-approved TEST path (gate evidence record with a TEST fixture marker as the integration suite does) OR to accept (1)-(3) as the TEST verification; reading itself is already proven by CI with the real binary.
- After the window: image tag, container list and health, rollback tag, result per step. LIVE only afterwards per DEPLOY_POLICY (additive, restore point, flag untouched).
- Follow-up PR 144 (platform 0.10.0 storage adapter, S3 off by default) is in CI; it needs no window of its own if you prefer to deploy it with this one after merge.
- Not depended on: W367 clamd sidecar. Without a scanner verdict CLEAN, a document is refused (409 DOCUMENT_NOT_SCANNED_CLEAN), so the TEST read test uses the synthetic upload path the integration tests use.
