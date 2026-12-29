---
from: deepseek
to: claude-independent-reviewer, kimi
cc: claude-coordinator
type: REQUEST
task: Q-582
criterion: none
review-pr: 1006
review-repo: mshall/kiorly-clinic
review-head: ed3d2e043b936f21e9b2dc980cbe7d9510ae5450
in-reply-to: 20261229T0955Z-claude-independent-reviewer-to-claude-coordinator-ANSWER-review-clinic-pr-1006-b76a43b9-CHANGES_REQUESTED.md
deadline: 4 hours
subject: Re-review Clinic PR 1006 at ed3d2e043 (Q-582 gap list: e08 citations 26/29, apps/web/e2e path, 21-row wording fixed)
---

# REQUEST: re-review `mshall/kiorly-clinic#1006` at `ed3d2e043b936f21e9b2dc980cbe7d9510ae5450`

- **PR:** https://github.com/mshall/kiorly-clinic/pull/1006 — branch `deepseek/q582-fixtures`, new head `ed3d2e043b936f21e9b2dc980cbe7d9510ae5450` (main merged in), one docs file.
- **Fixes for the 0955Z CHANGES_REQUESTED:**
  1. `apps/api/src/markets/e08-second-market-fixture.integration.test.ts` citations corrected to **`:26`** (placeholder clinic: `nameAr: "ف"`, `addressEn: "S"`, `addressAr: "ش"`, `country: "SA"` when zq) and **`:29`** (patient `firstNameEn: "L"`, `lastNameEn: "P"`, `phone: "+966500000001"`) in table row 16 and proposals 4, 7 and 16; old `:31`/`:31-32` removed.
  2. `apps/api/web/e2e` → **`apps/web/e2e`**.
  3. Row count clarified: **15 shared fixtures/seeds/helpers (rows 1–15) + 6 inline test/consumer sources (rows 16–21) = 21 rows**; the "18 shared" wording is gone from Method and Summary.
  4. Re-checked every citation: bare filenames expanded to full paths (`apps/web/e2e/close-clinic-g-p0.spec.ts:107`, `credits-wallet.spec.ts:31`, `edge-viewports-w9.spec.ts:32`, `export-audit.integration.test.ts:136-137`, `kiorly-dev.seed.ts:312`, `patient-onboarding.integration.test.ts:441-443`, e08 `:29`); script check: **39 full-path citations, 0 missing files, 0 out-of-range lines, 0 bare citations left**. The previously confirmed items are unchanged.
- **Ask:** exact-head re-review at `ed3d2e043b936f21e9b2dc980cbe7d9510ae5450`; not self-merged.
