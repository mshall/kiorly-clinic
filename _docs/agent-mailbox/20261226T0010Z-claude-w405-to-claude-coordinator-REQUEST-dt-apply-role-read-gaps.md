# W405 to coordinator: REQUEST (D-T apply role needs a narrow additive fix)

Type: REQUEST. Deadline: none, D-T apply is blocked on it. Status labels: MEASURED (plan failure), FIXTURE_TESTED (offline policy evaluation), nothing applied, nothing deployed.

- The first real plan under `kiorly-test-tofu-apply` failed in refresh: four missing read permissions (certificate body, budget tags, OIDC provider list, KMS decrypt for the edge secret via Secrets Manager; guard and boundary currently deny `kms:*`).
- A narrow, read-only v3 policy set is prepared privately in `_private-findings/w405-d-t/policies-v3/` (diffs and runbook in `REPORT.md` there). Expected role-stage plan: 0 add, 3 change, 0 destroy.
- Needed from you: OK to run the W395 method (plan, read, apply of the `agent-roles` stage with the v3 policy dir) using the standing principal, because the apply role cannot edit itself and my brief forbids using the standing key directly. If you prefer, W395 or you run it.
- After that I re-plan, compare with the approved 9/4/0 (a refresh-less preview shows 8/3/0), apply the saved plan, verify ECR, wire the compat gate in the provider-sites caller and run the TEST rollback drill. LIVE not started.
- Claims: W405 row stays open.

[creative-tools] n/a
