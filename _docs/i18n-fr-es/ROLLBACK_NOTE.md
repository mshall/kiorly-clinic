# French / Spanish rollback note

Rollback = flags OFF. Nothing else is needed to stop users seeing French or Spanish. Docs only; this note flips nothing. The founder (or the coordinator under the founder's recorded instruction) performs it.

## 1. Switch both flags off

| Step | Action | Who | Label |
|---|---|---|---|
| 1 | In the admin console feature flags (MFA step-up), set `platform.i18n_fr` to OFF and `platform.i18n_es` to OFF for every scope turned on (GLOBAL, MARKET, ORG). One flag can be turned off alone | founder | UNVERIFIED (exact page path; flag definitions are BUILT) |
| 2 | Remove `fr` and `es` from `SITE_SERVED_LOCALES` on the TEST API (back to unset, the default `ar,en`) | coordinator | BUILT (config default in `apps/api/src/public-site/site.config.ts`) |
| 3 | Mobile: no action for a deployed build beyond step 1. A build made with `EXPO_PUBLIC_I18N_FR` / `EXPO_PUBLIC_I18N_ES` set declared fr/es locales at build time; rebuild without them to remove the declarations | coordinator | BUILT |
| 4 | Re-probe: `/fr` and `/es` return the Arabic page again, language switchers show ar and en only (probe with a cache-busting parameter and note `x-cache`) | coordinator | UNVERIFIED until run |

The flags are `LAUNCH_LOCKED`: with no gate evidence they evaluate `AWAITING_GATE` (OFF). Once the gate `PLATFORM-LANGUAGE-ROLLOUT` is recorded, rollback is a flag value OFF (step 1); revoking the evidence is the stronger undo and is a human step-up action too. A cold start or an unreachable Control Center must not turn a locale on; launch-locked values held stale stay OFF (provider side: plan row 6).

## 2. What users see after rollback

| Surface | Behaviour with both flags OFF |
|---|---|
| Language switchers | Arabic and English only |
| URL `/fr`, `/es`, saved preference, `Accept-Language` | not honoured; Arabic (default) or English served |
| Outbound messages | rendered in Arabic or English; no fr/es rendering |
| Held (T3) copy | was never served in fr/es, so nothing changes |
| Search engines | fr/es were `noindex` throughout; nothing to withdraw |
| Mid-session fr/es users | fall back to the source language on next load (fr to en to ar) |

## 3. Data untouched

| Data | State after rollback |
|---|---|
| fr/es catalogues and held lists in the repos | stay in place (code, not data); nothing is deleted |
| `ContentTranslation` fr/es rows and their `vendorStatus` | stay as they are; the table migration is additive and is not reverted |
| User language preferences already saved as fr or es | kept; ignored while the flag is OFF; honoured again when it is turned back on |
| Patient, clinical, billing and Passport records | no locale column is rewritten by the flags; no migration touches them |
| Audit trail of the gate record and its reversal | kept (do not delete the gate record) |

## 4. Rules for this note

- No migration, seed or script may flip these flags, either way.
- Do not run it on production or Huawei; the programme is TEST only.
- A rollback does not undo a vendor submission: nothing has been submitted to Meta from the product, and none must be as part of a rollback.
