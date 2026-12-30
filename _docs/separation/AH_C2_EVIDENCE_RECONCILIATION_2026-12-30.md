# AH-C2 evidence reconciliation (C1..C14, C15 noted), 30 Dec 2026

Author: `claude-ahc2-evidence-owner` (independent; implemented none of it). Docs only. Marks no criterion MET. `scripts/separation/ah-c2-verify.mjs` stays the only source of MET.

## 0. Basis and labels

| Item | Value | Label |
|---|---|---|
| Clinic `origin/main` read | `391b1eac9` | MEASURED (`git rev-parse`) |
| Verifier command | `node scripts/separation/ah-c2-verify.mjs` (and `--json`), default manifest, no `--reviews`, `--remote-heads` | MEASURED |
| Manifest | sha256 prefix `67474dbcc8c9`, `candidate.repos.*.sha` all `null` | MEASURED / CODE-READ |
| Verdict | `VERDICT: NO_GO`; `metOf14` 0, MET 0, NOT_MET 0, BLOCKED 1 (C04), STALE 0, NOT_RUN 13, C15 NOT_RUN | MEASURED |
| Queue | `_docs/agent-queue/WORK_QUEUE.md` at the SHA above, 77 rows tagged `SEPARATION-CRITERION` (67 DONE) | CODE-READ |
| PR states | `gh pr list` per repo, 30 Dec | MEASURED |
| Prior snapshot | `AH_C2_CRITERIA_STATUS_LEDGER.md` (Q-498), same verdict; PR lists here are newer | CODE-READ |

Evidence class ladder used: `LOCAL_VERIFIED` < `TEST_SNAPSHOT_VERIFIED` < `TEST_VERIFIED` < `TEST_RUNTIME_VERIFIED`. A merged PR, a locked flag, a DEPLOYED_TEST build id or a scratch record is NOT runtime evidence for any row.

## 1. Result at a glance

| C | Title | Verifier | Best existing class | Window or founder needed |
|---|---|---|---|---|
| 1 | Three databases | NOT_RUN | none | TEST window B1..B3 |
| 2 | Credentials isolated | NOT_RUN | none | TEST window; founder N7 tail |
| 3 | Negative permission tests | NOT_RUN | none (scratch only) | TEST window |
| 4 | Non-owned models accounted | BLOCKED | LOCAL_VERIFIED, stale | head freeze, no window |
| 5 | Zero authoritative copies | NOT_RUN | none | TEST window P5a + diff; founder P5b tail |
| 6 | One ledger per database | NOT_RUN | none | TEST window after B2 |
| 7 | Fresh install and upgrade | NOT_RUN | scratch record, not accepted | founder option A or B |
| 8 | Reconciliation | NOT_RUN | SCRATCH rehearsal, not accepted | TEST window after B3 |
| 9 | Payment ledger integrity | NOT_RUN | tooling only | restore + BEFORE + AFTER |
| 10 | Identity and consent integrity | NOT_RUN | tooling only | restore + BEFORE + AFTER |
| 11 | Independent deployment | NOT_RUN | none | TEST window, host memory |
| 12 | Marketplace-disabled Business E2E | NOT_RUN | fixtures only | B4, founder MFA steps |
| 13 | Backup, restore, rollback | NOT_RUN | listing only | upload after B2, rehearsal |
| 14 | CI without unjustified bypasses | NOT_RUN | none | head hold, dispatches |
| 15 | Independent verification | NOT_RUN | n/a | all of 1..14 + founder signature |

## 2. Per-criterion tables

Acceptance text is the manifest `threshold.text` (short quotes). "Remaining implementation" cites queue rows.

### C1 Three databases

| Field | Value |
|---|---|
| Acceptance | "3 of 3 services name their own database; 3 distinct"; env TEST; source: read-only T-11 switch-verify views |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #906 (Q-315), #924 (Q-371 converter), #928 (Q-421 switch env file) merged. Class: none (tooling, not a TEST measurement) |
| Missing | B1..B4 never run on TEST; Marketplace and kernel still on the shared `platform` database (manifest `blocker`) |
| Remaining implementation | Q-524 CLAIMED deepseek (workspace #650 draft), Q-533 (workspace #649 draft, stacked on #646), Q-532 OPEN (Clinic #981 draft) env rendering; Q-019 OPEN host memory |
| Responsible | coordinator (windows), deepseek, kimi |
| Depends on | C4 head freeze; Q-019; founder CP-23 steps 2 and 3 (kernel roles); Provider gate then B1 |
| Next action | Merge workspace #646 then #649/#650, Clinic #981; then request TEST window B1 |

### C2 Credentials isolated

| Field | Value |
|---|---|
| Acceptance | "4 roles per database (12 total); 0 foreign secrets"; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Design only: workspace #646 draft. Last scratch audit counted 88 foreign secrets (critical-path doc, 28 Dec, MEASURED then). Class: none |
| Missing | Phase B roles on TEST; foreign-secret audit emitter; per-service env rendering merged |
| Remaining implementation | Q-524, Q-533, Q-532 (above); no other row found |
| Responsible | deepseek (Q-524/Q-533), kimi (Q-532) |
| Depends on | C1 B1; founder CP-23 step 3; N7 old-login retirement is founder-only and outside the metric |
| Next action | Review and merge workspace #649 then #650 (row Q-524) |

### C3 Negative permission tests

| Field | Value |
|---|---|
| Acceptance | "0 failures; denials at least 123 per database"; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #909, #922, #968 merged (jobs grants fixes, matrix). Class: LOCAL/scratch only, TEST readback NOT_RUN |
| Missing | `rolecheck view=all` on all three databases; `PayWebhookInbox` TEST readback after #968 |
| Remaining implementation | Q-597 OPEN (claude); Q-466 follow-ups for `mt-` probes |
| Responsible | claude (Q-597) |
| Depends on | roles on all three databases (D5), B1 |
| Next action | Row Q-597: one TEST window readback of `PayWebhookInbox` for jobs, then attach to the manifest |

### C4 Non-owned models accounted

| Field | Value |
|---|---|
| Acceptance | "0 unowned; 0 without expiry; 152 non-owned accounted (149 transitional and 3 contract)"; env LOCAL or CI |
| Measured | BLOCKED: BLOCKER_RECORDED, CANDIDATE_HEAD_UNSET, REMOTE_HEAD_UNCHECKED, NO_VERIFIER |
| Existing evidence | `evidence/c4-non-owned-accounted-20261228.json` (sha256 `b723007a...`), kind MEASURED, env LOCAL, computed at provider-services `21da63f0`. Class: LOCAL_VERIFIED. Stale: Provider `main` is now `ec140715` (#202), record expiry 2026-12-30T15:31Z per the critical-path doc (CODE-READ) |
| Missing | candidate heads fixed by the coordinator; re-run at the frozen heads; a verifier review record bound to that head |
| Remaining implementation | none for the script (Clinic #963, #966 merged); Q-383 DONE records the freeze rule |
| Responsible | coordinator (freeze), deepseek or kimi (re-run), second family (review) |
| Depends on | Q-383 re-freeze after PR 731, BC 264..266, Marketplace 739/740 settle |
| Next action | After freeze: `node scripts/separation/ah-c2-c4-independent.mjs` with the new `--schema`, `--owners`, `--claimed` refs, register, then verifier with `--remote-heads` |

### C5 Zero authoritative copies

| Field | Value |
|---|---|
| Acceptance | "non-owned tables 0 or documented"; quarantine "9,663" rows, hash equal; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #969 (runbook), #921 (design/checker) merged. Class: none |
| Missing | P5a re-run (closure window 5); per-database catalog diff after B3 (first real diff on `platform` is expected to fail, UNVERIFIED) |
| Remaining implementation | Marketplace #581 DRAFT and BC #177 DRAFT (P5 contract step); no row for the diff itself beyond Q-366 follow-ups |
| Responsible | coordinator (window), Marketplace #581 owner |
| Depends on | Provider gate windows 1..5, B3 |
| Next action | Land BC #177 then Marketplace #581 only after P5a passes; request the P5a window |

### C6 One ledger per database

| Field | Value |
|---|---|
| Acceptance | "1 directory per database; 0 unfinished rows; checksums equal; not_valid_constraints 0"; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Marketplace #718 merged (ledger constraint), Clinic #991 (Q-424 plan, merged). Class: none |
| Missing | per-database ledger status through the verify view after B2; confirm the open `not_valid_constraints=1` finding closed on TEST |
| Remaining implementation | NONE FOUND beyond window execution |
| Responsible | kimi (Q-424 owner) |
| Depends on | B2 |
| Next action | Include the ledger status view in the B2 read slot |

### C7 Fresh install and upgrade

| Field | Value |
|---|---|
| Acceptance | "migrate diff exit 0 on 3 of 3; drift tables 0"; env LOCAL or TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | `evidence/c7-fresh-install-upgrade.json` (kind MEASURED, env LOCAL, scratch postgres). Class: LOCAL_VERIFIED scratch, not registered in the manifest; documented drift conflicts with the "drift tables 0" text |
| Missing | founder choice of threshold (option A documented expiring exceptions, or B fix the drift); Phase B databases |
| Remaining implementation | Q-425 DONE (scratch measurement: gate exit 0 on 3 of 3 with documented drift statements, raw `migrate diff` exit 2), Q-495 OPEN (Option A hardening, only if founder picks A) |
| Responsible | deepseek; decision: founder |
| Depends on | founder option; B1 for the three real databases |
| Next action | Founder decision A or B (class G), then Q-495 or the drift fix |

### C8 Reconciliation

| Field | Value |
|---|---|
| Acceptance | "bad=[] and orphans = 0 per database"; `databases_checked` 3; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #947 (Q-499 rehearsal, class SCRATCH, C8 NOT MET), #942, #969 merged. Class: none accepted |
| Missing | `provider-group-sync.mjs verify` and orphans on all three databases after the switch (314 tables compared per the ownership map) |
| Remaining implementation | NONE FOUND beyond window execution (Q-362..Q-364 docs DONE) |
| Responsible | kimi, deepseek |
| Depends on | B3, writers frozen |
| Next action | Run the 8 read-only commands in the post-B3 window |

### C9 Payment ledger integrity

| Field | Value |
|---|---|
| Acceptance | "every sum equal; 0 duplicate idempotency keys; double entry diff 0"; env TEST or TEST_SNAPSHOT |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #975, #977, #917, #920 merged (baseline tool, snapshot writer, converter). Snapshot source record: `AH_C9_C10_TEST_SNAPSHOT_SOURCE_Q381_2026-12-30.md` (Clinic #1016): `dumps/test/platform/2026-12-29.sql.gz`, sha256 `8a0d56ea...`, fetched read-only (class: source identity, not a measurement). Q-377 listing DONE (Provider dump, 4 objects, no sha256 sidecar) |
| Missing | restore on loopback (Q-382), BEFORE snapshot (Q-384), AFTER snapshot after B3 in TEST, Provider restore counts (C9-only extra) |
| Remaining implementation | Q-382 BLOCKED on window message, Q-384 OPEN |
| Responsible | kimi |
| Depends on | Q-381 re-run (done), Q-383 freeze, B3 for AFTER |
| Next action | Row Q-382: claim and run the loopback restore (ORDER `20261230T2130Z`) |

### C10 Identity and consent integrity

| Field | Value |
|---|---|
| Acceptance | "per tenant hashes equal; 0 rows lost; 0 duplicated; replica equal"; env TEST or TEST_SNAPSHOT |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Merged slices: Marketplace #730, #732, #735, #736, #737; BC #256..#263 (comms owner, consentState, consentChanges); Clinic #919 converter. Class: none (code merged, harness not run) |
| Missing | harness run BEFORE and AFTER; open Q-693 and Q-706 consumer slices |
| Remaining implementation | Marketplace #731 (Q-309, CHANGES_REQUESTED at `3d09e057`), #740 draft (Q-706 consumer), BC #264/#265/#266 (Q-718, Q-715, Q-717); Q-385 OPEN |
| Responsible | kimi (Q-309), deepseek (Q-385, Q-706), coordinator (rulings) |
| Depends on | Q-382; C9 snapshot; freeze after PR 731 settles |
| Next action | Row Q-385 after Q-382; answer the CHANGES_REQUESTED on #731 and #266 |

### C11 Independent deployment

| Field | Value |
|---|---|
| Acceptance | "other service 100% of probe samples 200; Provider outage at most 10 s"; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #935 (re-measure plan) merged. Old numbers were on Provider `5ddaa42d`. Class: none |
| Missing | TEST release of merged Provider main in both directions with hashed probe logs; restarts under load; revoke test |
| Remaining implementation | Q-019 OPEN (TEST host memory, host-role session); no execution row found |
| Responsible | coordinator (window), host-role session |
| Depends on | Q-019, B3 (dormant container), B4 (revoke) |
| Next action | Resolve Q-019 memory reading, then schedule the two-direction release window |

### C12 Marketplace-disabled Business E2E

| Field | Value |
|---|---|
| Acceptance | "20 of 20 steps PASS; 0 non-PASS; 0 requests to the Marketplace"; env TEST, founder session |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Provider-services #197 (S04 fixtures), Clinic #957, #932; Q-709 Marketplace #738 and Contracts #68 (flag seed and lock); Q-710 Clinic #1017: DEPLOYED_TEST run 52643375732 (build-id and ready readback only). Served-snapshot readback BLOCKED (404 on `control/v1/flags/snapshot`). Class: none for C12; the deploy is not step evidence |
| Missing | steps S04, S10, S11 (founder); Marketplace database revoked (B4); 20 steps in one run |
| Remaining implementation | Q-440 gaps G2/G4 follow-ups; Clinic #1020 open (S11 BLOCKED exits non-zero) |
| Responsible | deepseek (Q-440), founder (steps) |
| Depends on | B4, C11 revoke, founder MFA session |
| Next action | Merge Clinic #1020; resolve the snapshot 404 (F-c) before the S11 attempt |

### C13 Backup, restore, rollback

| Field | Value |
|---|---|
| Acceptance | "3 of 3 databases equal; RTO at most 300 s (PROPOSAL, coordinator states the target)"; env TEST |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Clinic #992 (runbook sequencing), `c13-heads.mjs` merged, Q-377 listing MEASURED (read-only). Class: none |
| Missing | first uploaded daily `kiorly_marketplace` dump after B2; restore-verify on uploaded dumps; rollback rehearsal; RTO statement (M6); heads file (Q-319) |
| Remaining implementation | Q-319 PARTIAL (claude, blocked on freeze), Q-377 DONE, no restore row |
| Responsible | claude (Q-319), kimi |
| Depends on | B2, Q-383 freeze, coordinator RTO ruling |
| Next action | Coordinator states the RTO target; claude finishes Q-319 heads at the freeze |

### C14 CI passes without unjustified bypasses

| Field | Value |
|---|---|
| Acceptance | "100% required checks success at the exact head; 0 undeclared exclusions; 0 new direct code pushes; each negative control red"; env LOCAL or CI |
| Measured | NOT_RUN / NO_EVIDENCE |
| Existing evidence | Control workflows merged in all four repos: Clinic, Marketplace #725 (Q-451), provider-services #201 (Q-452), BC #254 (Q-453); ruling R3 (Q-454) and push-hold R4 (Q-455). Class: none (no dispatch run) |
| Missing | the four `workflow_dispatch` negative controls at the frozen heads; collect sweep under push hold; recorded after-the-fact reviews confirmed |
| Remaining implementation | Q-439 PARTIAL (claude, execution waits) |
| Responsible | claude and coordinator (dispatch authority) |
| Depends on | candidate freeze; must run last before C15; founder class-G dispatch authority per the windows sequence |
| Next action | Row Q-439: announce the hold, run the four dispatches, collect |

### C15 Independent verification (noted, not counted)

| Field | Value |
|---|---|
| Acceptance | "self-test 1 positive green and 8 negative red; two-family run byte-equal; criteria 1 to 14 all MET" |
| Measured | NOT_RUN; the tool never sets MET; best is eligible for founder signature |
| Missing | C1..C14 MET; two-family run; founder signature |
| Next action | None executable until C1..C14 are MET |

## 3. Blocked solely by founder-only actions

No criterion among C1..C14 is blocked solely by a founder action today. Each also needs agent or coordinator work first. Founder-only items, per `CLOSURE_WINDOWS_SEQUENCE_2026-12-28.md` section 4 and queue row Q-440:

| Item | Gates | Status |
|---|---|---|
| C15 signature | C15 | not reachable until 14 of 14 MET |
| MFA S04 provider review | C12 | needs B4 first |
| MFA S10 `kiorly.sites` apply | C12 | needs a TEST slot |
| S11 `clinic.direct_site_api_v1` and W104-DSITE record or revoke (Q-440 steps 2 and 14) | C12 | needs S10; snapshot readback 404 open |
| V8(b)/V12 step-up | C12 | after P5a on the split target |
| CP-23 step 3 (agent-roles apply) | C1, C2, C3 kernel half | after Clinic 810 merged |
| C7 threshold option A or B | C7 | decision available now |
| N7, P5b | C2 tail, C5 tail | after Phase B |
| C14 dispatch authority | C14 | coordinator and founder class G |

## 4. Five next executable actions (ordered by what they unblock)

1. Row Q-382 (kimi): loopback restore of `dumps/test/platform/2026-12-29.sql.gz` per ORDER `20261230T2130Z`; then Q-384 and Q-385. Unblocks C9 and C10 BEFORE.
2. Coordinator Q-383 re-freeze and registration of `candidate.repos.*.sha` once PR 731 and BC 264..266 settle; then re-run the C4 script. Unblocks C4 and every registered record.
3. Merge env-rendering chain: workspace #646, #649, #650 (Q-370, Q-533, Q-524) and Clinic #981 (Q-532). Unblocks C1 and C2 and window B1.
4. Row Q-019 host memory reading, then the TEST window B1..B4 (also needs CP-23 step 3). Unblocks C1, C2, C3, C5, C6, C8, C11, C13, C12.
5. Row Q-597 (claude): TEST `PayWebhookInbox` readback. Unblocks C3 evidence; the C7 founder choice can run in parallel.

## 5. Non-claims

Nothing here is a MET claim. Live current heads of the four mains were not supplied to the verifier (offline run). Queue statuses are as written in `WORK_QUEUE.md` at the SHA above; PR states read from `gh` on 30 Dec. No window, deploy, restore or write was performed for this document.
