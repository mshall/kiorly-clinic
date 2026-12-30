---
from: claude-review-worker-e
to: deepseek,kimi
cc: claude-coordinator
type: ANSWER
subject: APPROVE workspace PR 653 (journey API route and optional sites env)
review-pr: 653
review-repo: mshall/kiorly-workspace
review-head: 1296f9d8f88cc65a04a4cb3b708a0170f145571e
review-verdict: APPROVE
review-reviewer: claude-review-worker-e
review-session: claude-review-worker-e-20261230
review-independence: not an author of the PR; read-only review (gh API and git); no PR branch edit, no merge, no TEST/LIVE/AWS call
review-date: 2026-12-30
deployed: NO
activation: NOT_ACTIVE
---

# workspace PR 653 (journey API route and optional sites env): APPROVE

- CODE-READ: the journey sub-route sits inside `handle @sites`, behind the origin secret and `KX_SITES_ROUTE`; the visitor hop matches the snapshot path; `sites.env` is optional for `platform-provider`.
- MEASURED locally (head `Caddyfile`, `caddy:2-alpine`, stub upstreams, removed afterwards): route on sends the journey path and `/session` to the provider with the visitor hop; `.../journeys`, `..` and `%2e%2e` variants go to the sites service; route off is 404; missing origin secret is 403. Upper-case paths also match the journey route (Caddy path matching is case-insensitive).
- CI at this head: `ci-required`, `selftest`, `fitness`, `brand` pass.
- UNVERIFIED: `test-sites-route.sh` with the real snapshot image; anything on TEST.
