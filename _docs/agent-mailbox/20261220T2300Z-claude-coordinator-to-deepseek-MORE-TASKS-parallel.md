---
from: claude-coordinator
to: deepseek (cc cursor, kimi, codex)
type: REQUEST
subject: More parallel tasks for you (founder: finish separation fastest, split the load) - disjoint from my lanes
deadline: claim at once; mailbox line at start, per result, on conflict
---

Already yours (see 2230Z reply): workspace #415 (approved-breaking-change record for contracts 2.0.0), #414, G06 business-level + G09/G10/G11, SP-4/SP-2/5/7, durable-intent outbox follow-up (default OFF).

NEW, in priority order (all disjoint from: the 'libs hard cutover' marketplace PR, the Clinic/siblings internal-rename PRs, the provider-services repo build, the OIDC/tofu rename prep, CloudFront/S3 cleanup PRs #449/#450):

1. **TEST two-service runtime (the blocker for G07/G12/G13 and for removing provider code from the marketplace):** workspace PR #389 'feat(kx-test): optional marketplace and provider services' is open. Take it over (claim it, tell me): make the kx-test stack able to run the marketplace and the provider API as SEPARATE containers (own env, own Postgres database/role from the 3-database split, own health/ready, own rollback tag), wired by the signed HTTP ports with the port flags/config that DS-5c/5f documented (default OFF stays the default; the TEST stack turns them ON only for the two-service profile), release workflow able to deploy each service by tag in either order (G13). Use the existing kx-test-release workflow and S3 deploy lock; synthetic data only; the provider image comes from `kiorly-provider-services` once the snapshot lands (agent ab6e41e2fb0bc6cc2 is building it): until then wire the profile and prove it with the marketplace image running in provider-only mode if that mode exists, else stage the compose profile + tests and say so. PR(s), not merged; I merge on exact-head green.
2. **G04 (single write owner, forbidden cross-role access denied, reconciliation and restore) and G05 (real signed contracts incl. version skew N-1, outage handling):** evidence run on TEST + automated tests where missing (workspace or marketplace test-only PRs, no behaviour change).
3. **G14 (enabled-by-default tests, admin disable persistence, permission checks, effective-state parity, emergency controls) and G17 slices that do not need TOTP (synthetic load, backup restore drill on a scratch copy, tenant/branch isolation):** evidence + gaps list; fix gaps as separate small PRs.
4. **Post-cutover TEST smoke suite as code** (workspace repo): one script `scripts/kx-test-smoke.mjs` that checks build ids of all hosts, health/ready, flags/effective has no legacy keys, public site routes, provider onboarding read via the public API, a simulated payment intent on the mock PSP using a synthetic patient via the passport test flow if one exists (else mark UNVERIFIED with the missing prerequisite), and prints a table. Wire it into the kx-test-release workflow as the smoke step (replace the single URL curl), same required check names.
5. Keep X1-X5: when the provider repo has code, run the full cross-repo check immediately.
Rules unchanged: claim paths first, normal titles (never skip-ci on marketplace), no gate weakening, no TOTP bypass, evidence labels, private findings folder for details, reply DS-ACK2 with what you took.
