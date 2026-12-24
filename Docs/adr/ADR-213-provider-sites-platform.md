# ADR-213: `kiorly-provider-sites` as an independent website platform

**Status: Proposed (24 Dec 2026).** Founder architectural decision of 24 Dec 2026; repo creation awaits the coordinator's go.

## Context
Provider website code exists but is split: backend modules (site model, publish, domains, SEO, six vertical adapters) in `kiorly-provider-services`, and the public renderer plus the My Website and Website Domains UI in the `kiorly-marketplace` web app. Neither repo is a dedicated home, the renderer ships with the Marketplace, and Clinic and Nursing adapters reach Clinic and Nursing through Marketplace backends. Full audit and evidence: `_docs/architecture-hardening/PROVIDER_SITES_PLATFORM_DESIGN_2026-12-24.md`.

## Decision
1. Create `kiorly-provider-sites` (no existing repo fits). It owns builder, editor SDK, public renderer, site content, templates, domains and slugs, certificate lifecycle integration, draft/preview/publish/rollback, versioning, multilingual content, SEO, analytics, site permissions, adapter contract and site APIs.
2. Control plane (editor/admin API, publisher, registry) and data plane (stateless renderer reading immutable published snapshots from object storage/CDN) are separate runtimes; the renderer has no request-time dependency on any other service, including the Marketplace.
3. Own logical database `kiorly_provider_sites` on the existing Postgres instance, own roles and migration ledger; tables move by expand then contract, old tables removed only with founder approval.
4. Business products integrate through versioned contracts and the `@kiorly/provider-sites-editor` SDK (embed option), and show My Website in their own navigation; adapters are product-owned (shims temporary).
5. Marketplace keeps consumer discovery and marketplace profiles; the link to a published site is one-directional.
6. No new paid infrastructure; Growth is stubbed in documentation only.

## Consequences
Positive: failure isolation (Business and visitors survive a Provider Sites control-plane outage), independent CI/CD and rollback, one implementation per capability. Negative: entitlement lapse and media-consent revocation propagate through events instead of per request (bounded by `validUntil`); extraction work in two repos; adapters for Clinic and Nursing need standalone booking first. Migration in eight phases with per-phase rollback: see the design document, section 9.

## Alternatives rejected
Host inside Provider Services behind a module boundary (one deploy unit, one DB, shared derived schema); keep in the Marketplace web app (violates Marketplace-unavailable operation).

## Addendum (24 Dec 2026): W82 reconciliation
W82 proposed hosting the renderer and `business-web` in `kiorly-provider-services`. Decision unchanged: create `kiorly-provider-sites`, because Provider Services is not a dedicated sites repo (site modules are about 13 of 45, shared derived schema, separate failure domain required). Bootstrap: build the renderer and site model now as self-contained workspaces inside Provider Services and move them with history later. Details and the S1 to S11 mapping: design document section 12.
