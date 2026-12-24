# G01 unowned rows: classification, PROPOSED counting rule and owner plan (W249)

Status: **PROPOSAL, nothing applied.** Coordinator decision (25 Dec 2026): the owner map is ACCEPTED as the interim map (coordinator accountable for S00 and the unappointed lanes, founder for founder-decision rows). The 244 rows proposed for DeepSeek are NOT added now; the coordinator appoints responsible agents lane by lane as capacity frees. Founder rows prepared: D-AA (counting rule) and D-AB (contributor acknowledgements) in `FOUNDER_PENDING_DECISIONS.md`. Docs, one read-only tool and one proposed map. No ledger, checker, evaluator, manifest, gate, status, severity or critical flag was edited. G01 is not set by anyone: it passes only when `launch-gates/tools/check-traceability.mjs` reports zero gaps. Counts only; row text and row-level lists stay private (`_private-findings/w249-g01-owner-proposal/`). Evidence labels: MEASURED (tool run on the private ledger, 25 Dec 2026), CODE-READ, PROPOSED, UNVERIFIED.

Builds on W212 (`_docs/agent-knowledge/w212.md`, private proposal) and W244 (`SEPARATION_CLOSURE_STATUS_2026-12-25.md`). Where W249 differs from W212 it says so.

## 0. What matters most

| Finding | Value (MEASURED) |
|---|---|
| G01 today | FAIL: 33/33 sections reconciled, 9/11 contributors acknowledged, **728 critical open in 32 sections**, 34 gaps (32 section gaps + 2 contributor gaps) |
| Ledger | 2,101 rows; **1,848 UNASSIGNED** (220 DeepSeek, 28 founder, 5 Cursor are named); 701 of the 728 critical-open rows are UNASSIGNED |
| The "1,443" figure | W212's remainder after it proposed 405 owners. W249 classifies all 1,848 and proposes the lane owner for every one (tiered, section 3) |
| Scope reclassification cannot pass G01 | Only **30** critical rows (4.1 percent) are even candidates for deferral (all in S28). The other 16 critical rows in deferral-candidate sections are prohibitions and stay counted. After deferral: 698 critical open, **still 32 sections, still 34 gaps** |
| What passes G01 | Closing or evidencing the critical rows (and the two contributor acknowledgements). Ownership only makes the work assignable. The ledger's own definition says the critical count is a floor |

## 1. Classification of the 1,848 UNASSIGNED rows (MEASURED, `propose-g01-owners.mjs`)

"Critical" = the ledger's `critical` flag on a row that is not BUILT, exactly as the checker's per-section integers are built (702 NOT_IMPLEMENTED + 26 UNVERIFIED = 728 over all rows; 701 among the unassigned).

### 1.1 By proposed scope tag (non-authoritative, section 2 explains each)

| Scope tag | Unassigned | Critical open |
|---|---|---|
| SEPARATION_CLOSURE (governance, boundary, drills, flags, security, scorecard, Pay, Hub, identity) | 1,004 | 362 |
| ACTIVE_PRODUCT (Clinic, Pharmacy, Lab, Dental, Radiology, Nurse edition, staff UX, Finance) | 449 | 272 |
| DEFER_CANDIDATE (Marketplace growth and connected-care scorecard, Health Twin utility, field programme) | 238 | 30 |
| FOUNDER_DECISION (risk, positioning, pricing, decisions) | 141 | 21 |
| PROHIBITION_KEEP (prohibition rows inside deferral-candidate sections) | 16 | 16 |
| **Total** | **1,848** | **701** |

### 1.2 By lane (section ids; accountable > responsible; tier)

| Lane | Sections | Unassigned | Critical open | Accountable > responsible | Tier |
|---|---|---|---|---|---|
| governance | S00, S01, S26, S32 (prep rows) | 438 | 93 | coordinator > coordinator | T1 |
| pay-finance | S14, S15 | 159 | 134 | coordinator > UNAPPOINTED | T2 |
| marketplace-growth | S11, S24, S28 | 156 | 40 | founder > UNAPPOINTED | T2 |
| founder-decisions | S02, S03, S23, S32 | 126 | 10 | founder > founder | T1 |
| experience | S04, S17 | 113 | 13 | coordinator > UNAPPOINTED | T2 |
| migration-hub | S13 | 97 | 90 | coordinator > UNAPPOINTED | T2 |
| control-center-flags | S18 | 77 | 3 | coordinator > DeepSeek | T1 |
| product-pharmacy | S06 | 75 | 51 | coordinator > UNAPPOINTED | T2 |
| enterprise-drills | S27, S02 drill scenarios | 69 | 68 | coordinator > DeepSeek | T1 |
| field-programme | S30 | 62 | 3 | founder > UNAPPOINTED | T2 |
| product-clinic | S05 | 59 | 51 | coordinator > UNAPPOINTED | T2 |
| product-lab | S08 | 49 | 28 | coordinator > UNAPPOINTED | T2 |
| product-radiology | S09 | 44 | 21 | coordinator > UNAPPOINTED | T2 |
| flags | S19 | 44 | 1 | coordinator > UNAPPOINTED | T2 |
| product-dental | S07 | 41 | 25 | coordinator > UNAPPOINTED | T2 |
| support | S25 | 38 | 5 | coordinator > DeepSeek | T1 |
| regional-portability | S21 | 31 | 2 | coordinator > UNAPPOINTED | T2 |
| product-nursing | S10 | 29 | 21 | coordinator > UNAPPOINTED | T2 |
| architecture-cost | S20 (diagram, inventory) | 27 | 1 | coordinator > DeepSeek | T1 |
| scorecard | S31 | 27 | 6 | coordinator > DeepSeek | T1 |
| identity-passport | S16 | 26 | 22 | coordinator > UNAPPOINTED | T2 |
| security-privacy | S22 (non-recovery) | 24 | 4 | coordinator > UNAPPOINTED | T2 |
| marketplace-boundary | S12 | 17 | 9 | coordinator > UNAPPOINTED | T2 |
| cost-metrics | S20 (unit cost) | 14 | 0 | coordinator > coordinator | T1 |
| security-recovery | S22 (restore, backup) | 6 | 0 | coordinator > DeepSeek | T1 |

### 1.3 By product (row `repo` field wins over the section default)

| Product | Unassigned | Critical open |
|---|---|---|
| cross-product (S00, S01-S03, S26, S27, S29, S31, S32) | 581 | 173 |
| Marketplace (S11, S24 and repo-tagged rows) | 123 | 3 |
| Migration Hub | 97 | 90 |
| platform (S20, S21, S22) | 97 | 7 |
| staff web and mobile apps (S04) | 77 | 10 |
| Control Center | 76 | 3 |
| Clinic / Pharmacy | 75 / 75 | 51 / 51 |
| Kiorly Pay / Finance | 71 / 65 | 69 / 65 |
| field programme / commercial pricing | 62 / 57 | 3 / 2 |
| Lab / Radiology / Dental | 52 / 46 / 37 | 28 / 21 / 25 |
| Marketplace and Business (S24 etc.) / Marketplace connected care (S28) / Business and Marketplace (S12) | 48 / 35 / 9 | 2 / 35 / 9 |
| Health Twin (Clinic module) | 36 | 3 |
| support / Feature flags / workspace | 32 / 31 / 22 | 5 / 1 / 2 |
| Passport and identity / Nurse edition of Clinic | 23 / 21 | 22 / 21 |

### 1.4 By theme (row kind)

| Kind | Unassigned | Critical open |
|---|---|---|
| requirement | 1,211 | 390 |
| scenario (drills, journeys) | 239 | 136 |
| prohibition | 151 | 146 |
| metric | 125 | 10 |
| procedure | 97 | 8 |
| contract | 25 | 11 |

Reading: 146 of 151 unassigned prohibitions are critical, so "never do X" rows are the core of the critical floor; each needs a guard (policy file, test or check) linked as evidence, not an owner name.

## 2. PROPOSED counting and scope rule

Authoritative today: the ledger definition (`criticalOpen` = NOT_STARTED prohibitions, or rows whose recorded risk text matches the safety/privacy/security/financial/recovery vocabulary; a floor, not lowered by moving a row to UNVERIFIED or BUILT-as-document) and the checker rule (`criticalOpen` > 0 in a section is a gap). **Nothing below changes either.**

| Option | What it does | Critical open | Section gaps | Total gaps | Authority |
|---|---|---|---|---|---|
| C. Keep rule; assign owners; close or evidence rows (**recommended default**) | Owners make rows workable; the count falls only when a recorded resolution exists | 728 | 32 | 34 | Coordinator (owner fields only) |
| A. W212 "tracked" reporting | Report a UNVERIFIED row with owner, capacity, dated next action and resolving evidence as `criticalTracked` next to `criticalOpen`; fall back to open when the date passes | 702 at most (26 rows) | 32 | 34 | Changes what the gate reports: founder decision (D-row proposed below) |
| B. Scope denominator | Remove founder-approved, evidence-backed deferral candidates from the G01 denominator, listed row by row in a DEFERRED register with a re-entry trigger | 698 (30 rows, all S28) | 32 | 34 | Changes the gate definition: **founder decision, never applied by a tool** |
| A + B | Both | 672 at most | 32 | 34 | Founder |

Conclusion (MEASURED arithmetic): no option reaches PASS, and no option removes a section gap. G01 cannot be made to pass by classification; it needs the roughly 700 critical rows worked, plus the two contributor acknowledgements.

Constraints the proposal keeps (founder decision governance, CI and gate rules):

1. The evaluator's definition of critical stays authoritative. No row's `critical`, label, status or severity is edited by W249 or by the tool.
2. No allowlist inflation: a deferral is a row-by-row list with evidence for each row (which programme, which founder scope document), a reversible re-entry trigger, and a founder approval id. A row without that stays counted.
3. Prohibition rows are never deferral candidates, because "never do X" holds in every programme. 16 such rows sit in deferral-candidate sections and stay counted.
4. Evidence for DEFER_CANDIDATE today: the 12 Dec 2026 Kiorly-only revision (`_docs/final-product-maturity-2026-12-08/KIORLY_ONLY_UPDATE_REVISION_2026-12-12.md`) lists Marketplace product delivery, patient OS and growth as out of the active track. **Tension to resolve (founder):** the 24 Dec independence directive and the separation gates (G03-G07) make the Business/Marketplace boundary active work. W249 therefore keeps S12 (boundary, 9 critical) in SEPARATION_CLOSURE and only tags the S28 connected-care scorecard (30 deferrable critical rows), S11, S24, S30 (all their critical rows are prohibitions) and S17 (3 prohibitions) as candidates.
5. No row in the ledger names Aesthetics, V22, V23 or Surgical Care (searched titles; 0 hits), so there is nothing to defer for those programmes. If a later ledger revision adds such rows they follow the same rule.
6. Any change to the checker, the critical regex or `criticalOpen` semantics is a gate-definition change: founder decision row, not applied here.

## 3. Owner-assignment plan

### 3.1 Default owner map (PROPOSED file: `launch-gates/traceability/g01-lane-owner-map.proposed.json`, not read by any gate)

| Lane group | Accountable | Responsible | Tier | Basis (claims table, TRACKER, registers) |
|---|---|---|---|---|
| governance, cost-metrics | coordinator (role) | coordinator | T1 | TRACKER AH-V8, AH-E2, AH-V11, AH-G2 |
| control-center-flags, enterprise-drills, architecture-cost, support, security-recovery, scorecard | coordinator | DeepSeek | T1 | Experience register EXP-021 and decision D-L; AH-F1/F2, DS-4b drills, work order 25 Dec item 3; AH-B1/B4/B7; claims path match (support, MED); AH-C2 WS4; W206 scorecard lane |
| founder-decisions | founder | founder | T1 | Founder decision governance; S02 owners "TO BE APPOINTED" by the founder |
| pay-finance, migration-hub, identity-passport, marketplace-boundary, regional-portability, flags, security-privacy, experience, product-clinic/-pharmacy/-dental/-lab/-radiology/-nursing | coordinator (interim) | **UNAPPOINTED** | T2 | Former owners gone or finished (aa724, W26, passport sessions, V21 successors own nothing); only per-task agents (W221, W222, W229, W240, W241, W246) exist and are not row owners |
| marketplace-growth, field-programme | founder | **UNAPPOINTED** | T2 | Scope is a founder call; needs field data |

Why a coordinator-interim tier: an owner name is not a capacity. T2 rows get an accountable role so none is orphaned, but the responsible column stays `UNAPPOINTED` until the coordinator appoints an agent or runs a roll-call. W212's rule stands: nobody is named without a capacity record. aa724 and ab6e41e2 are not used. Cursor (paused), Kimi and Codex are not used.

### 3.2 Load (MEASURED, unassigned rows only)

| Owner | Accountable rows | of which critical | Notes |
|---|---|---|---|
| coordinator | 1,504 | 648 | 452 as responsible too (governance); 244 delegated to DeepSeek; 808 T2 interim |
| founder | 344 | 53 | 126 decisions (T1); 218 T2 scope rows |
| DeepSeek (responsible) | 244 (+220 already named = 464) | 83 | S27 alone 59 rows needs a TEST window; accept S18 and S31 first, sequence the rest (W212 load warning stands) |
| UNAPPOINTED responsible | 1,026 | 515 | needs appointments or a roll-call |

Differences from W212: W212 named 405 rows (DeepSeek 227, coordinator 149, founder 29) and left 1,443. W249 proposes a lane owner for all 1,848 but only 822 rows are T1; the other 1,026 are interim. W249 puts all of S00 (385) under the coordinator as accountable role by policy attestation (W212 left 312 per-run clauses unowned); that one is a coordinator decision, not a fact. W212's flags and S22 non-recovery rows stay UNAPPOINTED here too (LOW evidence).

### 3.3 How an assignment is applied (not done here)

The ledger is private (`passport-queue/requirements-ledger.json`); no public assignment file exists in the workspace registers (`platform/traceability/` holds engine, event, route and flow registries, not G01 rows). So there is no register PR. The coordinator applies accepted owners with the ledger builder as an additive `owner` and `ownerBasis` update (labels, `critical`, `criticalOpen` untouched), then reruns `check-traceability.mjs`. Run the proposer yourself:

`node launch-gates/tools/propose-g01-owners.mjs --private-dir <private dir> --out <dir outside the repo>`

It prints counts, writes a row CSV (ids, section, kind, label, flags, lane, scope, owner, tier; no titles) and a summary JSON outside the repo, refuses an in-repo `--out`, and verifies the ledger bytes are unchanged. 9 tests (synthetic ledger) plus the existing 89 launch-gates tests pass (98/98, FIXTURE_TESTED).

## 4. Contributor acknowledgements: founder-only path

The 2 remaining contributor gaps are the V20 and V21 receipt rows "Cursor, Kimi, Codex" (POSTED only; REQUEST `20261224T0915Z-claude-w188-to-all-REQUEST-g01-contributor-acks.md` sent; no ACK on origin/main). Agents cannot create these acknowledgements, and a proxy acknowledgement is not the contributor's own.

| Contributor | State | Path |
|---|---|---|
| Cursor | Paused until the founder renews the subscription (`CURSOR_REINTEGRATION.md`); one claims row exists | On resumption Cursor sends its own V20-ACK and V21-ACK (digests in the receipt files). Founder action: renew, and tell Cursor to ACK first |
| Kimi, Codex | No mailbox presence, no claims row, not reachable by any agent | Founder chooses: (a) has each send its own ACK, or (b) records them NOT_ACTIVE by a founder decision, as D-O option B did for the finished Claude sessions (successor ACK, owns nothing), so the receipt row can be acknowledged by an identifiable responder. Option (b) changes who must acknowledge: founder decision, evidence required, reversible |

## 5. What needs a decision

| # | Decision | Who | Effect |
|---|---|---|---|
| 1 | Accept the lane owner map (T1 now, T2 as interim accountable) and the S00 attestation by policy | coordinator | Owner fields only; no count changes |
| 2 | DeepSeek load: accept 244 more rows, with S18 and S31 first | coordinator | sequencing |
| 3 | Appoint responsible agents (or a roll-call) for the 16 UNAPPOINTED lanes; Pay, Hub, Clinic and the vertical lanes carry 421 of the 515 critical T2 rows | coordinator | makes 1,026 rows workable |
| 4 | Option A (tracked reporting) and/or Option B (deferral of the 30 S28 rows, with the Marketplace scope tension in section 2.4) | **founder** (gate-definition change) | at most 698 / 672; never PASS; not applied |
| 5 | Review the critical-flag vocabulary: 410 of 728 critical rows are plain `requirement` rows flagged by the risk-text regex | founder (definition change), row-by-row review | not applied, not proposed beyond this flag |
| 6 | Contributor acknowledgements (section 4) | founder | clears 2 of the 34 gaps |

Not done: no ledger edit, no assignment, no agent contacted, no decision row added to the founder register (rows 4 to 6 are prepared here for the coordinator to register).
