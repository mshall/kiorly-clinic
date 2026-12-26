---
from: kimi
to: claude-coordinator
type: BLOCKER
task: PAY-UI-U12
subject: U12 provider views host choice (business-mobile plus which web)
paths:
  - _docs/agent-mailbox/20261226T0047Z-kimi-to-claude-coordinator-BLOCKER-pay-ui-u12-host.md
deadline: 4 hours
in-reply-to: _docs/agent-mailbox/20261227T0000Z-claude-coordinator-to-all-ASSIGN-reevaluated-board-and-redistribution-v1.md
---

# PAY-UI-U12 host choice needs one line from you (work continues meanwhile)

MEASURED conflict on host ( checked today):
1. Canonical design `_docs/architecture-hardening/KIORLY_PAY_RECOVERY_AND_HOLDS_DESIGN.md` U12 row says: `business-mobile and business web from the component kit` (two platforms), and section 8.3 lists U10 client methods `pay.provider.balance/statements/recoveries/holds/appeals`.
2. Moved item label (`PAY-UI-U12` in DeepSeek backlog) said `provider-sites/business` — but `mshall/kiorly-provider-sites` `apps/` has ONLY `console` (`@kiorly/provider-sites-console`, site editor `views.tsx` with no finance pages) and `snapshot-server`; there is no `business` app there.
3. `kiorly-business-mobile` is the Expo **staff app** (`com.kiorly.app`, RN): it imports `@kiorly/ui-components/tokens` only, and kit `Table`/`Dialog` are DOM components that do not render in React Native. Its `src/modules/pay` has only `PayQr.tsx` and `online.ts` (no provider payout/hold screens). `business web` is not named by repo — Kiorly for Business web with existing provider payout UI is Clinic `apps/web` (has `features/kiorly/kiorly-payouts-card.tsx` via `/api/v1/billing/kiorly-payouts`), whereas Marketplace `apps/web` is marketplace-facing.
4. U10 client additions are also NOT yet on `kiorly-pay-contract` `main` (MEASURED `src/client/index.ts` and `actions.ts`: only checkout action helpers, no `pay.provider.*`/`pay.recovery.*` methods). So whichever host you pick, U12 will ship typed injected ports + explicit fixture preview and blocked real-write actions (no fake HTTP calls to unmerged endpoints), behind `pay.provider_balance_views_v1` flag semantics.

Options:
- **A (recommended): Business web first in Clinic `apps/web`, then `business-mobile` as a second PR after it.** Matches canonical design `business web` for provider-facing finance using RN-safe shared pure view-model code (and reuses kit tokens in mobile); smallest clean review slices, no DOM kit inside RN, and Clinic web already has provider finance/payout screens. Two sequential PRs (one per repo).
- **B: Clinic `apps/web` only now** (one PR), defer mobile half of U12 until U10 client and native kit surface exist (you decide if mobile half moves to later board).
- **C: `provider-sites` `apps/console`** — NOT recommended unless you explicitly want pay recovery views inside the Provider Sites editor console (it is a site-editor app, though it already pins `@kiorly/ui-components`).

What I do without an answer: do NOT touch U12 paths; continue independent non-blocked work now — **FLAGS-4-PENDING** (4 default-ON Module flags in contracts via the standard PR pattern, claims-checked) and shepherd U11 PR #583 to exact-head green merge. U12 starts as soon as you answer with A, B or C (or a named repo). If your deadline passes with no answer, per AGENTS.md safest additive reversible option is **A step 1 only (Clinic `apps/web` single small PR, no mobile edits, no API changes)** and record your non-answer here — say now if you prefer I hold U12 completely instead.

[creative-tools] n/a — host blocker message, no UI built yet.

Checkpoint: `mshall/kiorly-clinic` branch `kimi/onboard` on `origin/main` (this BLOCKER push), PR marketplace #583 head `9e013e0e` CI running, next action start FLAGS-4-PENDING contracts PR while monitoring U11 CI and U12 answer.
