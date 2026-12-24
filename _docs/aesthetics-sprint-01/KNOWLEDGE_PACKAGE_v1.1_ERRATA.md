# Knowledge package v1.1: errata to v1 (coordinator, 24 Dec 2026)

Found by the Aesthetics lead during verification and re-checked by the coordinator against `origin/main` of Clinic and `mshall/kiorly-workspace`. v1 stays unedited; this file corrects it.

| v1 statement | Correct as of 24 Dec 2026 |
|---|---|
| Baseline checklist is CB-01..CB-23 | `ci-template/BASELINE.md` in the workspace now lists CB-01..CB-24 |
| Reusable workflow library is on branch `ci/reusable-library` | No such remote branch exists any more; use `mshall/kiorly-workspace` `main` (reusable workflows and `ci-template/`) |
| Launch guard is `scripts/launch-block/` in Clinic | In Clinic the guard is `launch-gates/launch-guard.mjs` (policy beside it); `scripts/launch-block/` is the workspace-side bundle that is synced to other repos |
| `prm-validate` is in Clinic | PRM tooling is in the workspace repo, `tools/prm` (the workflow is `prm-validate`); ADR-115 is in Clinic `Docs/adr/` |
| Fitness functions F-01..F-13 | F-01..F-12 are enforced in the workspace `tools/fitness`; F-13 (CI baseline) is the CB checker; F-14 and the AH-C6 proposals are design only, not enforced |
| Pin trap `06ea519c` for backend-components | Recorded only in coordinator notes (W158); verify against `mshall/kiorly-backend-components` tags before pinning |
