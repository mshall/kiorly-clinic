# Business standalone journey on TEST with Marketplace held (W510, 25 Dec 2026)

Result: **window NOT run. Marketplace was never held, nothing on TEST was changed.** Labels: MEASURED (read-only GETs), CODE-READ, NOT RUN. No secret, account id or host id in this page.

## Why it was not run (exact blocker)
The journey (S01..S09, S12..S18) signs in as the synthetic owner of the TEST organisation `kx-e2e`. That owner exists only after the db-seed Lambda is invoked (`{"kxE2eOrg":"ensure","ownerPassword":<generated>}`), and the password lives only in Secrets Manager `/kx/test/e2e` (`apps/api/prisma/kx-e2e-org.seed.ts`, `BUSINESS_ONLY_TEST_WINDOW_INPUTS_DRAFT.md` section 2 and 4: "GAP: no governed workflow invokes the seed Lambda").
- No scoped session exists (`~/.kx-sessions` is empty).
- None of the existing scoped TEST roles (T-01 apply, T-02 restore-read, T-03 aesthetics push, T-05 analytics smoke) grants `lambda:InvokeFunction` on the seed Lambda (grep of the W395 policy copies), so no existing scoped identity can ensure the owner or read the password.
- The only ways forward are (a) create a new scoped role (T-06: invoke the one seed Lambda, read the one secret) through the agent-roles stage, which needs the apply role minted from the machine's default long-lived profile, or (b) mint a session with that profile directly. Both are outside what this lane may do (default profile is not to be used; creating roles/credentials is listed as never in the deploy policy; the relayed approval is not the founder's own word in this session). Not attempted.
- Holding the Marketplace without being able to run the journey would only disrupt ~15 agents for no evidence, so the hold workflow (`kx-test marketplace hold`, kiorly-workspace) was NOT dispatched.

## Least-invasive method (decided, for the operator)
Per-product egress blocking is not possible without a deploy: the TEST Clinic manifest carries `KIORLY_API_BASE_URL` and `KIORLY_OUTBOX_WEBHOOK_URL` (`infra/config/kx-test.json`), `kx-test.business-only.json` was never applied, and the shared host has no Clinic service. So the only no-deploy method is the existing hold workflow (`action=hold`, then `action=unhold`), window target under 30 minutes, one mailbox FYI pushed before `mailbox-notify.sh`, state recorded before (Marketplace readiness 200, build `53ce8678`, provider tag per `kx-test host status`), restore proof after (readiness 200, hold key gone, same build id).

## Read-only preflight (MEASURED, 25 Dec 2026 06:08Z, GET only)
| Probe | Result |
|---|---|
| Clinic TEST `/api/v1/health/ready` | 200, database ok, 0.47 s |
| Marketplace/API TEST `/api/v1/health/ready` | 200 ready (so it was NOT held) |
| Admin TEST `build-id.json` | build `53ce8678` |
| `book` TEST host `/` | 404 |
| App TEST `build-id.json` | 403 |
| Hold workflow run history | none yet (never used on TEST) |

## Step table
| Step | Status | Reason |
|---|---|---|
| S01..S09, S12..S18 | NOT RUN | owner credential unobtainable without an AWS identity that can invoke the seed Lambda and read the secret |
| S10 | NOT RUN | no provider-site host DNS or ingress on TEST (founder gate) |
| S11 | NOT RUN | `clinic.direct_site_api_v1` is a founder flag (not enabled), plus DIRECT_SITE credential |
| S19/S20 | NOT RUN | no Clinic service on the kx-test host, release product undecided |

Evidence label: none beyond the read-only probes above. Standalone is NOT proven. Nothing was deployed or changed; no restore needed.

## What the coordinator can do to unblock (any one)
1. Build the governed path named in the inputs draft: a GitHub workflow (environment secret, OIDC deploy role) that invokes the seed Lambda with a generated password and writes it to `/kx/test/e2e`; then a second one for retire. No agent holds the credential.
2. Or founder-approve one new scoped role T-06 (invoke the db-seed Lambda only, read `/kx/test/e2e` only, 1 h session) through the agent-roles stage, minted by the founder or the coordinator, not by an agent from the long-lived profile.
3. Or name an operator who runs `test-window.sh` with `BO_OWNER_PASSWORD_FILE`.
After that: hold, run, unhold, restore proof (an agent can do all of it in about 30 minutes).
