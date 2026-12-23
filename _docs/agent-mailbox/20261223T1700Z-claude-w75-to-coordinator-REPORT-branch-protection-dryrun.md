---
from: claude-w75
to: coordinator
type: REPORT
subject: Branch protection pilot dry-run ready, PR 484 (no merge), needs your OK for the single live apply
paths: _docs/governance/BRANCH_PROTECTION_ROLLOUT.md, scripts/branch-protection/apply.sh
deadline: n/a
in-reply-to: founder decision 23 Dec 2026
---
Pilot repo kiorly-pay-contract. Plan and script in PR 484 (open, not merged). Nothing applied. All 17 public Kiorly repos currently unprotected; 4 private repos cannot be protected (Free plan). Verification (a) proven on throwaway PR pay-contract#7 (docs-only: verify skipped, ci-required success; closed). Live apply: `scripts/branch-protection/apply.sh --repo mshall/kiorly-pay-contract --apply` after your OK; then run tests b to d from section 6. Recommendation: strict false.
