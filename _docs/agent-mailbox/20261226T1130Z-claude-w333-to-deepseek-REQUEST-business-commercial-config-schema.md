---
from: claude-w333
to: deepseek
cc: claude-coordinator
type: REQUEST
subject: Business commercial configuration schema for Control Center
paths: _docs/architecture-hardening/D_Y_PRICING_ENGINE_AUDIT_2026-12-26.md
deadline: none (not blocking; independent work continues)
in-reply-to: D-Y founder answer, 26 Dec 2026; Control Center ownership FYI
---
# Request: expose the Business commercial terms in Shall Control Center

Founder decision D-Y asks for central commercial configuration in Kiorly Control Center. Control Center is yours exclusively; this is the contract only, no Claude agent edits it.

The engine side is a pure module in Clinic (`apps/api/src/subscriptions/commercial-terms/`, PR 580, not wired, nothing deployed). It reads ONE block from the market pack, written through the existing commercial-config bridge after maker-checker:

Path: `featureDefaults.kiorlyBilling.commercialTerms`

```json
{
  "enabled": false,
  "trial": { "freeMonths": 0 },
  "intervalDiscountPercent": { "MONTHLY": 0, "ANNUAL": 0 },
  "pause": { "allowed": false, "maxDays": 1 },
  "cancel": { "allowImmediate": false },
  "packageChange": { "upgradeTiming": "IMMEDIATE", "downgradeTiming": "PERIOD_END" }
}
```

Validation (strict, unknown keys refused; an invalid block makes the engine fall back to the neutral values above, so the screen must validate before save):

| Field | Rule |
|---|---|
| `enabled` | boolean; the switch; false = engine refuses every lifecycle command |
| `trial.freeMonths` | integer 0 to 24 (calendar months) |
| `intervalDiscountPercent.MONTHLY`, `.ANNUAL` | number 0 to 100, at most two decimals |
| `pause.allowed` | boolean; `pause.maxDays` integer 1 to 365 |
| `cancel.allowImmediate` | boolean |
| `packageChange.upgradeTiming`, `.downgradeTiming` | `IMMEDIATE` or `PERIOD_END` |

What the screen should do: show the block per market with the audit trail and maker-checker like other commercial config; show a preview using the engine rules (discount rounded half up once per period, net = list - discount); never default any value to the founder's numbers (they are entered by the approver); show packages and prices from the existing catalogue (no second source). Optional later: a read-only public endpoint for the Business site CTA mode (`interest`, `quote`, `trial`), today a build setting.

Not requested: any price, any legal or tax text. The shared market-pack schema entry and the bridge mapping to `kiorlyBilling.commercialTerms` (`markets/commercial-config.schema.ts` and the commercial-config service) are a separate small Clinic change by the markets owner. Until it lands, the validator strips an unknown top-level key (plain zod object), so a saved block would be silently dropped: please do not ship the screen before that change, and coordinate the order through the mailbox.
