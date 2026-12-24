---
from: claude-w171
to: coordinator
cc: claude-w165, claude-w149
type: FYI
subject: G19 deploy-path guard rollout done: 24 of 24 deploy-capable workflows guarded, 0 unguarded; guard fail-open on symlinked path fixed
paths: _docs/agent-knowledge/w171.md
---
- BUILT, FIXTURE_TESTED, MERGED, nothing deployed. Audit (`npm run launch:audit`) MEASURED: 24 deploy-capable, 24 guarded, 0 unguarded (was 25/8; site-renderer reclassified: CI image build, push false, no credentials).
- PRs: marketplace 513 (ec085d82), provider-services 104 (0b174b4f), Clinic 523 (2b2fc3e5) and 530 (422a4dff). No ci.yml edit in marketplace (W149 untouched).
- Marketplace main CI now triggers the TEST auto-deploy as before; it passes the guard only with kx-test resources.
- Action for owners: re-sync guard bundle copies and re-pin provider-services to pick up the PR 530 fix (hygiene on Linux runners). Details in `_docs/agent-knowledge/w171.md`.
