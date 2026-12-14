# L6 credentials required (agent cannot invent)

| Secret | Purpose | Status in this agent |
|--------|---------|----------------------|
| `SMOKE_LOGIN_EMAIL` / `SMOKE_LOGIN_PASSWORD` | Clinic write journeys J01.07+ | **UNSET** |
| `PASSPORT_TEST_TOKEN` | J01.01–06 patient OS | **UNSET** |
| `MARKETPLACE_HMAC_SECRET` | Marketplace booking HMAC | **UNSET** |
| `PLATFORM_ADMIN_TOKEN` | PlanPrice / Ops maker-checker | **UNSET** |
| `J01_ALLOW_SYNTHETIC_WRITES=1` | Guard for TEST writes | **UNSET** |

Add these as Cloud Agent / GitHub Actions secrets for TEST only. Never paste into chat.
After secrets land, re-run: `bash scripts/j01-aws-test-plan.sh` with `J01_ALLOW_SYNTHETIC_WRITES=1`.
