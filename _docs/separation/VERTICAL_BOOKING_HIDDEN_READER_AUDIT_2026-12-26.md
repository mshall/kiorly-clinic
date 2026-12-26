# VerticalBooking hidden reader and writer audit (W602, 26 Dec 2026)

Founder V22.1 P0 item 2. Scope: every canonical Kiorly checkout under the Work folder, at each repo's `origin/main` (marketplace `c0007b1a`, backend-components `c90df74`, provider-services `5ddaa42d`, clinic main). Read-only audit plus three small PRs. No TEST window, no deploy, no P5a run, no flag. Evidence labels: CODE-READ, MEASURED (recorded by W588), FIXTURE_TESTED, UNVERIFIED.

## 1. The three "relation does not exist" lines

Verdict: all three come from the host runner `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5-run.sh`, not from the driver JavaScript and not from any product reader. CODE-READ plus recorded counts. Line level is UNVERIFIED (see the gap below).

| # | Origin | Statement shape | When |
|---|---|---|---|
| 1 | `providersplit-p5-run.sh` line 62, `BP0` | `pgq platform "select count(*) from \"VerticalBooking\""` (superuser, `platform` DB) | before the run, table quarantined |
| 2 | same file, line 102, `BP1` | same count after the run | after the run |
| 3 | same file, line 105, `BPS` | `select status\|\|'='\|\|count(*) ... where sub like 'p5ivg_<run>_%' group by status` | after the run |

Why this and not a product reader:
- 3 statements = 3 lines (W588: "count(*) twice and the status count"). The second quarantine cycle ran no p5 run and logged 0.
- The driver pool (`scripts/separation/p5-ivg-driver.mjs` line 96) uses `DATABASE_URL`, the Provider database `kiorly_provider`, where the owner table exists; it never opens `platform`.
- Provider clone error lines 0, Marketplace reads added 0, Marketplace table insert counter unchanged at 9,663 (MEASURED by W588): nothing reached the quarantined table.
- Correction to W588 wording: "the driver's own harness queries" is right in substance; the origin is the host runner script (the same run), not `p5-ivg-driver.mjs`.

Gap: the raw Postgres container log (the lines and their STATEMENT text) cannot be read with the existing read-only views (`host|ledger|provdb|counts|platformhash|sizes|kvchurn`), and the TEST Postgres logs are not in CloudWatch. The attribution therefore rests on code, counts and counters, not on the log lines themselves. Fix in PR clinic `claude/w602-hidden-readers`: the three queries now ask `to_regclass` first, so the next run produces zero lines from the harness and any line that appears is a true hidden-reader signal.

## 2. Classification rules

| Class | Rule (all conditions) |
|---|---|
| HARMLESS_ABSENCE_ASSERTION | The text cannot read or write the Marketplace table: event names, derived identifiers and labels, comments and docs, immutable migration history, registries and placement JSON, and tests or guards that only assert non-access (decoy seed in the Provider-owned port test, throwing proxy, planted-site fixture). It disappears or stays inert at P5b without any change. |
| LEGITIMATE_NEEDS_PROVIDER_CONTRACT | It reaches booking data only through the signed owner port (`zoneReads.of('VerticalBooking')`, owner `PROVIDER`, typed 503 `ZONE_READ_UNAVAILABLE` when absent), or it is the Provider's own table inside the Provider service and tests, or it is an explicit manual operator tool bound to the owner database or the cutover and rollback path that refuses typed when the relation is absent (allowed only until P5b, never run during a window). |
| UNAUTHORIZED | Any code, list entry or test seed that reads or writes the Marketplace-database copy outside the above: raw SQL, `MARKETPLACE_OWNED_ACCESS` or `MARKETPLACE_OWNED_READS` for the table, a mirror write, an OFF-path read, list-driven binding that serves the table. |

No allowlist was widened and no guard weakened: the only register edit is a removal.

## 3. Findings (file:line at the pinned origin/main)

Zero hits: pay-contract, erx-core, health-twin, patient-identity, account, lab, pharmacy, business-mobile, ui-components, provider-sites, premium-components, workspace-private, migration-hub, and the private product (generic wording, repo under the Work folder). No dmmf or generic model iteration in marketplace or backend-components `src`. No view, function or trigger naming the table in any migration. No infrastructure reference outside the P5 and P5a runner and documents.

| Repo | file:line | Form | Class | Action |
|---|---|---|---|---|
| marketplace | `apps/web/e2e/reliability/stack.mjs:33,43,45,46,49` | raw SQL `DELETE` and `INSERT` into the table (manual reliability stack) | UNAUTHORIZED | FIXED, marketplace PR 593 (seeding removed, register row removed, shrink only) |
| marketplace | `apps/api/src/growth/marketplace-reads.providers.ts:7,12` | binds `MARKETPLACE_OWNED_DELEGATES` and `MARKETPLACE_OWNED_ACCESS_OPS`, which carry `verticalBooking` through the vendored backend-components 0.33.0 | UNAUTHORIZED (list-driven, never observed reaching the table on TEST) | Closed by backend-components draft PR 177 (0.34.0) plus marketplace draft PR 581 (W566, DRAFT, not touched) after the Provider release |
| backend-components | `src/common/ports/owner-reads.port.ts:42,46,101` | delegate in both owner lists and in `MARKETPLACE_OWNED_ACCESS_OPS` | UNAUTHORIZED (transitional) | Same PR 177 |
| provider-services | `apps/api/src/verticals/vertical-booking-store.ts` `vb()`, `mirror()`, `market()`, `useMarketplace()` | every write mirrored best effort to the Marketplace copy; Marketplace access as primary when `kiorly.vertical_booking_owned_store` is OFF | UNAUTHORIZED | FIXED, provider-services PR 184 |
| provider-services | `apps/api/src/verticals/verticals.service.ts:31` | `@Inject(MARKETPLACE_OWNED_ACCESS)` plus `store.useMarketplace(...)` (the only handle site) | UNAUTHORIZED | FIXED, PR 184 |
| provider-services | `apps/api/src/onboarding-kpis/onboarding-kpis.service.ts:36` | OFF branch `marketOwned.verticalBooking.groupBy` | UNAUTHORIZED | FIXED, PR 184 (baseline 47 to 44, `--update-baseline`, removal only) |
| clinic | `providersplit-p5-run.sh:62,102,105` | superuser count on the quarantined table | harness, caused the 3 lines | FIXED, clinic PR 728 (`plat_q` catalogue probe first) |
| marketplace | `apps/api/src/care-hub/care-visits.ts:48` | `zoneReads.of('VerticalBooking')` | LEGITIMATE_NEEDS_PROVIDER_CONTRACT | none; typed degrade when the owner peer is down |
| backend-components | `src/ops/control-center-customer-success.service.ts:405,406,1031,1180,1185`; `src/reliability/reliability.service.ts:116,154,267` | `zoneReads.of('VerticalBooking')` (customer success and reliability reports) | LEGITIMATE_NEEDS_PROVIDER_CONTRACT | none; already on the owner port |
| provider-services | `verticals-zone-reads.ts:10`, `store.own()`, int specs on the own table | the Provider's own table | LEGITIMATE_NEEDS_PROVIDER_CONTRACT | none |
| provider-services | `scripts/vertical-booking-{backfill,replay,rehearsal}.mjs`, `provider-group-sync.mjs` | manual cutover and rollback tools (use `to_regclass` guards) | LEGITIMATE (tool, until P5b) | must not run during a P5a window |
| marketplace | `apps/api/scripts/data-split-*.mjs` | generic `information_schema` and registry-driven operator tooling | LEGITIMATE (tool, until P5b) | must not run during a window |
| clinic | `providersplit-p5a.sh/.tf`, `scripts/separation/*` | the quarantine tooling itself (names the table to rename and check) | LEGITIMATE (operator tooling) | none |
| marketplace | `apps/api/prisma/schema.prisma:6039`; `boundaries/generated/model-databases.json:577`, `table-database-map.json:2994`, `table-ownership.json:232` | model and placement registries | HARMLESS (leaves with the P5a flip PR 581) | none now |
| marketplace | `care-visits.unit.spec.ts`; `vertical-booking-boundary-register.unit.spec.ts`; `vertical-booking-reference-register.unit.spec.ts`; `test/care-hub-vertical-read.int.spec.ts:17`; `test/flag-off.contract.cases.ts:108-109`; `test/webhook-routing.int.spec.ts` and `test-two-service/*` | absence assertions, decoy row for the owner-port test, comments, event names | HARMLESS_ABSENCE_ASSERTION | none |
| marketplace | `growth-ops/provider-followup-facts.ts:104` | derived field `firstVerticalBookingAt` | HARMLESS | none |
| backend-components | `owner-port-catalogue.ts:29`, `model-databases.json:580`, `flag-catalogue.ts:135`, specs; `control-center-*.ts` derived fields | catalogue, placement, flag name, derived labels | HARMLESS | the flag leaves with the backend-components contract release |
| clinic, contracts, workspace, dental, radiology | `apps/api/src/common/vertical-events*.ts`; event names `VerticalBookingHeld`, `VerticalBookingHoldResolved`, `VerticalVisitOutcome`; `hybrid-domains.json:58`, `extraction-manifest.json:551` | event names, registries | HARMLESS | none |

Event consumers: the event names carry no table reference; every consumer in dental, radiology and clinic works on the event payload only.

## 4. Order of landing

1. Provider PR 184 (removes the Provider's use of the Marketplace handle for the table; compiles against 0.33.0 unchanged).
2. Clinic PR 728 (harness; the SSM document changes only at the next apply of the agent-roles stage, a window action).
3. Marketplace PR 593 (stack and register row), independent of the others; draft PR 581 must drop its `stack.mjs` row after 593 merges.
4. Backend-components 177 (0.34.0) and marketplace 581 (both DRAFT, W566, not touched here), after 1.

Do not merge PR 728 while a window runs from the current plan: it changes the run script that the document embeds (`providersplit-p5.tf` has no hash constant for the script, the driver sha constant is unchanged).

## 5. What the P5a re-run must show (not run here)

| # | Proof | Pass criterion |
|---|---|---|
| 1 | `db_log_relation_missing` | 0 lines, with the new harness (any line is a real hidden reader) |
| 2 | Postgres container log scan for the quarantine period, all databases | 0 `VerticalBooking` relation errors and 0 `VerticalBooking_p5_retired` access, with the statement text read, not only counted |
| 3 | Counters on `VerticalBooking_p5_retired` (`pg_stat_user_tables`: seq_scan, idx_scan, n_tup_ins, upd, del) before and after the quarantine | unchanged (a reader holding the OID would not error on rename) |
| 4 | p5a `plan` dependency rows `dep_*` (functions, views, triggers, FKs, other sessions naming it) | all PASS, 0 |
| 5 | Provider mirror and Marketplace handle activity: `mirror_log_lines`, mirror failures, Marketplace reads added | all recorded and 0 (after PR 184 the counters should not exist) |
| 6 | Parity (`part=p5`, migrate image `1893cae0`) | PASS at every step |
| 7 | Rename and reverse round trips | equal count, hash, catalogue and grants |
| 8 | No operator tool run (data-split, backfill, replay, group-sync, reliability stack) | none during the window |
| 9 | Gate before P5b | `vertical-booking-p5-inventory.mjs --zero marketplace` clean after 593, 184, 177 and 581 merged; Marketplace and Provider both ready 200 |

Rollback of every PR above: revert the PR; nothing is deployed and the P5a rename is reversible (P5b stays a founder-only step).
