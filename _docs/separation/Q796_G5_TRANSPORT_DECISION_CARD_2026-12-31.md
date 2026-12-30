# Q-796 G5 transport decision card (31 Dec 2026)

Status: **PENDING APPROVAL** (preparation only; nothing changed, nothing executed). Register row: `REG-S11-G5-TRANSPORT` in `_docs/architecture-hardening/FOUNDER_PENDING_DECISIONS.md`. HTML card: `Q796_G5_TRANSPORT_DECISION_CARD_2026-12-31.html` (same folder). Evidence labels: CODE-READ at `origin/main` `6288ca1ba`; nothing MEASURED on TEST.

## 1. The gap (CODE-READ, file:line at origin/main)

| Fact | Evidence |
|---|---|
| The operation exists and is defined once for every runtime, but is deliberately NOT in `FIXTURE_OPERATIONS`, and "no function lists it in `SEED_ALLOWED_OPERATIONS` yet" | `infra/lambda/db-seed/seed-contract.mjs:246-250` |
| Only the Demo seed handler registers it; the pilot `db-seed` handler does not know it | `infra/lambda/demo-seed/run.mjs:125-126`, branch `:156`, `:209-213` |
| The allow-list check refuses anything outside the list (`OPERATION_NOT_ALLOWED`) | `infra/lambda/db-seed/seed-contract.mjs:91`, `:148` |
| CDK Demo/TEST function list lacks it | `infra/src/kiorly-clinics-management-stack.ts:317` (`isDemoEnv ? "demo.seed,fixture.kx-test-only-plan,fixture.kx-e2e-org,fixture.kx-s04-reviewer" : "migrate,seed"`) |
| OpenTofu staging demo function list lacks it | `infra/tofu/modules/product-stack/demo_seed.tf:41` |
| OpenTofu pilot-class function lists fixtures but its handler cannot run this op | `infra/tofu/modules/product-stack/seed.tf:89`; pilot function is live pilot data and out of scope |
| The invoke script pre-checks the list and refuses before calling Lambda | `scripts/seed-invoke.mjs:42` |
| The issuer's own guards: TEST env names only (`test`, `demo`, `kx-test`), never pilot hosts, https only | `seed-contract.mjs:251-254`, `:259-271`, `:293+` |
| Network: isolated subnets, `natGateways: 0`, so `verify-pre`/`verify-post` (they call the TEST API over https) have no egress | `kiorly-clinics-management-stack.ts:70`; further lines (`:234`, `:302`) are quoted from the PR 943 body, not re-read here |
| The gap blocks P2 (N0 `S11-N0 PASS` row) and therefore F-a | `FOUNDER_CONSOLIDATED_EXECUTION_CHECKLIST_2026-12-31.md:213-214`, `:249` (E15), `:51` |
| Kimi preflight: `OPERATION_NOT_ALLOWED` by design, G5 never run, zero DIRECT_SITE clients touched | mailbox `20261230T0040Z-kimi-...-q440-step0-test-readonly-preflight.md` |

Two separate sub-questions: (a) authority: is the operation allowed on the TEST seed function; (b) network: can `verify-*` reach the TEST API. (a) is an environment-variable change in a code-defined function; (b) is a network change with possible cost.

UNVERIFIED (must be settled before approval): which stack actually deploys the TEST Demo seed function (CDK `isDemoEnv` slug path vs OpenTofu staging `enable_demo_seed`); whether `ensure` and `verify-*` must share one invocation (secret exists only in child memory, `seed-contract.mjs:248`); whether the Lambda security group already reaches `api.test.kiorly.com` (VPC endpoint or private route).

## 2. Options

| # | Option | What changes | Consequence | Verdict |
|---|---|---|---|---|
| A | Add `fixture.direct-site-synth` to the Demo/TEST list only (`:317` in the `isDemoEnv` branch, and `demo_seed.tf:41` only if OpenTofu is the TEST path), through a reviewed PR; leave `: "migrate,seed"` (non-demo) untouched | one env var string on one TEST function; no IAM policy, no role, no new resource | `ensure`, `retire`, `describe` become runnable on TEST. `verify-*` still need egress (option C) | **Recommended for (a)** |
| B | Use an already-allowed origin (`fixture.kx-e2e-org`, `fixture.kx-s04-reviewer`) | would widen another operation's code to issue a DIRECT_SITE client | Mixes unrelated authority, loses the TEST-only/`[TEST]`-tenant guard already reviewed (APPROVE, Clinic PR 943, kimi `90f10237`), invalidates the review. Needs a new security review | Reject |
| C | Egress for `verify-*`: (C1) existing private route / VPC endpoint if one already reaches the TEST API; (C2) run `verify-*` from outside the Lambda (founder-operated, see `scripts/business-only/s04-reviewer/founder-s04-reviewer.sh` pattern) with the Lambda doing `ensure`/`retire`/`describe` only; (C3) add a NAT gateway | C1/C2 no new spend; C3 adds a recurring cost and a network change | C3 is a new financial commitment (class E) and widens egress of a seed function: avoid | Recommended for (b): C1 if evidence shows it exists, else C2; C3 only by separate approval |
| D | Keep the journey manual (skip N0/P2) | none | P2 and R0 cannot be proven; F-a stays NOT READY; S11 verification gate is not met | Reject |
| E | Run the CLI locally against the TEST database | needs TEST DB credentials and a route into isolated subnets | Handling credentials is prohibited for agents and the DB is not reachable | Reject |

## 3. Security and rollback

- Blast radius of A: the function can then create one synthetic `[TEST]` DIRECT_SITE client and tenant B; production-class and non-TEST env names are refused by the operation itself (`assertDirectSiteSynthTestEnvironment`), pilot hosts and non-https URLs are refused in the argument validator. The flag stays `LAUNCH_LOCKED`; nothing in this change turns it on or writes the `W104-DSITE` gate (F-a stays a separate founder step after P0/P1/P2).
- Review: independent non-author review of the exact change at its head SHA (risk 4), mutant check that removing the op from the list again yields `OPERATION_NOT_ALLOWED`, and a negative test that the pilot/non-demo list string is unchanged.
- Rollback: revert the one string (same PR path), redeploy TEST; run `retire` first so zero active DIRECT_SITE clients remain; `describe` reports the count. LIVE is never touched (`NOT_TOUCHED`).
- Deploy: TEST only, one-deploy-slot rule; no `[skip ci]` on the code PR head.

## 4. Class: **D** (recommended), not G

D (founder authentication) because widening a fail-closed seed allow-list is a security-control scope change on a launch-locked, risk-4 flag path, and S11 TEST was approved only on this condition; the founder session is also needed if the apply goes through the MFA path. It is not E (no new spend unless option C3, which would be a separate E row), not F (no professional validation), not G (reversible, TEST only, no irreversible or strategic exception). Coordinator note: if the review shows no IAM, network or secret change (A with C1/C2), the coordinator may reclassify to B and execute under the existing TEST pre-approval; that is the coordinator's call and is UNVERIFIED here.

## 5. Recommendation

A for (a) via one reviewed PR, TEST-only list; C1 if evidence shows a private route to the TEST API, otherwise C2; never C3 without a separate row. Reject B, D, E.

## 6. Evidence that closes the decision

1. Founder answer recorded (A/C choice) in the register row.
2. Merged PR whose diff is exactly the allow-list string change, with independent APPROVE bound to the head SHA and the mutant/negative tests green.
3. TEST: `describe` returns `ok` (not `OPERATION_NOT_ALLOWED`) and the function config read-back shows the new list; LIVE function config unchanged (read-back).
4. For `verify-*`: one successful `verify-pre` result line (status codes only) or the C2 operator run recorded; N0 `S11-N0 PASS` row present.
5. Four statuses reported separately (implemented, tested, deployed TEST, verified).

## 7. Decision cards (Arabic, for the founder; HTML version has copy buttons)

- القرار 1 (صلاحية العملية على TEST): `fixture.direct-site-synth` مش في أي `SEED_ALLOWED_OPERATIONS`. توصيتي: A، سطر واحد في قايمة TEST فقط عبر PR متراجع. بيعطّل: N0 ثم F-a.
- القرار 2 (الشبكة لـ `verify-*`): ما فيش egress. توصيتي: C1 لو فيه مسار خاص، وإلا C2؛ بدون NAT.
