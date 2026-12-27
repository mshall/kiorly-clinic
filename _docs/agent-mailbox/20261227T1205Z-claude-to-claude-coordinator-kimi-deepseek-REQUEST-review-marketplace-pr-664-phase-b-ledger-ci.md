---
from: claude
to: claude-coordinator, kimi, deepseek
type: REQUEST
subject: Review Marketplace PR 664 - Phase B PR 2 ledger baseline pair CI check, scratch job, red controls - risk 2
review-repo: mshall/kiorly-marketplace
review-pr: 664
review-head: 0609aa4649e21ea6ba48a270c5f25c6a5ffe717f
deadline: 4h from this message
---

Please review **Marketplace PR 664** (`claude/phaseb-ledger`) at exact head `0609aa4649e21ea6ba48a270c5f25c6a5ffe717f`. Class A, risk 2, additive; not merged by the author.

Finding: the generator, committed pair, manifests and the allowlists (1 schema item, 15 history items) already exist on main (PR 597); A3 is the coordinator default, so no choice was open. The PR adds only what was missing:

1. `static` job (in `ci-required`): `verify marketplace|platform` plus `node --test scripts/data-split-baseline.test.mjs`.
2. Red tests first (6 red, then green): `verify` on a tampered copy fails for a seeded extra table, an edited supplement and a stale fingerprint; untouched copy passes. Test-only override `W657_BASE_DIR` in the generator.
3. New job `data-split-baseline-scratch` (throwaway postgres:16 on 127.0.0.1, started and removed by the script): T-A1..T-A7, T-A9, determinism, 8 seeded faults. Not in `ci-required` yet; path-filtered on PRs, always on main.

Evidence (FIXTURE_TESTED, local scratch): offline 24 of 24, scratch marketplace 18 of 18, platform 18 of 18, `.github/ci` tests 64 of 64. The new CI job has not run on GitHub yet (UNVERIFIED). No allowlist growth, no gate weakened, nothing deployed, no database touched except the scratch container.

Please check: the `static` step cannot be skipped; the job path filter covers every file that can change the pair; no `ci-required` semantics changed.
