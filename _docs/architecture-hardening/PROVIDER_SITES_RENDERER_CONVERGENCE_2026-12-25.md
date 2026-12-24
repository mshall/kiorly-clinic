# Provider sites: one authoritative renderer (W248, 25 Dec 2026)

Status: FINDING + first additive slice. Labels: CODE-READ (read from `origin/main` of each repo on 25 Dec), FIXTURE_TESTED (kiorly-provider-sites PR 21), UNVERIFIED (anything hosted). Nothing deployed, nothing deleted (P7 stays unapproved), repos not merged.

## 1. Which renderer is the long-term one, and which serves today
| Question | Answer | Evidence |
|---|---|---|
| Long-term renderer under the approved architecture | `kiorly-provider-sites` snapshot data plane (`apps/snapshot-server` + `packages/renderer`): reads only immutable published snapshots, no call to Provider Services or Marketplace at request time | `PROVIDER_SITES_PLATFORM_DESIGN_2026-12-24.md` section 2 row 2, 6.1 ("Renderer to everything else: None at request time"), section 13 ("the end state is one renderer here that reads snapshots") |
| What `provider-services/apps/site-renderer` is | The API-read bootstrap renderer (W98/W100), ported from the Marketplace copy; target state is copy to `apps/site-renderer-api` in the new repo, delete in provider-services, then delete after the snapshot switch is proven on TEST (section 13 steps 2, 3, 5) | same section 13; steps 2 to 5 are NOT done (the new repo has `apps/console` and `apps/snapshot-server` only) |
| Which one serves provider sites on TEST today | NEITHER. Provider Services `deploy-kx-test-sites.yml` is manual, build-only by default and says "no release job here on purpose" (compose service, edge signer and host routing absent); `PROVIDER_SITES_ENABLED` is off everywhere; no workspace infra file names a site renderer service; the Marketplace copy is already removed (no `provider-site` tree on marketplace main); `kiorly-provider-sites` has no deploy workflow | CODE-READ: provider-services `.github/workflows/deploy-kx-test-sites.yml` header; marketplace and workspace greps; provider-sites `.github/workflows` = `ci.yml`, `security-scan.yml` |
| Live pilot | Same: no provider-site host. The Clinic direct-site scope is a separate REQUEST (W99). UNVERIFIED beyond the code and flag state | no TEST or live contact made |

Consequence: the defects in W235 F08 to F10 are latent, not user-visible. That is why this is the right moment to fix the contract before a publisher or a host exists.

## 2. Precise state of the defects (corrections to W235 wording)
- Theme: the snapshot renderer had no theme field and one shared sheet, so template, palette and font could not reach a page (confirmed). The API-read renderer applies palette and radius only; template and font id are ignored there too (`themeCss` in `document.tsx`).
- Structured data: the JSON-LD builder in provider-services `seo-core.ts` supports address, geo, opening hours, price range and sameAs, but `toSeoProjection` feeds it only name, description and telephone. So today it emits nothing the page hides; the risk is that the first producer to fill those fields would publish facts the page does not show. The snapshot renderer had no JSON-LD at all.
- Imagery: the snapshot renderer does support consented image blocks (W235 said none); neither renderer has a hero or logo concept.
- Template picker: it lives in Marketplace `apps/web/src/features/my-website` (W202 owns Marketplace PRs); the provider-sites console has no appearance view. A live preview is therefore NOT in this slice.

## 3. Smallest correct path (no merge, no deletion, both repos keep deploying alone)
1. Authoritative renderer = `kiorly-provider-sites` (decided by section 13, not re-opened). Provider Services keeps `apps/site-renderer` untouched and frozen until the section 13 copy/delete steps, which stay owner-sequenced.
2. Contract first, additive: optional `theme` (catalogue ids) and `business` (phone, address, hours) on snapshot v1, plus appearance catalogue v1 in `packages/site-model`. This is the slice in PR 21.
3. Shared-components rule: the catalogue ids and values are a contract that two repos need, so they are written once in `kiorly-provider-sites/packages/site-model` (the contract owner of snapshots). Provider Services adopts it by pinned version and deletes its `appearance-catalog.ts` copy (REQUEST to its owner). The schema.org type map (7 lines) is the second candidate for the same package. `kiorly-ui-components` is not the home: it ships React and tokens, the public renderer must not import it (RENDERER.md).
4. Producer: the publisher (design P4 PR1) maps the site model theme to catalogue ids and the contact block to `business`, and must refuse a custom palette until the open decision below is made.
5. Retire the API-read renderer only through section 13 step 5, after TEST proof and with the P7 deletion gate (not approved). The two renderers never serve the same host: host routing decides (provider sites flag off).

Ownership: renderer, catalogue, snapshot schema: provider-sites owner (DeepSeek lane, Claude agents by claim). Publisher mapping and catalogue adoption: Provider Services owner. Template picker and preview UI: Marketplace My website (W202) now, console (provider-sites) per D15 later.

## 4. Done in PR 21 (FIXTURE_TESTED)
Theme honoured through `data-kx-*` and catalogue rule blocks in the one hashed sheet (no tenant text in CSS); contact section with address, phone, localised weekday names and country; JSON-LD derived only from the displayed fields; canonical and Open Graph; tests for theming (every catalogue entry painted, contrast of the emitted CSS, hostile ids), parity in en, ar, fr, es (mutation-checked), axe, RTL, escape and JSON-LD breakout.

## 5. Not done, and genuine decisions
| Item | Why | Who decides |
|---|---|---|
| Custom (free-form) palette | Needs a per-site stylesheet or a safe colour-token mechanism; changes the cache and CSP story; Provider Services allows it today | Architecture (coordinator): allow with a hashed per-site sheet, or catalogue-only |
| Web fonts (F33) | Needs hashed same-origin font files and `font-src 'self'`; font licences | Architecture and design; font choice is currently local stacks |
| Live preview in the picker | Picker is in Marketplace (W202 path); preview needs a draft-snapshot render endpoint in the publisher | W202 and publisher owner, after PR 21 merges |
| fr and es wording of the contact headings | Needs qualified review (F25); falls back to English, day and country names are localised | Native review |
| Deploying either renderer to TEST | Founder gate on DNS/TLS and `PROVIDER_SITES_ENABLED` | Founder gate, unchanged |
