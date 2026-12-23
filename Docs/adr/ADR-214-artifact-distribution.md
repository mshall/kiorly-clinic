# ADR-214: one artifact pattern for libraries, one for images

**Status: Proposed (24 Dec 2026).** Full evaluation: `_docs/architecture-hardening/AH-D3_ARTIFACT_REGISTRY_DECISION_2026-12-24.md`.

## Context
Libraries reach consumers as committed tarballs (digest-checked in one repo of nine), as builds from a pinned commit with `--no-package-lock`, or as a private package vendored into public repos. Images use tag-based bases. No provenance. GitHub Free personal account, no new paid spend, TEST on AWS, Egypt prod on Huawei Cairo.

## Decision
1. Public libraries: GitHub Release assets with SHA-256, pinned in the consumer `libs.lock.json` (`artifacts` section) and verified before use; fetched, not committed.
2. Private libraries (`erx-core`): private S3-compatible bucket with OIDC (Clinic #483), same digest pin.
3. Images: ECR (SWR later), tag immutability, deploy by digest, base images by digest.
4. Hermetic installs: `npm ci` with lockfiles everywhere; no `--no-package-lock`, no floating versions, reusable workflows by SHA. Provenance by `attest-build-provenance` on public repos.
5. Migration in seven reversible phases, provider-services and backend-components first.

## Alternatives
GitHub Packages npm (needs `@mshall` scope rename, token on every consumer); status quo (no integrity, private package in public repos).

## Consequences
No new recurring spend expected. Needs founder-owned applies already on the register (private store, ECR settings, tag rulesets).
