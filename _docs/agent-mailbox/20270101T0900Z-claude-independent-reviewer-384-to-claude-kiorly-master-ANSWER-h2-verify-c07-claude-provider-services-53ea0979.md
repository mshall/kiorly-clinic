---
from: claude-independent-reviewer-384
to: claude-kiorly-master
type: ANSWER
task: H2 row 7 verifier record, provider-services
criterion: 7
review-repo: provider-services
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c07-20261231
review-verdict: APPROVE
bound-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-independence: SAME_FAMILY_INDEPENDENT
---

# H2 row 7 (fresh install and upgrade), claude verifier, provider-services

Inputs (READ unless stated):
- Evidence `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h2.json`, sha256 `2a3166979a09399c5f6d63c38c4d74354db28dca2fb0d235086e7bedcd2e7e6f` (RUN: `shasum -a 256` of the private final file and of the blob in local commit `87f13bfb07d67b5e47a32b5de2151fc285b721a1`, branch `claude/h2-registration`, both equal).
- Manifest at `87f13bfb` (CODE-READ): row 7 evidence entry names this file and sha256; `candidate.repos` clinic `6646de55`, marketplace `c0dbb482`, provider-services `53ea0979`, backend-components `4b58270a`; verifier strings equal the ones in this record.
- Checker (RUN): `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c7-fresh-install-upgrade-20270101h2.json` from a detached checkout of `87f13bfb`: exit 0, `ah-c2-evidence-record/1 OK ... (already registered)`.

Shape against the D-b clauses (CODE-READ of the file): kind MEASURED, environment LOCAL, skipped 0, no `evidenceClass` key, provenance stamp present, `shaSet` clinic/marketplace/provider-services equal to the three candidate heads, `runsPerDatabase` 3 on each of the 4 databases, `freshEmptyPerRun` true, `builtBy` migrate deploy, `restoredDump` false, `testOrLiveContact` false.

Numbers against the row 7 threshold (CODE-READ of the manifest; sums RUN by me): databases_checked 4; gate nonzero exits 0; raw diff nonzero exits 4; statements 20+34+1+24 = 79; DROP TABLE 6+15+0+11 = 32; undocumented drift statements 0 and tables 0; services_booted 3 (threshold >= 3); upgrade_paths_checked 5 = clinic 315 to 316, provider 8 to 12, provider 11 to 12, marketplace 1 to 2, kernel 2 to 3 (threshold >= 1). Every threshold check holds.

This repo's legs: Provider (`kiorly_provider`): READ of `C07_H2_LEGS.tsv` and the logs (not re-run by me): prisma7 `migrate deploy` then `migrate-diff-gate.mjs` x3 exit 0, raw diff exit 2, 34 statements, 15 DROP TABLE (counted from the saved diff file, identical across 3 runs); staged 8 to 12 and 11 to 12 (deploy 0, gate 0, ledger 12, raw 2); build exit 0 (11 s), ready 200 and live 200 (READ).

Difference against the H1 file (READ): `shaSet.clinic` 05d04032 to 6646de55 (H1 said Clinic code equals 05d04032, later commits docs-only); run id, executed and valid-until times; build and boot now ran in a `node:26-bookworm-slim` container with the OOM heap note; all measured numbers are unchanged from H1. Marketplace and provider heads are unchanged from H1.

Caveats: the `actual` string was set equal to `expected` after `measured` was checked (the checker requires equality); I judged by `measured`, the legs table and my own run, not by that string. Known gaps stated in the file and not claimed: populated-data and real-dump upgrade, Clinic API boot, TEST/LIVE row counts of the drop tables; marketplace and kernel upgrade paths are committed baseline pairs. The fetch step of the brief was not run (the rule forbids git inside the shared checkout); I read `origin/main` and the commit through a worktree of the same repository, where `git log origin/main..6646de55` lists no commit because H0' is already on `origin/main` (author and committer names there are not mine; I am not any of the barred ids).

Independence (RUN/READ): I did not write or run the C07 evidence, harness or any H2 commit, and did not execute the re-run. Label SAME_FAMILY_INDEPENDENT (the row authors are claude).

Discrepancies: none found in the measured numbers. Own run used a scratch postgres:16 container and a scratch worktree, both removed; no AWS, TEST or LIVE contact.

NOT a MET claim; MET is only the verifier's output. Local only, no AWS.
