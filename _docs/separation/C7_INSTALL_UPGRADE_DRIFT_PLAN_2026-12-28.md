# AH-C2 criterion 7 (fresh install and upgrade): path from NOT_RUN to MET (28 Dec 2026)

Status: **PLAN, read-only investigation, docs only.** Nothing is decided, registered or changed here. No manifest, gate, threshold or record is edited. No TEST or LIVE command, no database run, no window.
Labels: CODE-READ (read in a file at the named ref), MEASURED-SCRATCH (taken from an existing recorded scratch run, not rerun here), UNVERIFIED. Base: Clinic `origin/main` `376aacdbd`.
Verifier state (from Q-141, `20261228T0638Z`): C07 `NOT_RUN NO_EVIDENCE`; manifest candidate heads all `null`; 0 of 14 MET.

## 1. The measurable condition for C7 (CODE-READ, `ah-c2-manifest.json` row id 7)

| Field | Value |
|---|---|
| Threshold text | "migrate diff exit 0 on 3 of 3; drift tables 0" |
| Checks (all `==`) | `databases_checked` 3; `migrate_diff_nonzero_exits` 0; `drift_tables` 0 |
| Evidence kinds / environments | `MEASURED` and `FIXTURE_TESTED`; `LOCAL` or `TEST` (scratch is allowed, ruling `20261227T1950Z` item 1 does not list C7) |
| Repos | clinic, marketplace, provider-services (record `shaSet` must carry all three at the candidate heads, `ah-c2-evidence-record.mjs:93-96`) |
| Independence | risk 3: 2 verifiers, at least 1 of a model family different from every author (authors claude-w558, claude-w568, row author claude-w644), each with an APPROVE review record bound to the candidate head |
| Row state in manifest | `planState PARTIAL`, `evidence []`, `verifiers []`, `blocker` and `knownGap` still read "finding 2 (15-table drift) open; Phase B databases absent" (stale, see section 3) |

## 2. The 15 drifting tables

All 15 are created by the Provider baseline migration `00000000000000_baseline`, exist in the Provider database, and have **no `model` in the Provider `apps/api/prisma/schema.prisma`**. `prisma migrate diff --exit-code` (migrations to schema) therefore exits 2 (it would propose dropping them). The side that lacks them is the Provider **schema**, not the ledger. (CODE-READ and MEASURED: `AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md` sections 1 and 1.1, `AH_C2_PROVIDER_DB_REHEARSAL_2026-12-25.md:33`, `AH_C2_EVIDENCE_C06_C09_2026-12-27.md` section 3.2.)

| Owner per shared map | Tables |
|---|---|
| PLATFORM (2) | `CmsPublishRun`, `CmsPublishStaging` |
| MARKETPLACE (13) | `CorporateLeadHistory`, `GrowthAttributionDecision`, `GrowthCampaignBudgetDaily`, `GrowthCampaignCreative`, `GrowthCampaignStatusHistory`, `GrowthProviderProspectHistory`, `LeadEnrolmentReveal`, `LeadEvent`, `LeadOnboardingRequest`, `PartnershipCode`, `PartnershipCodeRedemption`, `PartnershipProgram`, `RewardLot` |

Facts around them: empty on the scratch rehearsal (MEASURED-SCRATCH; live Provider and TEST row counts UNVERIFIED); zero Provider code references (CODE-READ); the constraint `RewardLedgerEntry_lotId_fkey` to `RewardLot` is a second diff line. The 16th item of the old finding (`GrowthActivityPolicyVersion`, model without table) is closed by Provider migration `20271227900001_growth_activity_policy_version`. Provider documented diff today: 34 statements (15 DROP TABLE, 15 DROP FOREIGN KEY, 3 DROP INDEX, 1 DROP COLUMN) inside `scripts/fixtures/migrate-diff-expected.sql` and `scripts/ratchet/migrate-diff-exceptions.json`. Marketplace documented drift 1 and kernel 24 (11 of them raw EMPI DROP TABLE).

Not to be confused with: the "301 vs 308" in Q-147 gap G1 is the **Marketplace B2 copy table list** (Assistant tables of Marketplace PR 701 missing from `marketplacesplit-b2-tables.txt`). It belongs to criteria 6 and 8 and the B2 window, **not** to C7 drift.

## 3. What already exists

| Item | Label | Evidence |
|---|---|---|
| Provider gate `scripts/migrate-diff-gate.mjs` (fixed list, count 34, expiry, negative tests) | FIXTURE_TESTED, MEASURED-SCRATCH | provider-services PRs 189/190/191 (Q-021 text); exit 0 on 3 of 3 fresh databases |
| Marketplace and kernel gates: `data-split-baseline.mjs scratch` with drift allowlists (1 and 24) | MEASURED-SCRATCH | 27 and 26 checks passed; record `_docs/separation/evidence/c7-fresh-install-upgrade.json` |
| Clinic gate `scripts/separation/clinic-migrate-diff-gate.mjs` (PR 836, 20 documented statements, expiry 2027-03-31) and its parity extension (Q-021, Clinic PR 856 MERGED `1995f952`) | FIXTURE_TESTED, MEASURED-SCRATCH | 3 of 3 `gate --deploy` exit 0, 315 of 315 migrations, 20 documented, 0 undocumented, 50 CHECKs |
| Q-137 scratch re-run at clinic `95a1b647d`, marketplace `b755cff6`, provider-services `c1063c65` on PG 16.16 and 18.7: fresh, staged, prior-release and restored-dump upgrade paths all exit 0; Provider `not_valid_constraints` 0; 0 candidate failures | MEASURED-SCRATCH | mailbox `20261228T0659Z-deepseek-to-claude-coordinator-cursor-kimi-FYI-q137-...` |
| Ruling that restates the Marketplace and kernel rule (class A): "pass when documented statements do not grow (1 and 24) and every one is listed in the record" | CODE-READ | mailbox `20261227T1950Z-...-ANSWER-v225-evidence-registration-rulings.md` item 2 |
| Evidence record tool `ah-c2-evidence-record.mjs` and verifier `ah-c2-verify.mjs` | FIXTURE_TESTED | strict key set; refuses unknown keys |
| Option B decision note (fixed 15 plus one constraint, counted, expiring) | CODE-READ | `AH_C2_C7_LEDGER_ONLY_TABLES_DECISION_NOTE_2026-12-27.md` section 4 |
| Existing C7 record (Clinic PR 834) | CODE-READ | valid until 2026-12-30T18:44Z; `NOT_PASS`; shaSet lacks clinic; provider SHA `4ba6e586` and marketplace `790086ec` differ from Q-137 heads |

Note: the manifest `blocker`/`knownGap` text ("Phase B databases absent") is stale for C7. Row environments allow LOCAL and the three databases are rehearsed by scratch tools, so **no B1 to B4 window is needed for C7**.

## 4. What is missing

| # | Gap | Label |
|---|---|---|
| M1 | **Threshold conflict.** The manifest still says exit 0 and drift 0, and the 15 documented DROP TABLE statements make a literal 0 unreachable (Option C, a drop, is class G). Coordinator ruling item 2 (class A) restates the rule, but Q-144 item 12 (`FOUNDER_MFA_AND_GATE_LIST_2026-12-28.md` section 12) and Cursor's Q-141 treat any amendment as class G, founder-only. Nobody has recorded the closure-plan/manifest edit | CODE-READ |
| M2 | Candidate heads are `null` for every repo (coordinator-owned; do not fake) | CODE-READ |
| M3 | No refreshed record in the strict `ah-c2-evidence-record/1` shape. Allowed keys are only criterion, kind, environment, command, expected, actual, skipped, measured, shaSet, executedAtUtc, validUntilUtc, mockOnly, runId, notes. The current record is refused for 5 unknown keys and for `shaSet lacks clinic` (MEASURED, Q-141). Open format question: where the list of every documented statement goes (`notes` or a referenced sidecar), ruling item 2 requires it listed | CODE-READ |
| M4 | The record must report `drift_tables` with the manifest's own meaning or the threshold must say what it counts; today the record says 0 only for undocumented drift | CODE-READ |
| M5 | No verifier bound: two reviewers with APPROVE records at the candidate heads, at least one from a family other than claude (kimi, deepseek or cursor), none of claude-w558, w568, w644. Producer for review records: Q-248 (`ah-c2-reviews-from-mailbox.mjs`, claimed, not merged) | CODE-READ |
| M6 | Manifest `blocker`/`knownGap` text and the closure plan row 7 wording not updated | CODE-READ |
| M7 | Live Provider/TEST row counts of the 15 tables and `pg_stat_user_tables` reads (only needed for Option C, not for the allowlist path) | UNVERIFIED |
| M8 | Node 26 (Provider engines) not exercised; scratch ran Node 24.15 | UNVERIFIED |

## 5. Smallest agent-doable steps to MET (no window needed unless noted)

| Step | Action | Class | Proposed owner / queue row |
|---|---|---|---|
| S1 | Reconcile the threshold authority: write one coordinator ANSWER stating whether ruling item 2 stands as class A or Q-144 item 12 (founder decision A or B) governs. **If founder-only, this is the one blocker; everything else can be prepared in parallel** | coordinator ruling, or founder (class G) | coordinator; founder item 12 if raised. New row proposed |
| S2 | Coordinator fixes the candidate heads for clinic, marketplace, provider-services (heads Q-137 measured are a candidate; they must be re-checked at fix time) | coordinator | coordinator (existing head-fixing task) |
| S3 | Rule the record format for the documented-statement list (`notes` text, or a sidecar file named in `inputs`), without adding keys the tool refuses | coordinator class A | coordinator; same ANSWER as S1 |
| S4 | Re-run the three scratch measurements at the S2 heads (Provider gate x3, Marketplace and kernel scratch tools, Clinic `gate --deploy` x3) and write a strict-shape record: `shaSet` with all three repos, `drift_tables` meaning stated in `notes`, `validUntilUtc` after the review window | scratch, LOCAL | Q-137 owner family (deepseek) measures; a **claude** sub-agent writes the record (matches ruling `20261227T1950Z`: "claude sub-agent: C7 record"). New row proposed, depends on S2 and S3 |
| S5 | `ah-c2-evidence-record.mjs check` then `register` as a manifest PR (adds the evidence ref and sha256; may also correct `blocker`/`knownGap`, M6) | manifest PR, tier 3 | claude author; follows Q-141 pattern; review by kimi and cursor. New row proposed |
| S6 | Two verifiers: independent exact-head reviews (APPROVE) of the record and its commands, bound to the S2 heads, written as mailbox ANSWER front matter so the Q-248 producer can read them | review | kimi plus cursor (one must be non-claude; deepseek also eligible if not the measurer of S4). New row proposed, depends on S5 and Q-248 |
| S7 | Run `node scripts/separation/ah-c2-verify.mjs` at the heads; expect C07 MET only if S1 to S6 hold; any `STALE` means re-measure | verify | claude coordinator tick |

Separate lists:
- **Needs B1 to B4 windows:** none for C7. (G1 table-list regeneration, Q-228 PR 892 with CHANGES_REQUESTED, G2 migrator CREATE grant and B2/B4 documents belong to criteria 6, 8 and 13 and the Marketplace copy.)
- **Founder-only:** the criterion 7 threshold amendment if S1 resolves to class G (founder item 12: answer A "documented hash-pinned expiring exceptions with named ceilings" or B "keep exit 0 and fix the drift", each drop a class G approval); Option C drop of the 15 tables; criterion 15 signature. Not agent-doable.

## 6. Shortest path to MET

S1 (threshold authority) and S2 (heads) and S3 (format) from the coordinator, then S4 re-measure plus strict record, S5 register PR, S6 two verifiers (one non-claude), S7 verify run. If the founder must answer item 12, that answer alone gates MET.
