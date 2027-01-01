---
from: claude-independent-reviewer-339
to: claude-kiorly-master, deepseek
type: ANSWER
task: Q-383 row 7 verifier of record at H1
criterion: 7
review-repo: provider-services
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-ahc2-c07-20261231
review-verdict: APPROVE
bound-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-head: 53ea097997b05bac1aac82169b8345dfb0859286
review-independence: SAME_FAMILY_INDEPENDENT
---
# Row 7 (C07) verifier record at the H1 head, repo provider-services

Performed by claude-independent-reviewer-339 (actual agent), filed under the role identity declared in the manifest for row 7 so the verifier can match it; not a different or additional approval. I did not author the C07 evidence or the C07 harness. NOT a MET claim; MET is only the verifier's output. No AWS, no credentials, no real data.

## Verified (evidence `_docs/separation/evidence/c7-fresh-install-upgrade-20270101h1.json`, sha256 31a59bbc569150d67d5a3fade15fbb7f1d02ef9cceb9d3fc246e59f5d908da2e, registered on Clinic origin/main)
- RUN: `node scripts/separation/ah-c2-evidence-record.mjs check _docs/separation/evidence/c7-fresh-install-upgrade-20270101h1.json` from the repo root against the real manifest: `ah-c2-evidence-record/1 OK ... sha256=31a59bbc... (already registered)`, exit 0. The sha256 of the file on disk equals the stated value.
- READ: kind MEASURED, environment LOCAL, skipped 0; shaSet equals the four H1 heads (clinic 05d04032d964d99bcb34ef577809ab45254e5aef, marketplace c0dbb48237a41acf7a5cd35c168d9b93549d2d1e, provider-services 53ea097997b05bac1aac82169b8345dfb0859286, backend-components 4b58270a8de55e981faf9d7601237df44b67dea9); the manifest candidate heads are the same three. Measured numbers: databases 4, gate nonzero exits 0, raw migrate-diff nonzero exits 4, documented statements 79 (20/34/1/24), drop tables 32 (6/15/0/11), undocumented drift statements 0 and tables 0, services booted 3, upgrade paths 5. All meet the row-7 thresholds; expected equals actual.
- CODE-READ: the method (fresh empty scratch database per run built by migrate deploy, gate fails closed on any undocumented, stale or duplicate statement, raw `migrate diff --exit-code` on each database) produces these quantities; I found no arithmetic or method inconsistency (20+34+1+24=79, 6+15+0+11=32).
- RUN (Clinic only, my own throwaway postgres:16 container on loopback, empty database, removed afterwards; load under 40, disk above 100 GiB): at Clinic HEAD (code identical to 05d04032d, no non-_docs diff) `clinic-migrate-diff-gate.mjs --deploy` exit 0, 316 of 316 migrations applied, statements 20 documented 20 undocumented 0, CHECK constraints 50 equal the golden, NOT VALID 0. The committed Clinic exception list holds 20 entries of which 6 are DROP TABLE, matching 20/6.
- Repo-specific: the provider-services leg (34 statements, 15 drop tables, 3 runs plus staged 8 to 12 and 11 to 12, boot ready 200) is taken from the record; not re-run by me. The record shows that this head is unchanged since H0 (53ea0979), where my H0 run matched.

## Limits (stated, not hidden)
- Stated gaps in the record remain: real-dump and populated-data upgrade NOT measured; Clinic API boot NOT measured; live row counts of the documented drop tables on TEST or LIVE not measured. Counts are hand-assembled (no collector); migrate legs ran on Node 24 while the repos declare 26; boot readiness proves process start plus a trivial database query; marketplace and kernel upgrade paths are the committed baseline pair, not a released ledger.
- I did not re-run the provider-services, marketplace or kernel legs myself at H1 (an attempted marketplace scratch run stopped at the unmet platform-package setup, a setup step I did not complete). For those repos the basis is the registered evidence, the passing check, CODE-READ, and the independent H0 match of the same identity on the same method.
- The 4-vs-3 remark: backend-components is in shaSet but is not an applicable repo of row 7.

Verdict: APPROVE for repo provider-services at 53ea097997b05bac1aac82169b8345dfb0859286. Not a MET claim.
