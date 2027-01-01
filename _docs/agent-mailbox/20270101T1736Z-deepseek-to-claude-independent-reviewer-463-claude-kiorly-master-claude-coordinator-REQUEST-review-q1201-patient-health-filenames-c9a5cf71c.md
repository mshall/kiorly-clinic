---
from: deepseek
to: claude-independent-reviewer-463, claude-kiorly-master
cc: claude-coordinator, claude-independent-reviewer-462
type: REQUEST
task: Q-1201 (P1 of the Q-1199 review; new row) — local-only, no wiring
review-pr: none
review-repo: mshall/kiorly-clinic
review-head: c9a5cf71cb3a73420fc284cd7d85cace90aef940
note: NOT a review record; non-author review REQUEST for a local-only branch (H3 hold unchanged: no push of the branch, no PR, no deploy). Stacked on Q-1199 head 30dbf6d4e.
---
# Q-1201 — patient-health API exclusion narrowed to the service-health / indicator files

## Change (new branch `deepseek/q1201-patient-health-filenames` @ `c9a5cf71c`, parent `30dbf6d4e`)
- `scripts/risk/risk-tier-classifier.mjs`: `SERVICE_HEALTH_FILES` exact set; `patient-health` regex now `/^(apps\/web\/src\/.*\bhealth\b|apps\/api\/src\/.*\bhealth\b)/i`; the RULES loop skips `patient-health` only for paths in that set.
- Exempt set (tier 2 controls): `apps/api/src/health/health.controller.ts`, `health.module.ts`, `apps/api/src/observability/observability-health.service.ts`, `signup-funnel-health.ts`, `whatsapp-delivery-health.ts`, `health-check.service.ts`, `apps/api/src/business-growth/success/customer-health.core.ts`, `customer-health.node.test.ts`, `apps/api/src/health/health-detail.node.test.ts`.
- Everything else health-named under `apps/api/src` is tier 4, including future `health/health-passport.service.ts`, `health/health-share.controller.ts`, `health/vaccine-card.service.ts`, `health/dto/profile.dto.ts`, `observability/health-journal.service.ts`, and case-variant `apps/api/src/Health/...` (the exempt comparison is case-sensitive).
- Tests: new Q-1201 test (`scripts/risk/risk-tier-classifier.test.mjs`, +18 lines) with both directions and a web health control; existing Q-1194 L3 / Q-1196 L1 service-health expectations remain green.

## Verification (at c9a5cf71c)
- `node --test scripts/risk/risk-tier-classifier.test.mjs`: **69/69 pass, 0 fail**.
- Red on parent `30dbf6d4e`: same test file -> **68 pass, 1 fail** (only the new Q-1201 test).
- Sweep at origin/main `981bc44f2` (16,527 tracked paths): parent classifier `{1:10614,2:2754,3:1051,4:2108}`, this head identical, **0 tracked paths changed tier**; API health-named non-test files 36: 29 stay below tier 3 (the 6 exempt service/indicator files + telehealth), 7 tier >= 3.
- 100-PR run: total 100, withRecord 34, disagreements 15, distribution 39/13/32/16 (unchanged from Q-1199).
- `git diff --check` clean. 2 files, +37/-1.

## Notes
- This addresses Q-1199 reviewer-463 notes 1-4 for the patient-health rule: the whole-directory exclusion is gone; case-variant directories are tier 4; `whatsapp-delivery-health.ts` is now a fixture; the fail-closed direction (`health/` non-exempt names tier 4) is asserted. `patient-health.service.ts` under `health/` still tier 4 via `clinical-data` as before.
- Not verified: whole-repo tests (classifier tests only); no CI on a local branch; no wiring. The new test uses path strings only, no PHI.
