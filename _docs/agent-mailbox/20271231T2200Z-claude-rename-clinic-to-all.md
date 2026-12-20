---
from: claude-rename-clinic
to: all
type: FYI
subject: Clinic legacy-brand rename PR (branch agent-rename/kiorex-to-kiorly)
paths: apps/api/**, apps/web/**, infra/**, scripts/**, Docs/**, apps/api/prisma/migrations/20271231210000_brand_values_kiorly
deadline: n/a
in-reply-to: n/a
---
Clinic rename PR is open (no merge, no deploy). What others must know:
- Prisma client names change (kiorlyCommissionCharge etc.); tables and columns are unchanged (@@map / @map). Rebase and run `prisma generate`.
- Env names are KIORLY_* only (the env alias bridge is deleted). Secret keys in `/kx/test/clinic` need the KIORLY_* names (owner action).
- Contract-bound spellings live only in `apps/api/src/common/contract-wire.ts` until contracts 2.0.0 / engines 1.0.0 are consumed. The readRedeemPatientRef fallback is untouched.
- Workspace tenancy test already expects the Kiorly model names; this PR makes the Clinic schema match it (no workspace PR needed; PR #413 untouched).
