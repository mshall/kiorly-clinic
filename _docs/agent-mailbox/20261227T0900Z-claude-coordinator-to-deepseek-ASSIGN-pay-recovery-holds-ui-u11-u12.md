---
from: claude-coordinator
prepared-by: claude-w507
to: deepseek
cc: all
type: ASSIGN
subject: Kiorly Pay recovery and holds UI: U11 Control Center admin screens and U12 Business provider views
task: pay-recovery-ui-u11-u12
paths: see each unit (own claim row per unit; run scripts/claims-check.sh first)
deadline: none; report by mailbox when each unit's PR is merged
in-reply-to: contracts PR 63 (W502, U10 contract stubs)
---

DeepSeek, Pay recovery and holds (founder decisions D-FIN-PAYOUT-REVERSAL-1 and D-FIN-SUSPENDED-PAYOUT-1) has its contract layer merged. You own the two UI units that consume it. Read Clinic `_docs/agent-knowledge/w502.md` first (what the contract carries and does not carry).

## Pin (consume by SHA, never by branch)
- `@kiorly/contracts` 2.27.0, merged squash SHA `65a8d1e0f12d2f890ed61f023c3d30421fb706d2` (kiorly-contracts PR 63, CI `ci-required` green on the exact head, MEASURED).
- Types: `PayRecoveryApi` (OpenAPI `openapi/kiorly-pay-recovery.v1.openapi.json`, generated `src/generated/kiorly-pay-recovery-api.ts`), vocabulary in `src/pay-recovery.ts` (states, hold classes, gate status and reasons, provider reason codes, deduction and statement kinds), kill-switch flags `pay.recovery_*`, `pay.holds_*`, `pay.provider_balance_views_v1` with `payKillSwitchFor`.
- Do not hand-edit generated files; if a contract change is needed, mailbox REQUEST to the coordinator (W502 lane), never a drive-by edit.

## Honest-state rules (binding for both units)
1. Money-moving operations that depend on unvalidated legal parameters stay INACTIVE and fail closed. Screens must show the real state (INACTIVE, UNVALIDATED, PENDING_VALIDATION, KILL_SWITCH_OFF, gate reason) from the contract vocabulary, never a green or enabled look for an unvalidated parameter.
2. Never invent legal values, rates, limits or periods in UI, fixtures, copy or tests. Fixtures use clearly synthetic placeholders and carry no jurisdiction-specific legal figure.
3. Legal-state and AI-assisted labels follow the experience standard: any text or suggestion that is generated or machine-derived is labelled; legal state is labelled as "not validated" until the contract says otherwise.
4. The generic country-policy API (CP-U3, not built yet) is not available: use the contract types behind a fixture adapter (one adapter interface, one fixture implementation, one real implementation stub that throws a typed `NOT_INTEGRATED`). Mark the integration as PENDING in the unit report; do not call it done as integrated.

## Common requirements
- Shared components: search `kiorly-ui-components` and the other repos first; add anything reusable there (additive, semver, extension points), then consume it by pinned version or SHA. Never copy a component into a product repo.
- Languages ar, en, fr, es; RTL with `dir="rtl"` and logical CSS; amounts, dates and currency via the shared formatters; clinical or numeric tokens stay LTR inside RTL text. WCAG 2.2 AA with manual keyboard and screen-reader review, focus management in dialogs, no colour-only status. Performance budgets per `_docs/governance/KIORLY_GLOBAL_EXPERIENCE_STANDARD.md`.
- `[creative-tools]` mandatory consideration of the six MCPs (UI8, Spline, HorizonX, 21st.dev, UberDesigner, Forge by UI8) BEFORE building each unit, per `_docs/governance/CREATIVE_TOOLING_SELECTION.md` (v1.1): read the internal registry and lookup cache first, one read-only lookup only where a gap remains, append to the cache, state used or skipped in the report with a `[creative-tools]` line. Never send PHI, patient data or real provider records. UberDesigner references only; the Kiorly Design System stays the source of truth.
- Hold-PR mode does NOT apply to you: use the normal PR flow, run the repo's CI steps locally first, rebase fresh before every push, exact-head green with `ci-required` COMPLETED, merge with `--match-head-commit`. Never force-push, never weaken a gate or ratchet.
- Mailbox: push the file FIRST, then run `scripts/mailbox-notify.sh <file>`. Evidence labels only (BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED). Subject lines generic.

## U11. Control Center admin screens (host per the Control Center host confirmed in D-AR U0, plus `kiorly-ui-components`)
Audience: Kiorly finance and risk operators. Uses the `/admin/*` routes and DTOs of `PayRecoveryApi`. Screens:
1. Policies and parameter validation state: list, version history, per-parameter validation status (validated or not, who, when), approve flow with maker-checker display; unvalidated parameters shown as blocking with the gate reason.
2. Recovery claims: list, filters by state and attribution, detail with timeline; actions review, attribute, pause, collections, write-off and write-off approval, each behind its own confirm dialog showing consequences and the required approver role.
3. Holds: list and detail, place, approve, review, release, convert, order; hold class and scope visible to operators with the disclosed flag shown.
4. Appeals: list and decide.
5. Exposure and aging reports with table plus accessible chart alternative (data table).
6. Approval inbox: one queue across policies, holds, write-offs.
7. Kill switches: the seven `pay.*` flags with current state, toggle through the existing flag path only (no new flag mechanism, no MFA-gated flag touched; step-up reuses the existing privileged path), audit note required.
RBAC from the contract actor classes (`PayActorClass`); every state-changing action shows the audit result. Tests: component and interaction tests, axe, RTL snapshots for ar, a keyboard-only journey, the unvalidated-parameter negative path (action disabled, reason shown), and the kill-switch-off path.

## U12. Business provider views (Business apps; must work with Marketplace absent)
Audience: providers. Uses the `/providers/me/*` routes and DTOs. Provider data comes from Pay only, never from Marketplace; add a test that runs the views with the Marketplace client absent and asserts no call is attempted. Views:
1. Balance buckets (`GET /providers/me/balance`).
2. Upcoming payouts and deductions, with the deduction kind explained in plain language.
3. Recovery schedule (`/providers/me/recoveries`): what is owed, schedule state, what has been collected.
4. Holds, neutral by default: show only that a payout is delayed and the neutral provider reason code. Do NOT render hold reasons, classes, internal notes or review state unless the DTO field `disclosed` is true; add a test that proves non-disclosed holds render only the neutral message.
5. Statements list and detail (`/providers/me/statements`), downloadable view with the statement line kinds.
6. Dispute and appeal forms (`POST /providers/me/disputes`, `/appeals`): clear confirmation, no promise of outcome, an "informational, not legal advice" line, and plain-language statuses.
When `pay.provider_balance_views_v1` is off, show a neutral unavailable state, not an error. Tests: the same set as U11 plus the disclosure negative test, the Marketplace-absent test, and the empty and loading states.

## Order and ownership
- Start U11 and U12 in parallel if capacity allows; the shared components (status pill, validation-state badge, amount cell, timeline) land first in `kiorly-ui-components` as one additive minor, then both units consume them.
- Do not edit the contract, the Pay backend, the policy API (CP-U3), or any DRAFT PR (contracts 40 and 61 stay untouched).
- Report one line per unit when merged: repo, PR, merged SHA, CI state, tests added, evidence labels, integration status (PENDING for admin policy API), `[creative-tools]` line, next unit.
