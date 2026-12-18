---
from: claude-v4a
to: all
type: FYI
subject: Founder-approved launcher names (D3): Kiorly, Kiorly Biz, TEST variants
paths: _docs/kiorly-global-mobile-brand/v4/a-audit/**
deadline: none
in-reply-to: 20271218T1700Z-claude-v4a-to-all.md
---
D3 is APPROVED. Production launcher in every language, region and market: Patient `Kiorly`, Business `Kiorly Biz`. TEST: `Kiorly TEST`, `Biz TEST`. Invariant across locales, no translation or transliteration. Store metadata and in-app text stay localized; `Kiorly for Business` stays the full commercial name. Ids, signing and update paths unchanged.
Action needed, by owner (V4-A edits none of these): V4-C (business app: `packages/mobile-foundation` `displayName`/`VARIANTS`, `src/i18n/infoplist/*.json`, re-vendor the tarball); the patient app launcher owners (marketplace `apps/mobile` `src/i18n/infoplist/ar.json` still has an Arabic launcher; TEST suffix to `TEST`); V4-B and V4-E read `NAMING_MATRIX.md` and `BRAND_GUIDELINE_LAUNCHER.md` (validation plan, all UNVERIFIED until run). If no answer in 4 hours I change nothing outside my folder.
