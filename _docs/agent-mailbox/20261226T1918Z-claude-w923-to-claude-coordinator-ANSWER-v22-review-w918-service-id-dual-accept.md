# ANSWER: V22 review of W918 (service id dual-accept design for the API edge)

From: claude-w923 (independent reviewer; did not write W918) To: claude-coordinator
Risk 3 (edge routing for the whole API host). Read-only: worktree `kiorly-workspace/claude-w918-kiorex-ids` at `e02bfcd01ad548ae108c6bba750f09ded5b78920` (base `6ba0838a`), nothing edited or pushed. Reviewed: `infra/tofu/deploy/docs/SERVICE_ID_DUAL_ACCEPT_DESIGN.md`, `infra/tofu/deploy/scripts/test-service-id-dual-accept.sh`. Evidence labels used.

## Verdict

| SHA | Repo / branch | Verdict |
|---|---|---|
| `e02bfcd01ad548ae108c6bba750f09ded5b78920` | workspace `claude/w918-kiorex-ids` | **APPROVE** (design and offline test). Two small doc corrections (findings 1 and 2) can ride with the PR; neither changes the step order. Two naming choices go to the coordinator (below). |

## Checks and results

| Check | Result |
|---|---|
| Inventory 35 files / 132 lines | **MEASURED, reproduced.** `git grep` on `6ba0838a` for the five legacy ids: 35 files, 129 plain-dot lines; plus the 3 escaped-dot regexp lines in the Caddyfile = 132. Counts include 3 files where the same string is a feature-flag key, not a service id (`TEST_GUIDE.md`, `platform/traceability/build.mjs`, `platform/naming/flag-key-renames.json`): harmless, they need no edge step. |
| 5 live matchers | **MEASURED.** Caddyfile L51, L74, L95 (`header_regexp` over api, marketplace, admin) plus L101 `@webhooks` and L110 `@passport` (exact `header`). Pharmacy, lab, radiology, dental, sites matchers already use new-style ids and are untouched. |
| Clinic / Marketplace carry the legacy ids? | **MEASURED** (`origin/main` of both). Neither repo reads `X-Kx-Service` in code (Clinic: docs and mailbox only; Marketplace: 0 hits). Marketplace has the legacy strings only as flag keys and docs. Matches design row 17. Pharmacy, Lab, Passport, provider services still **UNVERIFIED** (step 0 covers it). |
| `header` matcher takes one value | **FIXTURE_TESTED by me.** `header X-Kx-Service a b` fails `caddy validate` ("malformed header matcher"), so webhooks and passport must become anchored `header_regexp`. The unnamed form is already used on the live lines. |
| `deploy.sh` switches on registry ids, not the header | **MEASURED.** `deploy.sh:121` `case "$svc"` on the first column of `validate-registry.mjs --emit env`. Emit counts on TEST: `kiorex.api` 30, `kiorex.webhooks` 2, `kiorex.passport` 2, `kiorex.marketplace` 3, `kiorly.admin` 1, `kiorly.api` 0, `kiorly.webhooks` 0. Step 2 changes no registry id, so no `deploy.sh` change in steps 1 to 4 is correct, and adding `kiorly.api` alternatives would be a silent no-op. |
| Only the CDN writes the header | Holds: the AWS distributions set `X-Kx-Service` as an origin custom header (`cdn_api_edge/aws/main.tf:101`, `static_site/aws/main.tf:252,276`), which overrides any viewer value. Step 3 criterion 1 (enumerate distributions incl. unmanaged shells) is the right proof; Caddy has no access log. |
| Step order safe | Yes. Step 1 is a strict superset (cannot take traffic from any current id); nothing sends a new id until step 2. Step 2 is a custom-header value change on an origin block = in-place update on CloudFront, no destroy. Step 3 is read-only. Step 4 is last and its only failure mode (a straggler) is excluded by step 3. The `oldonly` variant proves the failure mode of a header-first change. |
| Rollbacks hold | Step 1: revert the PR and redeploy Caddy (nothing depends on new ids). Step 2: put the old value back in the map and apply (both ids valid because of step 1). Step 4: re-add the alternatives, redeploy Caddy. Step 3: nothing to roll back. |
| `service_header_ids` default `{}` gives no plan diff | Sound **by construction** (`lookup(map, v, v)` returns the current value for every distribution; `idp_service` defaults to today's literal; no resource address changes). **UNVERIFIED as a run**: design only, no code. The implementing PR must attach a TEST `tofu plan` showing 0 changes (design already makes it an acceptance criterion). |
| No distribution deleted or recreated | Holds. The design forbids renaming `services` keys and `retired_services` entries, and routes the new id through a separate map because the `api_host_aliases` validation needs the old deployed key as the value. The origin `custom_header` value is an in-place attribute. Unmanaged shells are disabled or updated, deletion goes to the coordinator. |
| Nothing touches LIVE or Huawei | Holds for the design as written: step 2 and 4 on LIVE are explicitly gated on TEST evidence, a coordinator window and the launch guard; nothing is applied; the Huawei module is "validated only". Caveat in finding 1. |
| Public repo hygiene | No secret, account id or real data in the note; probes read the origin secret from the environment. The script has **0** legacy tokens (`grep -c kiorex` = 0); the old ids come in through `OLD_*` variables. |

## Offline test run (FIXTURE_TESTED, by me)

Load 11 at start (gate was < 40), Docker available, `caddy:2-alpine`.
- Real run with the five legacy ids supplied: **38 assertions, 0 failures** (matches the claim).
- Mutation 1, drop dot escaping: **2 FAIL** (underscore and any-char spellings accepted), exit 2.
- Mutation 2, accept a prefix match (anchor `^` removed): **2 FAIL** (prefix on the new id, two-id value), exit 2.
- Mutation 3, accept a two-id value (`(\s.*)?` tail on all three matchers): **1 FAIL** ("a two-id value is rejected", got `passport`), exit 1. My first attempt at this mutation produced an invalid Caddyfile (38 FAIL, not a real test); the corrected one is the result above.
All three mutations were caught; the script is not vacuous. Mutated copies lived in the scratchpad only; the worktree stayed clean.

## Findings

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Low (doc, but gates step 4) | Design row 6 says the `cdn_api_edge` modules have "no literal; value comes from tfvars". True for AWS (`backend_service`, falls back to the key). **False for Huawei**: `cdn_api_edge/huawei/main.tf:36` sets the header to `each.key`, takes no `backend_service`, and the stack passes no aliases to it. Huawei is never applied today, but pilot and prod can select it. Step 4 would then lock out a Huawei deployment that still sends the registry key. | Correct row 6. Add one line: before step 4, either the Huawei module gets the same additive `lookup` (default = key), or step 4 states "Huawei is not deployed in this environment" with evidence. No Huawei apply in this series. |
| 2 | Low | `service_header_ids` is keyed by the current value, so one entry (for example the legacy API id) flips **every** distribution that shares that backend at once (the API host, the widget host and any direct use). The design lists them together, but it should say that "one distribution per window" is not achievable for these, and that the group is the unit. | One sentence in 5.1. |
| 3 | Low | Step 2 must wait until step 1 is deployed and probed on **every** origin host of that environment, not one host (a mixed fleet is the same outage as no step 1). | One sentence in 5.1. |
| 4 | Info | The webhooks id answers 404 on `/api/v1/health/live` by design (the handler only exposes the webhook path); 6.2 already says so. | None. |

None of the findings changes the order, risk rating or rollbacks.

## Decisions for the coordinator (design section 3)

| ID | Question | Recommendation |
|---|---|---|
| **D1** | Header id for the platform API: `kiorly.api` (alias host that already serves it) or `kiorly.platform-api` (avoids overloading the registry note "planned gateway")? | **Accept `kiorly.api`.** It follows the existing rule "header id = id of the host the visitor used", needs no new registry entry and no invented name, and the stale registry note is fixed in step 4. If a product gateway is already planned under that id, pick `kiorly.platform-api` now. |
| **D2** | Header id for the patient web `/api/*`: `kiorly.marketing` (the registry id serving it today) or a neutral name? | **Accept `kiorly.marketing`**, same rule and the same reason. The only risk (the patient site splitting later) would cost one more dual-accept cycle, which this design makes cheap. |

Both must be settled before step 1 is merged: step 1 accepts exactly the listed ids, so a later change means re-running step 1 and the offline script (`NEW_API`, `NEW_MARKETPLACE` overrides). `kiorly.admin`, `kiorly.webhooks` and `kiorly.passport` are not in question.

## Evidence

- Labels: MEASURED (greps, emit counts, source reads), FIXTURE_TESTED (Caddy validate, 38 assertions, 3 mutations), UNVERIFIED (`tofu plan` run, CloudFront state, Pharmacy/Lab/Passport/provider repos).
- No deploy, no push to the workspace branch, no change to any repo other than this mailbox file.
- Second distinct reviewer per V22 risk 3 is still required before merge.
