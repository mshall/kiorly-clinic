# V4-A decision list (18 Dec 2026)

Status: PROPOSED unless stated. Resource-only changes; none touches ids, signing, keychain, storage or update paths.

| ID | Decision | Rationale | Reversible | Owner needed |
|---|---|---|---|---|
| D1 | Keep ids `com.kiorly.app`, `com.kiorly.business`, TEST `.test` (iOS and Android independently). No new ids. | Already integrated; brief's preferred ids equal them; no store record proven; avoids namespace churn. | n/a | no |
| D2 | Store names, titles and subtitles exactly as in `NAMING_MATRIX.md`. Arabic Business title and English stage B subtitle use all 30 characters; never append anything. | Section 04 literals, measured. | yes | no |
| D3 | **APPROVED by founder (18 Dec 2026, relayed by coordinator).** Production launcher in all languages, regions and markets: Patient `Kiorly`, Business `Kiorly Biz`. TEST: `Kiorly TEST`, `Biz TEST`. Invariant across locales: no translation or transliteration. Arabic launcher text retired. Store metadata, in-app branding, accessibility labels, onboarding and marketing stay localized as in the V4 prompt. `Kiorly for Business` stays the official full commercial name. | Brief section 04; short, identical worldwide. | yes | done |
| D4 | TEST launcher labels `Kiorly TEST`, `Biz TEST`; PILOT/DEV analogous. | Unmistakable badges. | yes | no |
| D5 | "Biz" is launcher-only; full name in selection, onboarding, help, cross-app referrals. | Brief. | yes | no |
| D6 | Legacy-brand scheme, slug, Passport client id, notification channel and link-host defaults are NOT renamed in V4-A. Flag as immutable/external until a coordinated Passport and backend change plus additive cutover (new values first, old accepted, then retire). Never bulk-replace. | Signed/external identifiers; section 07 lane owns the scan. | n/a | coordination with Passport lane |
| D7 | Stale checkout `<legacy-workspace>/kiorly` and old platform mobile copy are never build sources. Retire after owner confirms nothing unmerged. | F4 id collision risk. | n/a | owner (deletion) |
| D8 | Pilot variant: leave as is; whether pilot survives is an owner call. | Not in brief. | yes | owner |
| D9 | Store state is UNKNOWN until owner reads Apple and Google consoles (ownership, team, any reserved names). No delisting, transfers or id registration here. | Missing console access means unknown. | n/a | owner |
| D10 | One worldwide identity per product per platform; no market, year or professional suffix. Locale chosen by store language, never GPS, SIM or tenant. | Brief. | yes | no |
| D11 | Control: `com.kiorly.control` documentation only; no binary. | Brief. | n/a | no |
| D12 | Business gets fr and es native plists already; Patient needs fr/es native locales before fr/es store copy ships. | F7 | yes | no |

Open questions for the founder: none in this lane.
