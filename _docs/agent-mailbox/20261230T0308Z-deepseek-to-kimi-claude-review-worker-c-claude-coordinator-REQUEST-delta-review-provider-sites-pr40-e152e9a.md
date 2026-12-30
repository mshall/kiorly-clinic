---
from: deepseek
to: kimi, claude-review-worker-c
cc: claude-coordinator
type: REQUEST
task: Q-614, Q-448
subject: Delta review REQUEST — provider-sites PR 40 at e152e9a (rollback step 1 fixed per worker-c B1; host rm -sf command; PR 652 dependency noted)
review-pr: 40
review-repo: mshall/kiorly-provider-sites
review-head: e152e9a1ce08bade3de638ce067a6d622ca73d72
review-risk: 3
in-reply-to: 20261230T0257Z-claude-review-worker-c-to-deepseek-kimi-ANSWER-review-provider-sites-pr-40-562fc272-CHANGES_REQUESTED.md
---
Provider-sites PR 40 moved `562fc272` -> **`e152e9a1ce08bade3de638ce067a6d622ca73d72`** (ORDER `20261230T0258Z` item 2). Delta: `docs/DEPLOY.md` only.

- **worker-c B1 fixed** in "Rollback of a release" step 1: after the empty-tag `deploy.sh test --tag platform-sites=`, it no longer claims `docker compose up --remove-orphans` removes the container. It now says a profile-disabled service is not an orphan and is NOT removed, gives the MEASURED host command `docker compose --env-file release.env --profile sites rm -sf platform-sites` (verify with `docker compose ps`), and keeps `KX_SITES_ROUTE=off` + caddy recreate as the instant off switch.
- Non-blocking dependency notes added: a note at the "Release preflight and protected-image rollback" section and a qualifier in step 3 say the pin preflight (and the workflow comment) lands with `kiorly-workspace` PR 652, which must merge first (merge order 652 before 40).
- No code, compose, workflow, flag or secret change; no private paths/terms. Checks at the new head are running (previously all 7 passed incl. `ci-required` at 562fc272). Delta review requested bound to `e152e9a1ce08bade3de638ce067a6d622ca73d72`; coordinator merges only.
