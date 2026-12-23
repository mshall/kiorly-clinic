# ADR-115: Product Registration Manifest (PRM v1)

**Status: Accepted by the coordinator, 23 Dec 2026 (design accepted; registry home approved). Not implemented beyond the checker.**
Number allocated with the workspace series rule (`scripts/adr-new.sh` in kiorly-workspace: highest ADR-114 on origin/main, so 115). Clinic has no allocator of its own; run `adr-new.sh --check` in the workspace before relying on this number.
Evidence labels: DESIGN, CODE-READ, BUILT. Nothing here is DEPLOYED.

## Context
Adding Kiorly Dental edited 7 existing repos, at least 191 file touches in 12 commits, and two gate failures were found only by unrelated red tests (`_docs/architecture-hardening/audits/AH-G1.md`, MEASURED). The product list is hard-coded in 9+ places (contracts, Clinic, Marketplace, workspace deploy scripts). Addendum 01 scenario 18 requires a disposable synthetic product added without ecosystem-wide verification. `VerticalManifest` (KVF) already exists but covers only part of the surface.

## Decision
1. A product is registered by adding files only: its own repo plus one folder `registry/products/<id>/` containing `prm.json` (schema `prm/1`) and referenced event schemas and templates.
2. PRM v1 extends `VerticalManifest` with optional sections (contracts, comms, auth, deploy, consumers, launch, observability, i18n, brand, regions). Flags default off; every key, event, DB, route and product key starts with the product id; secrets are `ref:` references only; consumers are off unless declared and only allowed at status BETA or GA.
3. The registry is a data-only folder in the **kiorly-workspace** repo (approved), published as an immutable snapshot (tag plus sha256). Consumers pin a snapshot and adopt it by bot PR on their own cadence; no consumer CI runs on onboarding.
4. Everything that enumerates products is generated from the registry at build time (flag catalogue, comms products, compose, Caddy, tfvars, launch rows, consumer flag mirrors, module contexts). No runtime discovery.
5. CI gate `prm-validate` in the registry repo: manifest rules, registry-wide uniqueness (id, serviceId, port, db, route host, product key, audience, flags, events), additive-only diff (only added files under one new product folder), plus later generator determinism and dry-run validation of generated fragments.
6. The AWS OIDC role trust stays a manual, founder-gated `apply`; the tofu plan diff is attached to the registry PR.
7. Rollout: shadow first. Generators must reproduce today's hand-written output byte for byte (migration M6) before any hand list is deleted; then M1 to M5 of the design. No step starts before `SEPARATION VERIFIED`.

## Alternatives
- Keep per-product edits with a checklist: rejected, registration stays discovered by failing tests.
- Registry in kiorly-contracts: rejected, contracts is already a global serialization point and public.
- Runtime discovery of manifests: rejected, same rule as the existing `VerticalRegistry` (no arbitrary modules).
- Reuse `libs.lock.json` or tarballs for the registry: rejected for the data itself; snapshots are pinned like libs.

## Consequences
- Onboarding a product edits 0 existing repos and 0 hand-written enumerations; rollback is reverting one registry commit.
- New dependency: consumers need a snapshot pin and generators (one-time migrations M1 to M6, which do edit existing code once).
- The registry becomes a shared artifact: guarded by the additive-only gate, CODEOWNERS and snapshot pinning.
- BUILT: the checker (`tools/prm/` in kiorly-workspace, PR #495) with unit tests and a synthetic `kx-synth` fixture. UNVERIFIED: generators, KVF conformance wiring, the scenario 18 run.
- Design: `_docs/architecture-hardening/designs/PRODUCT_ONBOARDING_MANIFEST_DESIGN_2026-12-23.md`.
