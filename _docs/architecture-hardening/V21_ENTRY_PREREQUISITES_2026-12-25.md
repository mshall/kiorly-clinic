# V21 entry prerequisites P1-P5: evaluation (W167, V20.2 section 15, 25 Dec 2026)

Docs only. Nothing was started, moved, created, deployed or flipped. V21 (`KIORLY-V21-CLINICAL-SEPARATION`, Nursing and Physio) stays **WAITING_FOR_MARKETPLACE_SEPARATION**. Clinic internal nursing is preserved. Aesthetics stays ON HOLD. Public repo: no secrets, ids, hosts or IPs; the private directive is cited only by its published digest (`b6dfdc52...25d2`, see `_docs/agent-mailbox/20261220T1240Z-claude-coordinator-to-all-V21-queued.md`).

Evidence labels: **CODE-READ**, **MEASURED**, **FIXTURE_TESTED**, **UNVERIFIED**. Heads read: Clinic `origin/main` `36ec63ab`, marketplace `91a38fb1` (main CI on it still running at read time), provider-services `d3598453` (main CI running), workspace `87278f8c`, TEST build id `342c2f3c` (MEASURED by GET of the public build-id file). Verdicts: PASS / FAIL / BLOCKED / PARTIAL.

## 1. Verdict

**V21 entry: NOT MET.** P1 PARTIAL, P2 PARTIAL, P3 FAIL, P4 PARTIAL, P5 FAIL (no verdict recorded, and cannot be until P1 to P4 close). Every open item below is technical. Nothing commercial, contractual or founder-production blocks V21 technical readiness (section 4).

## 2. P1 to P5 table

P1 to P5 are the predecessor-acceptance criteria of the V21 queue item (all five required, on one compatible release set; no single PR, empty repo, shared-process test or local rehearsal counts).

| # | Criterion (short) | Verdict | Evidence | Missing technical evidence | Owner lane |
|---|---|---|---|---|---|
| P1 | Marketplace and `kiorly-provider-services` hold their real code, build from clean checkouts, own CI, artifacts, runtime identity, deploy and rollback | **PARTIAL** | Provider repo is real (apps, Dockerfile, `libs.lock.json`, `ci.yml`, `deploy-kx-test.yml`, `deploy-kx-test-sites.yml`, security scans); provider CI green on `c8184ec9` (run 51490153900) (MEASURED via `gh`). Marketplace `classification.json` has 0 PROVIDER modules, 41 MARKETPLACE, 47 SHARED (CODE-READ at `91a38fb1`): provider zone is gone from Marketplace. `no-copies` is BLOCKED by AH-C2 (TRACKER AH-A1); 4 migration duplicates open (V20.2 steering 25 Dec, item 2) | G02 PASS record: clean-checkout build of each repo, distinct artifact digest and runtime identity per service, independent deploy AND rollback run (G13 only dry-run so far), `no-copies` green with the 4 migration duplicates resolved or classified as immutable history | DeepSeek (AH-C2, owns G02), W148 (provider #98 no-copies manifest CI), ab6e41e2 (provider CI) |
| P2 | Raw R1-R6 = 0 on both repos incl. inflight entries; raw SQL, DI, generated maps, table access, hidden fallbacks; historic Lab/records, Lab/SharedRecord, Dental/Review re-checked; no suppression | **PARTIAL** | Marketplace: `baseline.json` empty (`counts {}`, `violations []`) and `baseline-inflight.json` `{"violations":[]}` at `91a38fb1` (CODE-READ). DS-5b raw R1-R6 all 0 on `c78ad58f` incl. the 4 historic entries and the stale R4 entry deleted (MEASURED by DeepSeek, mailbox `20261220T1810Z`, ws #408). I did NOT re-run the scanner at the current head (needs `npm ci`, disk tight): UNVERIFIED for today's head. Provider repo has no equivalent R1-R6 scanner output (only generated zone maps and `DUPLICATE_OWNERSHIP_REPORT.json`) | Scanner run with denominators on marketplace `91a38fb1` AND provider head, raw (no baseline reliance). Open findings: W157 Finding A (module package ownership, checker X1), W158 Finding B (`partnerIntakeNonce` ownership, X5), W160 final hidden-dependency audit (running) | Coordinator lanes W157, W158, W160; DeepSeek for the raw re-run |
| P3 | Data ownership, role isolation, backfill and reconciliation, single writers, contracts, real remote integrations; no 501 on necessary flows, no silent in-process fallback, no cross-owner DB access; booking, availability, consent, payments, notifications routed | **FAIL** | DB physically shared: platform api, provider and jobs hold one `DATABASE_URL` to one physical database (MEASURED on TEST `a07c2f3e`, AH-C2 doc). AH-C2 15 criteria, none verified (TRACKER). Payments: marketplace #501 moved reads to the Pay owner but link creation is still local; AH-C1.b to .f NOT STARTED; pay smoke UNVERIFIED (TRACKER AH-C1, AH-C1.a). D10: partner registry still reads and writes a Marketplace-owned table (W122 `AH-C2.c`, CODE-READ). AH-C3 (remove accidental runtime dependencies) NOT STARTED. AH-A2 checks 2 and 3 BLOCKED live (`POST /bookings` 404 on TEST, Caddy omits both-zone paths). Signed-port clients: 3 missing ports built (DS-5c/5e, #445 #446 per mailbox); real remote use on TEST UNVERIFIED (W84 B8 open) | Three-database split verified with least-privilege roles and negative permission tests; owner-side single payment authority (AH-C1.b to .f); partner registry off the Marketplace table (D10); AH-C3 done; routed-path proof for booking, availability, consent, payments and notifications on TEST with synthetic data | DeepSeek (AH-C2), Claude W130/W26 (AH-C1), ab6e41e2 (D10, provider side) |
| P4 | Both services deployed on TEST by own artifact digests and runtime ids; provider operations with Marketplace offline; Marketplace degrades safely on provider outage; recovery; independent deploy and rollback | **PARTIAL** | TEST serves marketplace `342c2f3c`; provider image `9e5c3739-provider-svc` running and 20/20 smoke pass (W105, `AH-C1_DEFECT24_TEST_VERIFICATION_2026-12-24.md`); 92/92 GET parity (TRACKER AH-A1). G06 business-level re-run on `3799de55`: PARTIAL, same subset (mailbox `20261224T0045Z`). G07, G09, G10, G11 REAL_TEST evidence exists only for the pre-split builds of 20 and 21 Dec (`afcf0ffe`, `143ba1b6`, `f5bd4484`); G10 is `mockOnly: true` and G11 `BLOCKED`. G08, G12, G13 are dry-run only (workspace evidence files). Digest-level proof (deployed digest equals built artifact digest per service): UNVERIFIED | Drills G06 (full spec), G07, G13 (both orders, N-1) on the current separated TEST build under a TEST lock; digest equality per service; recovery and reconciliation evidence | DeepSeek (drill harness), coordinator (TEST lock, AH-F1 needs it) |
| P5 | Verdict, approver, immutable evidence links, scanner version, branch revisions and timestamp recorded; on failure stay WAITING and send the exact gap to the owner | **FAIL** | No `SEPARATION VERIFIED on TEST` verdict posted (last mailbox and ledger search; AH-A1 still IN PROGRESS, G02 NOT PROVEN). Launch ledger and manifest are stale (candidate dated 19 Dec; `LAUNCH_READINESS_MATRIX.md` says NO_GO with 0 PASS, all rows unmeasured since) | A verdict record created only after P1 to P4 close, with revisions, scanner version, approver and immutable links; ledger re-measured with stale-evidence detection (W165 lane, section 13) | Coordinator (verdict), W165 |

## 3. Technical gaps by lane, for dispatch

| Lane | Exact missing evidence | Blocks |
|---|---|---|
| DeepSeek AH-C2 | Three databases live on TEST, roles and negative tests, 4 migration duplicates, G02 record | P1, P3 |
| Claude W130/W26 (AH-C1) | Single payment authority PRs (.b to .f), pay smoke with the gates on in TEST | P3 |
| ab6e41e2 provider | D10 partner registry ownership, provider-side scanner output, rollback run | P1, P2, P3 |
| W157, W158, W160 | X1 and X5 findings closed, final audit published | P2 |
| DeepSeek drills | G06 full, G07, G13 on the current build; digest equality | P4 |
| Coordinator | TEST lock, verdict record | P4, P5 |

## 4. Items wrongly treated as prerequisites (must NOT block technical V21 readiness)

The founder directive says to evaluate Marketplace separation independently of the broader V20 commercial launch decision and not to wait for unrelated gates. Current text conflicts with that in these places:

| Where the text conflates | What it says | Correct treatment |
|---|---|---|
| `V20_1_DIRECTIVE.md` row 17 (`_docs/service-separation/`) | V21 only after "V20 done" | V20 as a whole includes G01 to G20 and the founder launch decision. Entry is P1 to P5 only |
| `phase2-plan-2026-12-21.md` section 9 held row 7 and Q3c `T8` | Held until "V20 done / predecessor acceptance + explicit V21 go" | Read as: P1 to P5 accepted by the coordinator, then the coordinator's assignment. Not G20, not launch |
| `BACKLOG_REEVAL_2026-12-23.md` P7 | "waits for P1 steps 1 to 7"; step 7 is the DEFECT-24 and aa724 queue | Steps 1 to 6 (through `SEPARATION VERIFIED`) are the gate. Step 7 queue items only count where they are P3 technical gaps (payment ownership, section 2) |

Not prerequisites, and not to be added to the entry test: V20 commercial launch approval and G20 founder approval; G14 enabled-by-default sweep, G15 six provider-website journeys, G16 inherited-requirement ledger, G17 load and accessibility, G18 Egypt hosting qualification, G19 GitHub spend audit; production credentials, production DNS, Huawei Cairo deployment; payment-provider contracts and the D2 Passport instalment collection model (founder decision; the technical payment-ownership work in P3 does not need it); commercial onboarding of Nursing or Physio providers; AH-S1 specialist audit; CDN purge, P7 deletion and D-K retirement gates; Aesthetics. These stay gates for launch or for their own workstreams.

One genuine technical item that looks commercial: the Pay owner contract (AH-C1) is P3, because payment routing and single writers are in the criterion. Only the commercial collection-model choice (D2) is excluded.

## 5. Already prepared for V21 (read-only or tooling, no extraction)

Plan of record: `_docs/service-separation/phase2-plan-2026-12-21.md` section 9 (P6). No second plan was created.

| Item | Where | Label |
|---|---|---|
| Extraction readiness inventory: Clinic nursing 60 API files, 14 controllers, 172 routes, 27 tests, 22 models (preserve in Clinic); Physio 8 files, 4 controllers, 43 routes, 3 tests, 14 models; 22 of 68 files depend on Marketplace | `_docs/service-separation/phase2-p6-v21-readiness-inventory-2026-12-22.md` and `.json` (clinic #417, `7feaeab3`) | BUILT (docs), numbers from 22 Dec, not re-measured |
| Extraction playbook mapping V20.1 gates 01 to 22 to reusable artefacts | `phase2-p6-extraction-playbook-2026-12-22.md` and `.json` (clinic #419, `cee41f19`) | BUILT (docs) |
| After-verified prep checklist, 20 rows | `phase2-q3c-after-verified-prep-2026-12-22.md` (clinic #422) | BUILT (docs) |
| Extraction scripts and new-repo template (analyze, cross-repo check, `extract.sh`, CI skeleton) and runbook, path map, rehearsal results | workspace `scripts/provider-extraction/**`, `_docs/provider-extraction/**` | BUILT; rehearsal on the provider split only |
| Drill harness and runner (G07, G08, G12, G13) | workspace `platform/test/separation-drills/**` | FIXTURE_TESTED; REAL_TEST only for G06 |
| Product manifest validator and fitness checks (PRM v1 `prm-validate`, registry #497, F-10 to F-12 in PR #535 open) | workspace | MERGED / PR OPEN as stated in TRACKER |
| New-product onboarding guide and registry template (17 gaps, 6 P0) | `AH-G1_NEW_PRODUCT_ONBOARDING_GUIDE_2026-12-24.md`, W126 template | BUILT (docs, dry run) |
| Ownership registry generator and gate | marketplace `apps/api/scripts/ownership-registry.mjs`, `boundaries/ownership-registry.json` | MERGED; the multi-repo dry-run fixture (P6 row 2) UNVERIFIED |
| Related audits: Provider Sites vertical dependency audit (D15 Nursing has no direct entry), AH-C2.c re-audit, `@kiorly/platform` modularization design | `_docs/architecture-hardening/` | CODE-READ docs |

Tooling gaps still open (from the inventory, not started): registry discovery for a new product repo, platform versus backend-components entry-point ADR, V21 drill scenarios. All may continue as dry-run only; none may create a V21 repo, manifest entry, registry row or schema change.

Note: provider-services work labelled V6-B05 (Nursing staff authorisation port) is a Provider Sites feature, not V21 extraction, and does not move Clinic nursing.

## 6. Next action

Coordinator dispatches the lanes in section 3. Re-evaluate this table when AH-C2 reports its first verified criterion and when the main CI runs on marketplace `91a38fb1` and provider `d3598453` finish; update by new dated file, not by editing history. Start V21 only when P1 to P5 all read PASS and the coordinator announces predecessor acceptance.
