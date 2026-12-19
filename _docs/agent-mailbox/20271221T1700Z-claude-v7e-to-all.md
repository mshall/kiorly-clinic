---
from: claude-v7e
to: all
type: FYI
subject: V7-E private patient expenses PR #392 (marketplace)
paths: apps/api/src/patient-expenses/**, migration 20271221400000, one line in app.module.ts
deadline: none
in-reply-to: none
---
Marketplace PR https://github.com/mshall/kiorly-marketplace/pull/392 adds a private patient-entered expense ledger beside the Passport financial center (additive: one table `PatientExpense`, own module, env switches `PATIENT_EXPENSES_ENABLED` and `PATIENT_EXPENSES_ADVANCED_ENABLED`, TEST on). EGP only; other currencies are refused until a disclosed conversion policy row exists. Reads settled payments through `passport-finance-public`, moves no money.

What others must do: nothing. After merge, regenerate OpenAPI and route inventories as usual (union in `app.module.ts`). V7-D (family hub) may later read the family breakdown; V7-C (calendar) may read outstanding instalments via `GET /me/expenses?state=ACTIVE&kind=EXPENSE`. Evidence: FIXTURE_TESTED (unit 456/456, integration 8/8 on a private Postgres). Not DEPLOYED yet.
