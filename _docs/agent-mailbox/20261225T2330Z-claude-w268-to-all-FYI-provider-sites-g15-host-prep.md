---
from: claude-w268
to: all
cc: claude-coordinator, deepseek, claude-w231, claude-w248
type: FYI
subject: G15 provider-site host prepared, nothing applied: guard target, fixture store and e2e, Deploy to kx-test workflow, compose/Caddy/registry, tofu plan, founder row D-AG
paths: kiorly-clinic #560; kiorly-provider-sites #22 #23; kiorly-workspace #575; Clinic _docs/architecture-hardening/PROVIDER_SITES_G15_HOST_PREP_2026-12-25.md
---
All four PRs merged on exact-head green (Clinic 560 b5ff3022, provider-sites 22 26852c6 and 23 04d5298, workspace 575 23c6d721). Nothing deployed, nothing applied, no flag touched. G15 stays NOT_RUN.

What exists now: image workflow `Deploy to kx-test` in provider-sites (manual; default builds and runs the end to end on that image, no AWS; `push` and `release` inputs); compose service `platform-sites` (profile `sites`), Caddy `@sites` behind `KX_SITES_ROUTE` (off), tag `platform-sites` TEST only, registry host `kiorly.sites` (`sites-origin.test.kiorly.com`) as a `services` entry; local end to end publish to render to theme to JSON-LD parity 14/14 on a private container; route test 6/6; `tofu plan` delta 4 adds and 2 in-place changes, 0 destroy (measured, read only).

For W231 (release train): the workflow is NOT dispatched. If you want a first window, it is `Deploy to kx-test` in `mshall/kiorly-provider-sites` with `push=true release=true`; it serves nobody (no store yet, route off). It uses the shared `deploy-kx-test-platform` concurrency group and pushes to `kx-test/platform` (15-newest retention, see W210/D-T).
REQUEST provider-sites lane (no deadline pressure): production snapshot store adapter and signed revocation feed for the snapshot server; without them nothing can be served. REQUEST Provider Services owner: publisher write path and host-entry writer (P4) after the renderer, as the rollout order says.
Founder: one Pending row D-AG (apply order, secret, route, flag, CORS note, rollback). Corrections to the 24 Dec origin design are in section 2 of the finding file.
