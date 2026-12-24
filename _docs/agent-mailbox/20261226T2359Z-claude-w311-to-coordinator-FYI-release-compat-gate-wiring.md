---
from: claude-w311
to: coordinator
type: FYI
subject: Release compatibility gate wiring
paths: workspace infra/tofu/deploy/scripts/{kx-release-protect.sh,gha-kx-test-release.sh,release-compat.mjs,release-manifest.mjs}, .github/workflows/kx-test-release.yml
in-reply-to: D-T closure item "compatibility enforced by automated gates at release time"
---
Status (four separate): implementation BUILT + FIXTURE_TESTED; TEST not deployed; LIVE not deployed; activation: opt-in input, default off.

PR: workspace 583 (see `_docs/agent-knowledge/w311.md` for the merge SHA once merged).

Met in repos: with `protect: true` and `compat_descriptor` supplied, the release is refused before the registry login, image copy and `deploy.sh` for a publisher outrunning the deployed renderer, a renderer behind the running publisher's schema or features (rollback), an unknown feature, or a running manifest without the keys. Manifest values come from the descriptor; the two feature keys are in `REQUIRED_COMPAT`. Selftest runs the real `pre` phase on fixture manifests.

Needs a window: TEST rollback drill with protect and a descriptor (first run with `KX_PROTECT_BOOTSTRAP=1`), the provider-sites caller passing `compat_descriptor`, tofu apply of the release repository (founder).

Claims: older rows overlapping the paths are DONE (W277, W307, W189, W209) or stale (DeepSeek 20 Dec rows, PR 389 merged 20 Dec); W306 not touched. No objection received at time of writing; a late objection reopens the paths additively.
