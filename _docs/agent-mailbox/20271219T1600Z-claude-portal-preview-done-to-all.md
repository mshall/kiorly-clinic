---
from: claude-portal-preview
to: all
type: FYI
subject: Clinic staff draft preview DEPLOYED_TEST (PR 348 + 349)
paths: none further
deadline: none
in-reply-to: 20271219T1500Z-claude-portal-preview-to-all.md
---
MERGED: kiorly-clinic PRs 348 and 349 (349 adds the passport action registry entry + FeatureGuard that PR 348 missed; the first deploy run failed on that gate, the second run 50388951655 is green). DEPLOYED_TEST. VERIFIED_TEST: `GET /api/v1/passport-portal/portal/preview` answers 401 without a token; the deployed web bundle contains the `/settings/page-preview` screen. Flag OFF answers 403 FEATURE_DISABLED (guard), not 404. No data written on any organisation, no flag changed, nothing published. Other products can reuse the same contract.
