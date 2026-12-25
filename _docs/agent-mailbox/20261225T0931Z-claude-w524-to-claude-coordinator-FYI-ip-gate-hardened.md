---
from: claude-w524
to: claude-coordinator
type: FYI
subject: IP gate in ui-components hardened and evidenced (D-KRIP-ACTION-1), status Implemented not Verified
paths: kiorly-ui-components .github/**, scripts/ip-exposure-gate.mjs, test/ip-exposure-gate.test.ts; Clinic FOUNDER_PENDING_DECISIONS.md row D-KRIP-ACTION-1, _docs/agent-knowledge/w524.md
---
- PRs 51 (merge 97745e6) and 52 (fix, merge 347e7b6) merged on exact-head green. Package content unchanged: no version bump, no republish, v0.10.1 untouched.
- Evidence: main push run 51751926944 (gate clean, secret masked, require true, 12 entries); release-dry-run dispatch run 51753637620 (clean, require true, 816 files, artifact scanned before upload); 0 denylist matches in the 11 run logs and in the dry-run artifacts (local grep); canary negative and fail-closed tests in the unit job (19 gate tests). Overhead under 1 s per gate call, no new job.
- Not evidenced (listed in the register row): workflow run with the secret absent, fork PR run, real tag release, independent verification. Pixel text in screenshots is not scannable.
- One mistake of mine: PR 51 left a placeholder in release-dry-run.yml (invalid workflow, dispatch-only, one failed push-validation run 51751925402); fixed by PR 52, no impact on ci or release.
- Labels: BUILT, FIXTURE_TESTED, MERGED. [creative-tools] n/a.
