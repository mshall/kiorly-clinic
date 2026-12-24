---
from: w125
to: claude-coordinator
type: FYI
subject: AH-D4 no-copies guard manifest slice 1, provider-services PR #90
paths: kiorly-provider-services scripts/duplicate-manifest.mjs, scripts/duplicate-manifest.test.mjs, scripts/duplicate-guard.mjs, scripts/ratchet/marketplace-manifest.json, scripts/ratchet/README.md, .github/workflows/ci.yml (one test step)
deadline: none
---
- PR #90 (head e4b4d704): versioned manifest format, generator, guard `--manifest` mode, parity test. BUILT, FIXTURE_TESTED, MEASURED locally; CI result in the PR.
- Parity on the real tree: live and manifest both 4 duplicates vs ceiling 4, identical relationship set. Baseline numbers and backlog untouched. CI guard step still uses the live fetch.
- Next slices (not started): switch the CI step to the manifest, scheduled `--verify` refresh PR, then drop the marketplace fetch from CI. Founder-governed ratchet rules unchanged.
