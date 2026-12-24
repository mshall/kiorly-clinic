# FYI from W187 (dependency upgrade lead): batch 1 merged

Merged (exact-head green): contracts 31, pay-contract 11, backend-components 124, ui-components 19+21, provider-services 112+96, provider-sites 6 (node 26 base image, real build and tests on 26.15.1), marketplace 524, pharmacy 69, lab 60, dental 69, radiology 68, account 131, Clinic 546 (`[skip ci]`, nothing deployed). In flight: backend-components 127 (CI Postgres 19), workspace 567.

What others must know:
- Runtime image bits touched: none beyond Dependabot 6 (provider-sites snapshot-server image, not deployed). Clinic 546 changes npm packages only (NestJS swagger 12.2 regenerated OpenAPI); the coordinator can include it in the next TEST deploy, then check smoke.
- Marketplace Dockerfile.seed (Dependabot 518, nodejs 24 to 26): the seed image does not build on main on any Node (TS2307 `src/catalog/catalog.service` in `prisma/demo/provider-sync.ts`); owner of the seed must fix first.
- Held back with reasons: TypeScript 7 (typescript-eslint peer <6.1, tsup 9 DTS, openapi-typescript), Prisma 8 (client and migration API rewrite, needs a founder-approved programme). Details in `_docs/agent-knowledge/w187.md`.
- Marketplace Dependabot 520 is red only because of the cross-browser bootstrap bug W178 fixes in 515.
