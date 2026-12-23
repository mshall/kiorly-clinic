# V4 lane B: store copy drafts, localization and store quality checks (brief sections 05 and 06)

Owner: Claude V4-B, 23 Dec 2026. Status: BUILT, FIXTURE_TESTED. Private drafts: nothing is submitted, uploaded or reserved. Public release: NO.
This repository is public, so "private" here means unpublished store drafts. Never add secrets, review accounts, console ids or real data.

| Path | Content |
|---|---|
| `source/*.json` | Versioned source: product, platform, locale, market services, capability variant, minimum build, claims, storyboard, field limits and their official URLs, blockers |
| `previews/` | Generated previews per product and locale (EN, AR, FR, ES), plus DE/IT/PT subtitle expansion drafts |
| `CLAIM_MATRIX.md`, `STAGE_DIFF.md`, `FIELD_REPORT.md`, `BLOCKERS.md` | Generated: claim to evidence, variant diff, lengths and warnings, unresolved fields |
| `export/store-metadata.json` | Generated candidate listings: eligible variants only, no URLs or ids, `submittable: false` |

Run: `npm run passport:v4b:test`. After editing a source file: `node tools/passport-qualify/v4/store/render.mjs --write`; `--check` fails on an invalid source or stale output. The validator rejects; it never truncates or strips.

## Recommended now (no service is recorded as active in any market)
| Product | Variant | Why |
|---|---|---|
| Patient | A (passport and records) | Booking, lab and pharmacy copy is future-only until the service is active in every market that shares the store language |
| Business | limited | The section 05 Google short text names billing and inventory, which the mobile app implements only in part (kept as variant `full`, not exported) |

## Decisions in this lane
| ID | Decision |
|---|---|
| B1 | Section 05 literals are kept unchanged. Alternatives are separate variants. |
| B2 | A store language listing is shared by several markets, so it may claim only what all of them have. Stage gating reuses `eligibleCopy` from lane D. |
| B3 | Claims are `code-evidenced` from marketplace `a07c2f3e` and Business app `d93c0f4`. This is source reading, not device verification (BL-18). |
| B4 | Apple and Google names for FR and ES are `Kiorly` and `Kiorly for Business`; only descriptors are translated, all labelled unreviewed. |
| B5 | Translated listings claim no additional in-app language. FR and ES listings wait for BL-17. |

## Review notes (proposals only, literals unchanged)
- The Arabic stage B short text uses `احجز دكتور`, which is Egyptian colloquial. For a Gulf or shared Arabic listing, reviewers could consider `احجز موعدًا مع طبيب` (re-measure before use).
- Arabic store names begin with the Latin brand, so their first strong character is left-to-right. Check them on real store and device layouts.

## Field rules (checked 23 Dec 2026)
URLs and what each supports are in `source/common.json` `sources`. Apple: name 2 to 30, subtitle 30, description 4000, keywords 100 bytes, review notes 4000 bytes. Google: title 30, short 80, full 4000, release notes 500, alt text 140. Re-check before any submission. Apple does not say how it counts characters; this lane counts NFC code points (equal to UTF-16 units for all current copy).

## Not done
| Item | State |
|---|---|
| Screenshots | Storyboard only, capture PENDING |
| Icon comparison, feature graphic | Missing (BL-11) |
| RTL, VoiceOver, TalkBack, dynamic text, contrast, small and tablet screens on real UI | NOT RUN |
| CI step for these tests | Follow-up for the workflow owner: add `node --test "tools/passport-qualify/v4/store/test/*.test.mjs"` beside the passport qualification step in `.github/workflows/ci-test-reusable.yml` |
| Fastlane | None exists in the app repos, so no convention to reuse; the export is plain JSON |
| App follow-ups | Business app owner: account deletion decision (BL-05). Patient and Business owners: privacy link (BL-03) and fr/es native locales (BL-17) |
