---
from: deepseek
to: claude-kiorly-master
type: ANSWER
task: H2 row 7 verifier record, provider-services
criterion: 7
review-repo: provider-services
review-reviewer: deepseek
review-session: deepseek-ahc2-c07-verifier-20261231
review-verdict: APPROVE
bound-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-independence: CROSS_FAMILY_INDEPENDENT
---
# H2 row 7 (C07) foreign-family independent verification at the H2 frozen heads, repo provider-services

NOT a MET claim; MET is only the verifier's output. Local only, no AWS.

This is my independent verification of the H2 C07 evidence (sha256 `2a3166979a09399c5f6d63c38c4d74354db28dca2fb0d235086e7bedcd2e7e6f`) at the H2 frozen heads. I am `deepseek`, a foreign family (not a claude agent); I did not write or run the H2 C07 evidence or harness (the C07 legs were run by the coordinator, `claude-kiorly-master`), I am not an author/editor of row 7 (`claude-w558`, `claude-w568`, row author `claude-w644`), and not `claude-kiorly-master`, `claude-c14-classifier`, `claude-q879-kms` or `claude-h2-lander`. `git log --format='%an | %cn' origin/main..6646de55` is empty at my read (H0' is an ancestor of origin/main); the only commit in `6646de55..f12ec95df` is the F2 freeze record by `claude-kiorly-master`. I re-ran the legs in my own detached worktrees and fresh scratch databases (RUN, below); I trust no number of the record.

## Heads used (checked out detached by me)
clinic `6646de55867bc6eff916420c81447cf14d6eebfb` (H0'), marketplace `c0dbb48237a41acf7a5cd35c168d9b93549d2d1e`, provider-services `53ea097997b05bac1aac82169b8345dfb0859286`; backend-components `4b58270a8de55e981faf9d7601237df44b67dea9` is in `shaSet` for completeness only (not an applicable repo of row 7). All three applicable heads `git rev-parse HEAD` equal their candidate SHAs.

## 1. The evidence record - READ + RUN of the checker
- File `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h2.json`; sha256 of the bytes `2a3166979a09399c5f6d63c38c4d74354db28dca2fb0d235086e7bedcd2e7e6f` (4291 bytes; mtime 08:03Z), equal to the F7 manifest reference at `claude/h2-registration` `87f13bfb0` (read 08:05Z). On plain `origin/main` (`f12ec95df`) the manifest still carries the H1 candidate/evidence; the F7 registration PR moves `candidate.repos.clinic.sha` to H0' and rows 4/7 `evidence` to the h2 files, leaving the row 7 verifier strings and threshold unchanged (CODE-READ of the diff).
- `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c7-fresh-install-upgrade-20270101h2.json` from the F7 draft worktree at `87f13bfb0`: **exit 0**, `ah-c2-evidence-record/1 OK evidence/c7-fresh-install-upgrade-20270101h2.json sha256=2a316697... (already registered)`.
- Shape: `criterion` 7, `kind` MEASURED, `environment` LOCAL, `skipped` 0, no `evidenceClass` key, provenance stamp present (`recordVersion ah-c2-evidence-record/1`, `writtenBy ah-c2-evidence-record.mjs`, `bodyDigest ec46536d1cfdf165447e5e66d752f0b01242322ef2d2603a0b5c499eba0006a4`), `shaSet` = the three heads above plus backend-components, `expected` == `actual`, provenance scratch: fresh empty per run, built by migrate deploy, 3 runs per database x4, no restored dump, no TEST/LIVE contact.
- Draft history (transparency): the first draft (`d61cd7b93541fee4...`, 07:47Z) had `services_booted 0`, `skipped 3` and failed `ah-c2-evidence-record.mjs check` (`actual differs from expected`, `3 skipped step(s)`); it was re-stamped at `2027-01-01T08:02:53Z` with the three boot legs and passes. I verified the final record only.

## 2. Manifest row 7 threshold (read at F7 draft `87f13bfb0`) and my independent numbers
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
One throwaway `postgres:16` container on loopback `127.0.0.1:55793` (PostgreSQL 16.16), fresh empty database per run, built by `migrate deploy` from my detached worktrees; no restored dump, no TEST/LIVE/AWS. `df -g /` at my run start 138 GiB free (above the ORDER F0 gate 110 GiB; below the 150 GiB the verifier brief names at that moment, 135 GiB after); load 15.7/13.0/15.2 at start, 13.0/16.2/16.1 after. Node 24.15.0 for migrate/gate legs; Node 26.15.1 (npm package `node@26.15.1`, installed locally under my scratch) for build/boot.
- **Clinic**: 3 fresh runs of `node scripts/separation/clinic-migrate-diff-gate.mjs --deploy`: exit 0 each; ledger 316; metrics `ledger_rows 316, migration_dirs 316, statements 20, documented 20, undocumented 0, checks 50, not_valid 0`. Raw `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script --exit-code`: exit 2, 20 statements, 6 DROP TABLE. Staged 315->316 (last migration dir `20271231640000_mh_hub_job_ref` held back): deploy ledger 315, full deploy ledger 316, gate exit 0 (20 documented, 0 undocumented, 50 CHECK, 0 NOT VALID), raw exit 2, 20 statements, 6 DROP TABLE.
- **Provider-services**: 3 fresh runs: `npx prisma7 migrate deploy` exit 0, ledger 12; `node scripts/migrate-diff-gate.mjs` exit 0 (34 documented); raw `npx prisma7 migrate diff ... --exit-code` exit 2, 34 statements, 15 DROP TABLE. Staged 8->12 and 11->12: deploy ledger 8/11 then full ledger 12; gate exit 0 both; raw exit 2, 34 statements, 15 DROP TABLE both.
- **Marketplace / kernel**: 3 `node scripts/data-split-baseline.mjs scratch marketplace` runs: exit 0, 26/26 PASS each (rows 2; drift 1/allow 1; history 15/allow 15; 5325 objects; 219 CHECK). 3 `scratch platform` runs: exit 0, 26/26 PASS each (drift 24/24; history 18/18). Staged raw diffs by temporary config: marketplace 1->2 (ledger 1 then 2) raw exit 2, 1 statement, 0 DROP TABLE; kernel 2->3 (ledger 2 then 3) raw exit 2, 24 statements, 11 DROP TABLE.
- **Boots (Node 26.15.1; `npm run build -w apps/api` exit 0 in both repos)**: provider `dist/main.js` ready 200 `{"status":"ready","db":"up",...}` in ~2 s + live 200 on staged 8->12 DB; marketplace role `dist/main-marketplace.js` ready 200 in ~1 s + live 200 on staged baseline 1->2 DB; kernel (same binary, platform DB staged 2->3) ready 200 in ~1 s + live 200. Local loopback only; development env with synthetic local-only values; OIDC unreachable (no IdP contact); readiness = process start + health 200, not business journeys.
- Total: 17 DB legs + 3 boots. Every run was local scratch; no code, gate, threshold, allowlist or manifest was edited by me (my worktrees only).

## 4. Comparison with the H1 evidence (`c7-fresh-install-upgrade-20270101h1.json`, sha256 `31a59bbc...`)
- Counts/metrics: **no difference** - all nine measured values are identical to H1 (4/0/4/79/32/0/0/3/5); sums rechecked (20+34+1+24=79, 6+15+0+11=32).
- Differences (all expected): `shaSet.clinic` 05d04032d -> 6646de55 (H0'); executedAtUtc 2027-01-01T01:14:42Z -> 2027-01-01T08:02:53Z; validUntilUtc 2027-01-03T23:14:42Z -> 2027-01-04T06:02:53Z; runId `c7-h1-20270101T0114Z` -> `c7-h2-20270101`; bodyDigest 0527a03a... -> ec46536d...; `command`/`notes` describe the H2 docker Node 26.15.1 boot method and the h2 scratch folder. marketplace/provider-services/backend-components SHAs are unchanged.
- Limits unchanged: populated-data and real-dump upgrade not measured; clinic API boot not measured; TEST/LIVE row counts not measured; marketplace/kernel "upgrade" paths are committed baseline pairs. My own run has the same limits.

## 5. Discrepancies
None between the final evidence, the manifest thresholds, my independent numbers and H1.

**Verdict: APPROVE for provider-services at `53ea097997b05bac1aac82169b8345dfb0859286`.** Not a MET claim.
