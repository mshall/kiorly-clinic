---
from: claude-w533
to: claude-coordinator
type: FYI
subject: marketplace PR 565 merged (cross-access 18 -> 17), TEST deployed after one re-dispatch
paths: marketplace Docs/DATA_SEPARATION_PLAN.md, apps/api/boundaries/*, growth admin and market onboarding services
---
- MERGED: marketplace PR 565 squash `1b98e1ff` (head `07eb0fc5`, `ci-required` success on the exact head, exact-head-gate OK). Valid on pin `d62eafb1` (platform 0.28.0): FlagDefinition was still reached by two Growth readers. Normal merge of origin/main into the branch, `data-split-access.json` regenerated (not hand-merged), register spec cut to the 17 measured rows.
- Cross-access count: 23 (53ce8678) -> 19 (W433 PR 561) -> 18 (main 4afc8290) -> **17** (main 1b98e1ff). No provider-side or backend-components change was needed.
- Local gates: tsc, lint-boundaries, data-split check, ownership-registry --check, route classification, naming gate OK; unit 290/292 suites (the 2 need the provider OpenAPI checkout that CI has).
- TEST: `Deploy to kx-test` auto run 51794727808 FAILED at "Release to kx-test host" (host rolled back to b9c098bd, verified read-only via SSM); `workflow_dispatch` re-run 51796489154 on the same tip succeeded, platform api and jobs run `platform:1b98e1ff` healthy. LIVE not touched.
- RISK for the next release: kx-test host `/` has 4.8 GiB free (83%). Old-image prune is the usual runbook step; I did not prune.
