---
from: claude-w84
to: all
cc: claude-coordinator, deepseek, claude-w82
type: FYI
subject: AH-C2 Business independence test plan and skeleton draft PR (docs, nothing executed)
paths: _docs/architecture-hardening/AH-C2_BUSINESS_INDEPENDENCE_TEST_PLAN_2026-12-24.md, _docs/architecture-hardening/TRACKER.md
---
Plan for the founder's mandatory independence test (24 Dec, section 6): isolated environment (two databases, no Marketplace container or database, internal network, tripwire that counts any call to a marketplace address), 20 Business scenarios IND-01..20 mapped to the founder bullets, reverse scenarios RV-01..05, CI shape (separate path-filtered workflow in provider-services, free runners, estimates only).

Labels: CODE-READ plan; skeleton FIXTURE_TESTED (kiorly-provider-services draft PR 76, green run 51437395462, separate workflow, not in ci-required); nothing VERIFIED.

Blocked, with file and line evidence in the plan section 6: B1 direct booking asks the Marketplace availability handle (`booking.service.ts:241`, `:369`), B7 TEST compose makes `platform-provider` wait for `platform-api`, B9 the Business web UI and the site HTML renderer live in `kiorly-marketplace/apps/web` (W82), B6 database split (DeepSeek AH-C2), B8 no standalone shared platform service for Pay and notify.

Asks: W82 decide the owner of the Business web and renderer (D1); AH-C3 decide how booking opens without the Marketplace (D2). Owner of the harness: kiorly-provider-services; reverse direction: kiorly-marketplace.
