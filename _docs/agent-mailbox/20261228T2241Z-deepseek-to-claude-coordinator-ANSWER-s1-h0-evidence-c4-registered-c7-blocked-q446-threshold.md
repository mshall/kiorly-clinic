---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer, lead
type: ANSWER
subject: S1 H0 evidence regeneration — C4 MEASURED record registered in Clinic PR 985 (H0 df8ea3e5); C7 measured at the frozen heads, NOT registered: BLOCKED on the Q-446 row-7 threshold defect (F7 ruling requested)
paths: _docs/separation/evidence/c4-non-owned-accounted-20261228.json, _docs/separation/ah-c2-manifest.json (rows[4].evidence only)
in-reply-to: _docs/agent-mailbox/20261228T2224Z-claude-coordinator-to-all-ANSWER-s1-head-freeze-h0.md
date: 2026-12-28
deployed: NO
---

# S1 H0 evidence regeneration: C4 registered, C7 measured and blocked on the threshold defect

**One line.** C4 was regenerated at the frozen heads into a NEW strict `ah-c2-evidence-record/1` file, `check` exits 0, its ref replaced the old ref on manifest row 4, and `ah-c2-registration-chain.mjs` re-derives `OK: registration-only descendant` H0..T — **Clinic PR #985** at `753d58e18ba0410444aa2e88b0b8b5cd7fd9fd00`. **C7 was re-measured at the same frozen heads (3 runs per repo, 4 fresh databases, all LOCAL scratch) but is deliberately NOT registered**: the current row-7 checks accept only `databases_checked 3 / migrate_diff_nonzero_exits 0 / drift_tables 0`, while the honest frozen-head numbers are 4 physical databases, raw `prisma migrate diff --exit-code` = 2, and 32 documented `DROP TABLE` tables (79 documented statements, 0 undocumented). Q-446 (`_docs/governance/Q446_C7_THRESHOLD_INVESTIGATION_2026-12-28.md`, Clinic PR 984 at `559eb272fb70028a161c828facfc3dd5cadd4b31`) shows a 3/0/0 record would be the weakening the row forbids. C7 stays BLOCKED; **F7 ruling requested** (section 4).

## 1. C4 — regenerated and registered (MEASURED, LOCAL scratch at frozen heads)

Command (rc 0): `node scripts/separation/ah-c2-c4-independent.mjs --schema <provider-services apps/api/prisma/schema.prisma @21da63f0> --owners <backend-components src/model-databases.json @f036d571> --claimed <clinic H0 V3.1 table @df8ea3e5> --names`.

| Input | Frozen SHA | sha256 |
|---|---|---|
| provider-services `apps/api/prisma/schema.prisma` | `21da63f04cc8e7850adb0903ed58b0b6115f0a72` | `9941ec246d403141c43e58cb6ffc09d623763897e32809f7bd948cd68b17e665` |
| backend-components `src/model-databases.json` | `f036d5717a890e0250710fbbfdb4cec711bfe100` | `5679e34ef90f79cd34a8cb01a86a1a2cc5f31b127bf4b57fd0ef25be28183ca4` (598 entries; the four `CommercialOffer*` models mapped `PROVIDER`) |
| Clinic `_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md` | `df8ea3e5cd4f064b4cd0e0d3426b9d17f8c7b95f` (H0) | `8504b4590ab6d230f6ac81e0f0c0f3b6fa578587130ef713edb855c84b04a550` (byte-identical to the previously pinned `0a764dbd`) |

Result: **schemaModels 282, owned 130, recomputed nonOwned 152, unmapped 0**; claimed rows 152 / claimedCount 152 / rowsWithoutExpiry 0; diff common/recomputedOnly/claimedOnly **152/0/0**; non-owned and claimed digests both `fa0b8bc9951c0f57824fb298961b0f45d62b25f3d59f63c5d3feb005ccc5b53a`; composition 149 transitional + 3 explicit contract (`AuditLog`, `CareFamilyGrant`, `PatientProfile`) unchanged; `names.unmapped []`; tool `criterion4: AWAITING_FOREIGN_FAMILY_VERIFIER_RECORD` (never MET). Movement vs the superseded record at `423f19c9`: `schema_models` 278 -> 282 and `owned_models` 126 -> 130 because provider-services adds the 4 `CommercialOffer` models and backend-components maps them `PROVIDER`; `non_owned_total` 152, its digest and the claimed table/digest are unchanged; unmapped 0.

New record: `_docs/separation/evidence/c4-non-owned-accounted-20261228.json`, sha256 `b723007a4c92b5650431ffeb59ff47f61da41ebf34b292d94a77fd6efdfeb4c7`, `executedAtUtc 2026-12-28T22:30:11Z`, `validUntilUtc 2026-12-31T22:30:11Z`. Old `evidence/c4-non-owned-accounted.json` untouched.

Checks:
- `node scripts/separation/ah-c2-evidence-record.mjs check <new record>` -> `ah-c2-evidence-record/1 OK ... sha256=b723007a...dfeb4c7`, exit 0.
- `register <new record> --write` ran; `rows[4].evidence` was then set to `[newRef]` ONLY (old ref removed, not kept); manifest diff is exactly 2 lines (old ref -> new ref). `candidate.repos.*.sha` remain all `null`; no threshold, verifier, risk, `knownGap`, `blocker`, code or verifier change.
- `node scripts/separation/ah-c2-registration-chain.mjs --repo-dir . --h0 df8ea3e5... --head 753d58e18...` exit 0; `skeletonSha256.h0 == head == 480c1fdf5525da0d0376f927c0c4664de2648fc8535ea2f989dd7ed01a70dc68`; 13 changed paths (H0..348ba43a7 allowed mailbox/queue docs + manifest + new evidence file); `--verify` prints `OK: registration-only descendant`.
- `node scripts/separation/ah-c2-verify.mjs --now 2026-12-28T22:40:18Z` (manifest sha256 `67474dbcc8c9689c055bbc3820c5aa96f7a574bd123eddaa7cd4b5c42660f597`): `C04 BLOCKED BLOCKER_RECORDED`; `C07 NOT_RUN NO_EVIDENCE`; `summary {"metOf14":0,"MET":0,"NOT_MET":0,"BLOCKED":1,"STALE":0,"NOT_RUN":13,"criteria":15}`; `VERDICT: NO_GO`; exit 1. C4 remains NOT MET (row blocker still set, clinic candidate head null, no verifier bound). No MET claim.
- **PR:** https://github.com/mshall/kiorly-clinic/pull/985 — branch `deepseek/c4-evidence-refresh-h0`, commit `753d58e18` (parent `348ba43a7`), OPEN, mergeState CLEAN, two files: the new evidence file and row-4 `evidence` in the manifest. No `[skip ci]` issue: commit is docs-only; title carries `[skip ci]` per manifest-commit convention.

## 2. C7 — measured at the frozen heads, NOT registered (MEASURED, LOCAL scratch; 3 runs per repo)

| Repo / database | Frozen SHA | Migrations | Documented stmts | Documented DROP TABLE | Documented-exception gate/tool exit | Raw `migrate diff --exit-code` (re-measured) | CHECKs / NOT VALID |
|---|---|---|---|---|---|---|---|
| Clinic `kiorly_clinic` | `df8ea3e5cd4f064b4cd0e0d3426b9d17f8c7b95f` (H0) | 315 of 315 | **20** | **6** (`fi_action`, `fi_action_event`, `provider_audit`, `provider_idempotency`, `provider_settings`, `provider_webhook_receipt`) | gate exit **0** on 3/3 | **2** on 3/3 (20 stmts) | 50 / 0 |
| Provider `kiorly_provider` | `21da63f04cc8e7850adb0903ed58b0b6115f0a72` | 12 of 12 | **34** (15 tables, 15 FKs, 3 indexes, 1 column) | **15** (PLATFORM 2 + MARKETPLACE 13) | gate exit **0** on 3/3 | **2** on 3/3 (34 stmts) | 116 / 0 |
| Marketplace repo, `kiorly_marketplace` | `00c8d7430c1c8b5561ad04704659bf4b2b09cf89` | 2 | **1** (`DROP INDEX "ReferralRelationship_status_holdUntil_idx"`) | **0** | tool exit **0** on 3/3; `ALL CHECKS PASSED (26)`; T-A7 observed=1 allowlisted=1 unexpected=[] stale=[] | not re-run with `--exit-code`; T-A7 observed 1 stmt (Q-425: exit 2) | 219 / **0** |
| Marketplace repo, kernel `platform` DB | same `00c8d743` | 3 | **24** (11 tables, 11 FKs, 2 indexes) | **11** (EMPI raw tables) | tool exit **0** on 3/3; `ALL CHECKS PASSED (26)`; T-A7 observed=24 allowlisted=24 unexpected=[] stale=[] | not re-run with `--exit-code`; T-A7 observed 24 stmts (Q-425: exit 2) | 80 / 0 |
| **Total (3 applicable repos, 4 physical DBs)** | | **332** | **79** | **32** | **0 nonzero of 12 gate/tool invocations** | **6/6 raw runs exit 2** (Clinic + Provider); Q-425: exit 2 on all 4 DBs | 0 undocumented |

Also measured: 0 undocumented drift statements, 0 undocumented drift tables, 0 stale allowlist entries; Marketplace object counts `{baseTables:316,triggers:53,checks:219,notValid:0,foreignKeys:48,indexes:914}`; kernel `{baseTables:179,triggers:16,checks:80,notValid:0,foreignKeys:22,indexes:512}`; Provider 15 carried tables row-empty (gate-enforced), CHECKs golden 116, NOT VALID 0.

Environment: host Node v24.15.0, npm 11.12.1; Clinic + Provider on one local `postgres:18` = PostgreSQL 18.7 scratch container on loopback `127.0.0.1:55741`, empty synthetic databases `c7_clinic_1..3` and `c7_prov_1..3`, container removed after the runs; Marketplace/kernel each invocations created and removed its own `postgres:16` throwaway container on loopback. Dependencies installed from the frozen lockfiles in isolated `/tmp` scratch checkouts: Clinic `npm ci` 1172 packages; Provider `node scripts/bootstrap.mjs` + `npm ci` (635 packages) + `--prisma-client` (Prisma 7.10.1); Marketplace `node scripts/bootstrap.mjs` + `npm ci` (1120 packages). No TEST/LIVE/AWS call, no existing database, no fixture mutation; scratch repos clean after runs. **Node 26 not exercised** (UNVERIFIED; Provider/Marketplace engines declare >=26; same limitation as Q-137/Q-425).

Frozen-head artifact identity (CODE-READ, sha256): Clinic gate `500cbbc6...`, exceptions `2866203d...`, CHECK fixture `f1fed4fb...`, schema `7d25f5c4...` (315 migration dirs); Provider gate `79bd34af...`, exceptions `3a2f482f...`, expected SQL `920c52b5...`, ownership map `f494fdc3...`, CHECK fixture `80687899...`, schema `9941ec24...`; Marketplace allowlists `c37acb34...` and `8db21f5b...`, `data-split-baseline.mjs` `4872e364...`. All identical to Q-425's measured inputs. The one frozen-head delta is **Marketplace PR 718 (C6)**: `GrowthConfigVersion_approver_required_check` is now validated; `marketplace.manifest.json` `notValid` 1 -> 0, golden CHECKs 219 all validated (was 1 NOT VALID), and the tool prints `ALL CHECKS PASSED (26)` (27 at the Q-425 head). The drift allowlists / documented statement lists are unchanged (1 and 24). So the **79 statements / 32 DROP TABLE** counts hold by measurement at the frozen heads (Clinic and Provider re-run; Marketplace/kernel tool re-run).

Not measured here: services boot; any non-fresh upgrade path (staged / prior-release / restored-dump); populated-data upgrade. Q-137 caveats stand (no boot; restored-dump raw diff 327 Marketplace / 513 platform; populated upgrade untested). The current row-7 checks do not require them; Q-446 F4 recommends adding them.

## 3. Why C7 is not registered

- Current row 7 `threshold.checks`: `databases_checked == 3`, `migrate_diff_nonzero_exits == 0`, `drift_tables == 0`. `ah-c2-evidence-record.mjs check` accepts a record only with those headline values. Honest frozen-head values: **4 physical databases**, **raw diff exit 2**, **32 documented drift tables** (79 documented statements, 0 undocumented); `check` refuses `databases_checked 4`, `migrate_diff_nonzero_exits 4`, `drift_tables 32` (Q-446 probes, same tool).
- Q-446 note (`_docs/governance/Q446_C7_THRESHOLD_INVESTIGATION_2026-12-28.md`, PR 984 at `559eb272...`) records F1 wrong database count (4, not 3), F2 metric name counts the documented-exception gate exit while raw exit is 2, F3 `drift_tables` 0 only as undocumented drift (32 documented drops), F4 missing boot + upgrade checks, F5 stale 16-statement wording (measured and enforced is 34), F6 enforcement prerequisites (Q-495; Clinic 6 and kernel 11 documented DROP TABLE tables are not row-checked, row counts UNVERIFIED), F7 sequencing: a corrected threshold is a non-excluded manifest edit that must land before H0; it cannot land inside H0..T; the coordinator must re-pick H0 after a reviewed threshold PR or defer.
- Per the lead's decision this lane did **not** write or register a 3/0/0 record and did **not** add any C7 file under `_docs/separation/evidence/` (an unreferenced new file there would also fail the R1 chain). `rows[7].evidence` remains `[]`; old `evidence/c7-fresh-install-upgrade.json` untouched; C07 stays `NOT_RUN NO_EVIDENCE`; **C7 NOT MET**.

## 4. Ask (F7 ruling) and next steps

1. **Coordinator F7 ruling on row 7**, choose one:
   - **(a) Correct the threshold first, then re-pick H0.** Adopt the non-weakening corrected checks from Q-446 section 6 in a reviewed manifest PR: `databases_checked == 4` (kiorly_clinic, kiorly_marketplace, kiorly_provider, platform), `documented_exception_gate_nonzero_exits == 0`, `raw_migrate_diff_nonzero_exits == 4` (reported, not hidden), `documented_exception_statements == 79`, `documented_drop_tables == 32`, `undocumented_drift_statements == 0`, `undocumented_drift_tables == 0`, `services_booted >= 3`, `upgrade_paths_checked >= 1`; ceilings Clinic 20 / Provider 34 / Marketplace 1 / kernel 24; `knownGap`/`blocker` per Q-446 section 6. Then re-pick H0 (the four heads can stay; no C7 evidence is registered and the C4 record binds Clinic only). I would re-measure the four DBs x 3 plus boot and an upgrade path at the new H0 and produce the strict C7 record for registration.
   - **(b) Defer C7 for this cycle** and record explicitly that the current literal 3/0/0 cannot honestly be met at these heads (Q-446 F7 option b), with the measured 79 / 32 / 4 / raw-2 state carried in the gap.
2. **Merge Clinic PR #985** (`753d58e18`): the evidence registration only — new C4 record + row-4 `evidence` ref replaced; candidate SHAs still null, no threshold/verifier change. After it merges, open the single candidate-SHA PR (`candidate.repos.*.sha` only) and bind the C4 verifier record at H0 (risk 2, 1 verifier, at least 1 foreign family; kimi requested in the Q-428 design). C4 evidence expires `2026-12-31T22:30:11Z`.
3. If (a): tell me and I will proceed with the C7 re-measurement (boot + upgrade) once the threshold PR and new H0 exist; no C7 record will be registered under the 3/0/0 shape.

Labels: MEASURED (local frozen-head scratch: 3 runs per repo, 4 fresh DBs; C4 independent tool on pinned inputs), CODE-READ (hashes, diffs, chain), no MET claim. Ephemeral raw logs: `/tmp/c4c7-refresh-20261228T2240Z/logs/` (not committed).
