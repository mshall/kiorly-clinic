# Launch readiness matrix G01-G20 (D-D, 23 Dec 2026)

Evidence labels: CODE-READ, MEASURED. Nothing here is DEPLOYED to production. No guard, manifest or registry was edited to produce this file.

## Source of every status
- Evaluator: `node launch-gates/launch-eval.mjs` run on Clinic `origin/main` (MEASURED 23 Dec 2026): `PASS 0, FAIL 7, BLOCKED 6, STALE 0, NOT_RUN 7, mandatory 20, declaredMismatches 0`, `VERDICT: NO_GO`. This equals the result of Deploy to AWS run 51310035075 (head `b746237e`, step "Launch block (fail closed, V20 G19/G20)" failed; the `deploy` job did not reach AWS credentials).
- Rows below are generated straight from `launch-gates/launch-manifest.json` (candidate `observed-main-heads-2026-12-19`, gate records dated 2026-12-19). `founderApproval.approved` is `false`.
- Caveat (UNVERIFIED): the gate records have not been re-measured since 19 Dec 2026. Later merged work (for example the guard being active in `deploy-aws.yml`, provider repository activity) is not yet reflected as evidence. The evaluator only counts a current PASS with a real-test artifact, matching SHA set and fingerprints, so the verdict stays NO_GO until the owners re-record gates.
- Dependency column: `config`, `contracts`, `flags`, `infrastructure`, `migrations` are fingerprint inputs (all recorded as `null` in the candidate, so any PASS depending on them would read STALE). Gate-to-gate dependencies are named in the blocker text.

## Gate table
| Gate | Description | Status (evaluator) | Evidence reference | Remaining work (blocker; retest) | Owner | Blocking dependencies |
|---|---|---|---|---|---|---|
| G01 | Original requirements traced, critical work and ownership conflicts cleared, contributors aligned | **FAIL** | none recorded | Zero acknowledgements; closure ledger incomplete; traceability check not yet built; retest: after ACKs arrive and the ledger is reconciled: node launch-gates/tools/check-traceability.mjs | coordinator | config |
| G02 | Real independent provider repository, clean-checkout build and CI, distinct deployment, runtime, config, health and rollback | **FAIL** | none recorded | Provider repository not created; extraction not performed; retest: create or confirm the repo, then run the clean-checkout CI and the independent deploy and rollback drill | provider-separation lane | config, infrastructure, migrations |
| G03 | R1-R6 all zero across the combined estate; no grandfathered debt, hidden copies or disabled scanners | **FAIL** | none recorded | Boundary scanner unmerged; baseline non-zero; retest: merge the stack, run the scanner on the combined repository graph, reproduce R1-R6 counts | boundary lane | contracts, migrations |
| G04 | All data writes have one owner; forbidden cross-role access denied; reconciliation and restoration pass | **NOT_RUN** | none recorded | ; retest: run after data-split merges and TEST roles exist | data-split lane | migrations, config, infrastructure |
| G05 | Real provider, identity, booking, payment-sandbox and messaging-sandbox contracts incl. version skew and outage handling | **FAIL** | none recorded | Ports not wired end to end; PR unmerged; retest: merge #424 successors, wire real callers/receivers, run skew and outage tests on TEST | service-ports lane | contracts, config |
| G06 | Stop Marketplace runtime and block its endpoints in isolated TEST; direct provider operations continue; no hidden Marketplace traffic | **BLOCKED** | none recorded | Depends on G02 and G05; retest: run the drill after G02 and G05 PASS | separation QA | flags, config, infrastructure; Depends on G02 and G05 |
| G07 | Stop Provider Services; Marketplace browsing continues on stale-safe projections; no false confirmations or duplicate writes; recover and reconcile | **BLOCKED** | none recorded | Depends on G02 and G05; retest: run the drill after G02 and G05 PASS | separation QA | config, infrastructure; Depends on G02 and G05 |
| G08 | Stop Clinic; run a complete independent Pharmacy Switch and another product; no Clinic dependency or second job writer | **NOT_RUN** | none recorded | ; retest: run after Hub PostgreSQL store and receivers are verified on TEST | switch lane | migrations, config |
| G09 | Last-slot concurrency across website, reception, app and Marketplace yields exactly one reservation; replay and cancellation consistent | **NOT_RUN** | none recorded | ; retest: run after booking contract is wired | booking lane | migrations, contracts |
| G10 | Payment outage and late callbacks preserve booking state, no duplicate charges, reconciled outcomes, no real side effects | **NOT_RUN** | none recorded | ; retest: run after G05 payment sandbox contract passes | payments lane | contracts, config |
| G11 | Delayed, duplicated, reordered events and queue interruption: no lost work or duplicate business effects | **NOT_RUN** | none recorded | ; retest: run after transport merges | events lane | contracts, migrations |
| G12 | Stop Control Center and shared dependencies: safe degradation, isolation, authorization expiry, recovery; security failures fail closed | **NOT_RUN** | none recorded | ; retest: run drill on TEST | platform lane | flags, config |
| G13 | Deploy and roll back Marketplace and Provider Services individually in both orders; unchanged opposite release; N-1 compatibility | **BLOCKED** | none recorded | Depends on G02; retest: run after G02 PASS | release lane | infrastructure, migrations; Depends on G02 |
| G14 | Enabled-by-default tests, admin disable persistence, permission checks, effective-state parity, emergency controls | **FAIL** | none recorded | Unintended default-off features remain; policy tests incomplete; retest: migrate unintended defaults in TEST, add CI tests, rerun the inventory | flags lane | flags, contracts, config |
| G15 | Provider websites and six product-specific end-to-end journeys through real TEST screens and read-back, incl. mobile and four languages | **BLOCKED** | none recorded | Lane PRs unmerged; flag held OFF until all lanes pass; retest: merge lanes, enable once on the combined candidate in TEST, run journeys | provider-sites lane | flags, contracts, config |
| G16 | Inherited Switch, platform and 32-section requirements with actual evidence and zero unresolved mandatory items | **FAIL** | none recorded | Large unresolved mandatory set; retest: reconcile ledger against code and TEST runs | coordinator | contracts, migrations, config |
| G17 | Security, tenant and branch isolation, privacy, accessibility, synthetic load, backup restore and fault drills meet criteria | **NOT_RUN** | none recorded | ; retest: run on the integrated TEST candidate | security and QA | config, infrastructure, migrations |
| G18 | AWS TEST deployment verified against exact integrated artifacts; Egypt hosting qualification, market isolation and rollback readiness reviewed | **BLOCKED** | none recorded | No integrated candidate; Egypt qualification not executable yet; retest: deploy the candidate to TEST and verify digests | release lane | infrastructure, config, migrations |
| G19 | Zero incremental GitHub spend, budget-aware CI, trustworthy merge checks, no accidental release path | **FAIL** | REAL_TEST (local-ci) https://github.com/mshall/kiorly-clinic/pull/374 | Guard unmerged in all repos; marketplace change pending; no server-side protection on Free; spend unverified; retest: after guard PRs merge: node launch-gates/tools/audit-deploy-paths.mjs; read billing with a user-scope token | release lane | infrastructure, config |
| G20 | Independent release evaluation rejects invalid candidates; a pass produces only ELIGIBLE_FOR_FOUNDER_REVIEW; founder approval always separate | **BLOCKED** | FIXTURE (local-ci) https://github.com/mshall/kiorly-clinic/pull/374 | Not merged; fixture-level proof only; a true PASS needs the all-gates run; retest: merge the PR, run the tests in CI, then re-evaluate on the integrated candidate | release lane | config |

Totals: FAIL G01 G02 G03 G05 G14 G16 G19; BLOCKED G06 G07 G13 G15 G18 G20; NOT_RUN G04 G08 G09 G10 G11 G12 G17.

Critical path (CODE-READ from the blockers): G02 (provider repository and independent deploy) and G05 (wired signed ports) unblock G06, G07, G13; G20 needs an all-gates run; the founder approval for G20 is separate and never inferred (`launch-eval.mjs` cannot promote).

## The nine #423 flags: four distinct states
Source: Clinic PR #423, merged 22 Dec 2026T20:02Z as `64b1728a` (`[skip ci]`): adds the nine flags to `UNMANAGED_DEFAULT_ON`. Registry keeps them `launchLocked: true`.

Flags: `clinic.free_forever_v1`, `clinic.passport_portal_v1`, `clinic.passport_signin_v1`, `clinic.passport_identity_v1`, `clinic.passport_consent_v1`, `clinic.passport_v2_g2`, `clinic.passport_v2_commerce_v1`, `platform.i18n_fr`, `platform.i18n_es`.

| State | Status | Evidence |
|---|---|---|
| Code complete | YES, merged to Clinic `main` (FIXTURE_TESTED: 570 feature-flag tests, web i18n-latin 48/48, api tsc clean per the PR body; not re-run here) | PR #423, `64b1728a` is an ancestor of `b746237e` (MEASURED with `git merge-base --is-ancestor`) |
| TEST deployed | NO evidence. The merge carried `[skip ci]`. The last successful Deploy to AWS that reached the deploy step is run 50396697426 (18 Dec 2026, `b41dba7e`), before #423. Run 51309741967 (head `b746237e`): `deploy` job skipped. Run 51310035075: blocked by the launch guard. | `gh run list` / `gh run view` (MEASURED) |
| Production deployed | NO. No deploy of any commit containing #423 has passed the launch guard. | run 51310035075 NO_GO |
| Production activated | NO. The PR limits the change to deployments with no control plane (TEST/local); a managed deployment still needs gate evidence, explicit OFF at any layer wins, and the MFA step-up path is untouched (PR body, CODE-READ). fr/es also need reviewed bundles first. | PR #423 body |

## Maintenance
Regenerating this table is mechanical (read `launch-gates/launch-manifest.json`, run `launch-eval.mjs`). No generator was added to the repo in this change.
