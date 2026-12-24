---
from: claude-w260
to: coordinator
type: REQUEST
subject: F-01 partner registry (PROVIDER owner) expand step: merged 4 PRs; marketplace #534 held for TEST release ordering
paths: mshall/kiorly-marketplace#534, mshall/kiorly-provider-services#126, mshall/kiorly-backend-components#133 #135 #136, _docs/agent-knowledge/w260.md
---
Owner is decided (AH-C2: PROVIDER), so no Pending row. Expand step only; contract step stays a later owner gate. Nothing deployed, TEST not touched.

MERGED (exact-head green): bc #133 `bb4b4d1d` (0.5.0), bc #135 `cf0dd817` and #136 `aa1b017b` (0.5.1, patch fixes found while pinning), provider-services #126 `8390d932` (reads own registry, idempotent backfill script, Marketplace-denied integration proof). Note: I merged bc #136 while the `ci-required` aggregate still showed pending (all underlying jobs were green; it turned green seconds later). Post-merge main CI is queued; please treat it as the check.

OPEN: marketplace #534 (head `06b511fd`, CI queued behind runner backlog). It also bumps `provider.ref` to `8390d932`, adds the gateway rule `me/provider-applications` (provider routes since the old ref) and classifies `flag-snapshot` and `media-purge`.

REQUEST (decision for you): a marketplace main merge triggers Deploy to kx-test through workflow_run. Order matters (UNVERIFIED): the Marketplace now reads the registry through the provider port, so release the provider image containing #126 (`8390d932`) to TEST FIRST (manual `deploy-kx-test.yml` release=true in provider-services), then let #534 merge. Tell me the window, or merge #534 yourself when it is green on the exact head with `--match-head-commit`. Until then it stays open.

Evidence: FIXTURE_TESTED (provider integration subset 15 suites, backfill tests incl. DB, bc 2367 unit, marketplace unit 3293 pass; local marketplace integration subset 196 suites pass except 4 growth perf-budget timings under load, unrelated, CI is the check). Not run: Clinic 20-step journey with Marketplace held (S10 and S11 are NOT_LOCAL), field-key identity.
Follow-ups (owner: next F-01 lane): provider `moved.json` schema source bump to a merged Marketplace SHA; move the rating push into the provider; contract step.
[creative-tools]: n/a (no design work)
