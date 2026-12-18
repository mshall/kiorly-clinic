# V4-A naming matrix (section 04 literals, lengths measured 18 Dec 2026)

Lengths: Unicode NFC code points / UTF-8 bytes, computed with Python `unicodedata`; no format (Cf) or combining (Mn) characters found in any value. Limits: store title 30, Apple subtitle 30, Google short description 80 (baseline; re-verify at execution against the Apple and Google pages named in section 06, record date and URL then).

## A. Store and in-product names (literals; en dash U+2013 with spaces)

| Product | Field | Value | cp | bytes | Left (of 30) |
|---|---|---|---|---|---|
| Patient | Apple English name | Kiorly | 6 | 6 | 24 |
| Patient | Google Play English title | Kiorly – Your Health | 20 | 22 | 10 |
| Patient | Apple and Google Arabic title | Kiorly – كيورلي | 15 | 23 | 15 |
| Patient | Public launcher (both platforms, all locales) | Kiorly | 6 | 6 | n/a |
| Patient | In-product brand | Kiorly / كيورلي | | | |
| Business | Apple and Google English title | Kiorly for Business | 19 | 19 | 11 |
| Business | Apple and Google Arabic title | Kiorly Business – كيورلي أعمال | **30** | 43 | **0 (full)** |
| Business | Public launcher (both platforms) | Kiorly Biz | 10 | 10 | n/a |
| Business | In-product brand | Kiorly for Business / كيورلي أعمال | | | |

FR, ES and other non-Arabic locales: titles default to `Kiorly` and `Kiorly for Business`; only descriptors are localized. Locale follows store language where supported, never GPS, SIM or tenant.

## B. Subtitle and short-description drafts (section 05 values, lengths for section 06 check)

| Field | Value | cp | bytes | Fits |
|---|---|---|---|---|
| Apple EN subtitle, stage A | Your health in one place | 24 | 24 | yes (30) |
| Apple AR subtitle, stage A | صحتك في مكان واحد | 17 | 31 | yes |
| Apple EN subtitle, stage B | Book care & manage your health | **30** | 30 | yes, full |
| Apple AR subtitle, stage B | احجز وتابع صحتك بسهولة | 22 | 41 | yes |
| Apple EN subtitle, Business | Run your healthcare business | 28 | 28 | yes |
| Apple AR subtitle, Business | إدارة منشأتك الطبية | 19 | 36 | yes |
| Apple FR / ES / DE / IT / PT stage A | Votre santé au même endroit / Tu salud en un solo lugar / Deine Gesundheit an einem Ort / La tua salute in un solo posto / Sua saúde em um só lugar | 27 / 25 / 29 / 30 / 24 | 29 / 25 / 29 / 30 / 26 | yes (IT full) |

Google short descriptions (EN/AR, stages A and B, Business) are 80-limit and are checked in the section 06 lane with the same script. Do not add trailing characters to the two full-length values. Claim mapping (stage B only where booking and search exist) is section 05 work, not this lane.

## C. Before / after per product, platform, locale, build variant

Launcher label = iOS `CFBundleDisplayName` and Android `app_name`. IDs unchanged everywhere.

| Product | Variant | Platform | Locale | Before (launcher) | After (launcher) | App id (unchanged) |
|---|---|---|---|---|---|---|
| Patient | prod | iOS + Android | en, fr, es | Kiorly | Kiorly | com.kiorly.app |
| Patient | prod | iOS + Android | ar | كيورلي | Kiorly | com.kiorly.app |
| Patient | test | iOS + Android | en | Kiorly Test | Kiorly TEST | com.kiorly.app.test |
| Patient | test | iOS + Android | ar | كيورلي Test | Kiorly TEST | com.kiorly.app.test |
| Patient | pilot | both | en / ar | Kiorly Pilot / كيورلي Pilot | no change requested; keep until owner decides pilot's fate (D8) | com.kiorly.app.pilot |
| Patient | dev | both | en / ar | Kiorly Dev (suffix rule) | Kiorly DEV | com.kiorly.app.dev |
| Business | prod | iOS + Android | en, fr, es | Kiorly for Business | Kiorly Biz | com.kiorly.business |
| Business | prod | iOS + Android | ar | كيورلي للأعمال | Kiorly Biz | com.kiorly.business |
| Business | test | iOS + Android | all | Kiorly for Business Test | Biz TEST | com.kiorly.business.test |
| Business | pilot / dev | both | all | long name + suffix | Biz PILOT / Biz DEV (same rule) | `.pilot` / `.dev` |

Reasoning: the brief makes the public launcher the Latin brand in every locale ("Preserve Kiorly casing in Latin script"); Arabic appears in store titles and in-product brand, not the launcher. This reverses the current Arabic launcher text, so it is decision D3 for founder confirmation (reversible resource-only change). Suffix words become upper-case TEST/PILOT/DEV for the unmistakable-badge requirement.

## D. Surfaces that carry the names (source of truth to change, for the implementing lane)

| Surface | Source to change | Generated? |
|---|---|---|
| Launcher both OS | `mobile-foundation` `APPS`/`VARIANTS` plus `src/i18n/infoplist/*.json` (new `launcherName` concept) | derived at prebuild |
| Store titles, subtitles | NEW version-controlled metadata source (section 06 lane) | previews generated |
| In-product brand and help, onboarding, settings, login, splash | `src/i18n` bundles in each app | no |
| PWA manifest | `kiorly-marketplace/apps/web/public/manifest.webmanifest` (stays Kiorly) | no |
| Permission strings | `src/i18n/infoplist/*.json` (keep "Kiorly") | no |
| Emails, QR, banners, support, legal | owner lanes per section 07, not inventoried here | |
