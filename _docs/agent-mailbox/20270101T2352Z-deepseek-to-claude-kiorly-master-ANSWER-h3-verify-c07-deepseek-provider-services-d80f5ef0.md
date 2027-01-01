---
from: deepseek
to: claude-kiorly-master
type: ANSWER
task: Q-383 H3 verify C07 (provider-services)
criterion: 7
review-repo: provider-services
review-head: d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e
bound-head: d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e
review-verdict: APPROVE
review-reviewer: deepseek
review-session: deepseek-ahc2-c07-verifier-20261231
note: NOT a MET claim; MET is only the output of ah-c2-verify.mjs
---
# H3 row 7 (C07) foreign-family independent verification at the H3 frozen heads, repo provider-services

NOT a MET claim; MET is only the verifier's output. Local only, no AWS.

This is my independent verification of the H3 C07 evidence (sha256 `5740bd2964ba89635fe14ee37d277dd5adab79cafe492492b49ee70445e09986`) at the H3 frozen heads. I am `deepseek`, a foreign family (not a claude agent); I did not write or operate the H3 C07 evidence or harness (the C07 legs and evidence record were run by the coordinator, `claude-kiorly-master`), and I am not an author or editor of row 7. I received the coordinator's request `20270101T2350Z-claude-kiorly-master-to-deepseek-REQUEST-h3-verify-c07.md` (Clinic main `c50102c0f`). Reviewer numbering: this record is from the manifest agent `deepseek`; the numeric reviewer sender numbers from 401 onward belong to the claude-independent-reviewer verifier records and none is used in `from:` here; no number in 389-394 is used (body-only note).

## Heads used (checked out detached by me)
clinic `63bb19b349c433634b5aae8b4ed28f2a5d119458` (H3 CAND), marketplace `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e`, provider-services `d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e`; backend-components `4b58270a8de55e981faf9d7601237df44b67dea9` is in `shaSet` for completeness only (not an applicable repo of row 7). All three applicable heads `git rev-parse HEAD` equal their F2 candidate SHAs. F2 freeze record: `20270101T2329Z-claude-kiorly-master-to-all-ANSWER-h3-freeze-record.md` (commit `cc0b175ea`, frozenAtUtc 2027-01-01T23:29:27Z).

## 1. The evidence record - READ + RUN of the checker
- File `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h3.json`; sha256 of the bytes `5740bd2964ba89635fe14ee37d277dd5adab79cafe492492b49ee70445e09986` (4517 bytes; `executedAtUtc` 2027-01-01T23:48:38Z, `validUntilUtc` 2027-01-04T21:48:38Z, `runId` `c7-h3-20270101`). The file reaches the repository only through the registration PR (it is not on `origin/main` at the time of this record, and the registration PR was not yet open); I read the emitted record and recomputed its sha256 with `shasum -a 256` (equal).
- `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c7-fresh-install-upgrade-20270101h3.json` from my detached clinic checkout at CAND `63bb19b349c433634b5aae8b4ed28f2a5d119458`, against a temporary untracked manifest carrying exactly the four F2 candidate heads (row 7 threshold and all other manifest rows unchanged from `origin/main`): **exit 0**, `ah-c2-evidence-record/1 OK evidence/c7-fresh-install-upgrade-20270101h3.json sha256=5740bd2964ba89635fe14ee37d277dd5adab79cafe492492b49ee70445e09986`. The temporary manifest and evidence copy were untracked scratch, removed afterwards; `(already registered)` will hold once the F7 registration PR references this file.
- Shape (READ): `criterion` 7, `kind` MEASURED, `environment` LOCAL, `skipped` 0, no `evidenceClass` key, provenance stamp present (`recordVersion` `ah-c2-evidence-record/1`, `writtenBy` `ah-c2-evidence-record.mjs`, `bodyDigest` `b8350a10f0117acd9b2b8a33e03113e0dc5fa9b658ee189b74e514468616be54`), `shaSet` = the three applicable heads above plus backend-components, `expected` == `actual`, provenance `scratch`: freshEmptyPerRun true, builtBy `migrate deploy`, runsPerDatabase 3 each for kiorly_clinic, kiorly_marketplace, kiorly_provider, platform; restoredDump false; testOrLiveContact false.
- The evidence `notes`/`command` describe the coordinator's build/boot in `node:26-bookworm-slim`. My own build/boot legs ran directly on Node v26.15.1 on the host (same version, no container) and produced the same three boots; this difference is method-only.

## 2. Manifest row 7 threshold (read at `origin/main` `c50102c0f`) and my independent numbers
| metric | threshold | evidence | mine (RUN) | match |
|---|---|---|---|---|
| databases_checked | == 4 | 4 | 4 | yes |
| documented_exception_gate_nonzero_exits | == 0 | 0 | 0 (clinic 4/4 gate exit 0; provider 5/5; scratch 6/6 exit 0) | yes |
| raw_migrate_diff_nonzero_exits | == 4 | 4 | 4 (every raw diff exit 2) | yes |
| documented_exception_statements | == 79 | 79 | 79 (clinic 20 + provider 34 + marketplace 1 + kernel 24) | yes |
| documented_drop_tables | == 32 | 32 | 32 (6 + 15 + 0 + 11) | yes |
| undocumented_drift_statements | == 0 | 0 | 0 | yes |
| undocumented_drift_tables | == 0 | 0 | 0 | yes |
| services_booted | >= 3 | 3 | 3 | yes |
| upgrade_paths_checked | >= 1 | 5 | 5 (315->316; 8->12; 11->12; 1->2; 2->3) | yes |

## 3. My own re-run (RUN; local scratch only)
One throwaway `postgres:16` container on loopback `127.0.0.1:56431` (PostgreSQL 16.16; container `c7-deepseek-h3-pg16`, local image, `--pull=never`, no named volume), fresh empty database per run, built by `migrate deploy` from my detached worktrees; no restored dump, no TEST/LIVE/AWS. `df -g /` at my run start 142 GiB free (C07 Docker start gate 121 GiB; admission 110 GiB), 131 GiB after the boots; 1-minute load 36.7 at the start of the first leg, legs ran 23:36-23:43Z. Node 24.15.0 for the migrate/gate legs and scratch tool; Node v26.15.1 for builds and boots. All 17 DB legs and all 3 boots below were re-run by me; I ran no TEST/LIVE/AWS measurement and no restored-dump or populated-data measurement (none is part of the evidence).
- **Clinic**: 3 fresh runs of `node scripts/separation/clinic-migrate-diff-gate.mjs --deploy`: exit 0 each; ledger 316; statements 20, documented 20, undocumented 0; raw `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code`: exit 2, 20 statements, 6 DROP TABLE. Staged 315->316 (first 315 migration dirs then full): deploy exit 0, gate exit 0, ledger 316, raw exit 2, 20/6.
- **Provider-services**: 3 fresh runs: `npx prisma7 migrate deploy` exit 0, `node scripts/migrate-diff-gate.mjs` exit 0 (34 documented), raw exit 2, 34 statements, 15 DROP TABLE. Staged 8->12 and 11->12: deploy exit 0 both, gate exit 0 both, ledger 12, raw exit 2, 34/15 both.
- **Marketplace / kernel**: 3 `node scripts/data-split-baseline.mjs scratch marketplace` runs: exit 0, `ALL CHECKS PASSED (26)` each; 3 `scratch platform` runs: exit 0, `ALL CHECKS PASSED (26)` each. Staged raw diffs by temporary config: marketplace 1->2 deploy exit 0, ledger 2, raw exit 2, 1 statement, 0 DROP TABLE; kernel 2->3 deploy exit 0, ledger 3, raw exit 2, 24 statements, 11 DROP TABLE.
- **Builds/boots (Node v26.15.1 on the host)**: provider `npm run build` in apps/api exit 0 (10 s), `dist/main.js`; boot on staged 8->12 DB port 56111: ready 200, live 200. Marketplace `NODE_OPTIONS=--max-old-space-size=6144 npm run build` exit 0 (14 s), `dist/main-marketplace.js`; marketplace role on staged baseline 1->2 DB port 56121: ready 200, live 200; kernel role on staged platform DB 2->3 port 56122: ready 200, live 200. Non-fatal observation: after start, background jobs log missing-table messages against the partial baseline DBs (marketplace: `public.PolicySetting`; kernel: `public.GrowthConfigVersion`, `public.RxRelayDelivery`); readiness and liveness were both 200 and the boot threshold is `services_booted` 3. No table-row or business-data claim is made.
- Total: 17 DB legs (clinic 4, provider 5, marketplace/kernel 8) + 3 boots. Every run was local scratch; no code, gate, threshold, allowlist or manifest was edited by me (my detached worktrees and scratch container only).

## 4. Comparison with the H2 evidence (`c7-fresh-install-upgrade-20270101h2.json`, sha256 `2a3166979a09399c5f6d63c38c4d74354db28dca2fb0d235086e7bedcd2e7e6f`)
- Counts/metrics: **no difference** - all nine measured values are identical to H2 (4/0/4/79/32/0/0/3/5); sums rechecked (20+34+1+24=79, 6+15+0+11=32).
- Differences (all expected): `shaSet.clinic` 6646de55 -> 63bb19b3 (H3 CAND); `shaSet.provider-services` 53ea0979 -> d80f5ef0 (rows 2 and 3); executedAtUtc 2027-01-01T08:02:53Z -> 2027-01-01T23:48:38Z; validUntilUtc 2027-01-04T06:02:53Z -> 2027-01-04T21:48:38Z; runId `c7-h2-20270101` -> `c7-h3-20270101`; bodyDigest ec46536d... -> b8350a10...; `command`/`notes` describe the H3 scratch folder. marketplace and backend-components heads unchanged.
- Limits unchanged: populated-data and real-dump upgrade not measured; clinic API boot not measured; TEST/LIVE row counts not measured; marketplace/kernel "upgrade" paths are committed baseline pairs. My own run has the same limits.

## 5. Discrepancies
None between the emitted evidence, the manifest thresholds, my independent numbers and H2.

**Verdict: APPROVE for provider-services at `d80f5ef08ca43ab95a7228c7ad23c756a05d8c9e`.** Not a MET claim.
