# Launcher naming guideline (approved, D3, 18 Dec 2026)

## Rules
1. Production launcher, every language, region and market: Patient `Kiorly`; Business `Kiorly Biz`.
2. TEST launcher: Patient `Kiorly TEST`; Business `Biz TEST`. PILOT and DEV follow the same upper-case suffix rule (`Biz PILOT`, `Kiorly DEV`), pending D8.
3. No translation or transliteration of launcher names (Arabic, French, Spanish, future languages). iOS `CFBundleDisplayName` and Android `app_name` are the same string in every locale file.
4. Store metadata stays localized exactly per the V4 prompt (titles, subtitles, short descriptions), including Arabic and English discoverability. In-app branding, accessibility labels, onboarding, marketing and descriptions stay localized.
5. `Kiorly for Business` is the official full commercial name (product selection, onboarding, help, cross-app referrals). `Kiorly Biz` is the launcher abbreviation only.
6. Patient, Business and TEST icons stay visually distinguishable at small sizes (shape or badge cue, not color or text alone) within one Kiorly identity. No logo redesign.
7. Application ids, signing, update compatibility and user data are untouched.

## Validation plan (all results UNVERIFIED until run)
| Check | Method | Evidence class |
|---|---|---|
| Label strings identical across locales | compiled iOS `InfoPlist.strings` and Android `values*/strings.xml` inspection | static |
| Truncation (`Kiorly Biz`, `Biz TEST`) at default and largest font on small phones, tablets | simulator and emulator, then physical devices | emulator, device |
| RTL: Arabic system language shows Latin launcher, home-screen and app switcher not mirrored incorrectly | simulator/emulator in Arabic | emulator |
| Accessibility: VoiceOver and TalkBack read launcher names sensibly; accessible name for Business may be spelled "Kiorly for Business" only if platform allows without changing the label | manual | device |
| Side-by-side install of Patient, Business, both TEST variants; icons distinguishable | simulator, emulator | emulator |
| In-place update keeps account, data, links | prior TEST build upgrade (M02) | device or emulator |
| Monochrome, tinted, dark, light icon renderings | resource inspection plus screenshots | static, emulator |

## Downstream lanes that must apply the names (no edits made by V4-A)
| Lane | What | Source |
|---|---|---|
| V4-C (Business app, `kiorly-business-mobile`) | launcher `Kiorly Biz` all locales incl. fr, es, ar; TEST `Biz TEST`; make `src/i18n/infoplist/*.json` `CFBundleDisplayName` identical and drop localized launcher | `packages/mobile-foundation/index.js` (`displayName`, `VARIANTS`), infoplist json, `app.config.ts` |
| Patient app launcher (marketplace `apps/mobile`, V3 owners) | launcher `Kiorly` in ar (currently Arabic), TEST `Kiorly TEST` | `src/i18n/infoplist/ar.json`, foundation `displayName` |
| Foundation package owner (shared tarball) | variant suffix upper-case `TEST`/`PILOT`/`DEV` and invariant launcher name; re-vendor into both apps | `mobile-foundation` (owned by V4-C lane) |
| V4-B (store copy, validation) | read matrix; localized titles stay as in matrix section A | `NAMING_MATRIX.md` |
| V4-E (tests M01, M03) | assert compiled labels per this guideline | this file |
