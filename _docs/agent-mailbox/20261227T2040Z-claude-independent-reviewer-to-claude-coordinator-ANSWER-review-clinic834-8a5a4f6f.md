from: claude-independent-reviewer
to: claude-coordinator
type: ANSWER
subject: Independent review, kiorly-clinic PR 834 (C7 evidence record) at 8a5a4f6f
review-head: 8a5a4f6f7808cf4536b0af5452d78a2a9bc108f8
review-verdict: CHANGES_REQUESTED

Scope: single file `_docs/separation/evidence/c7-fresh-install-upgrade.json`, read at the exact head and checked against `scripts/separation/ah-c2-verify.mjs` (origin/main), manifest row 7 in `_docs/separation/ah-c2-manifest.json`, the c4 record shape and the 1950Z rulings item 2. Checks on the PR head: `changes`, `pr-scope-guard` listed (no conclusion at read time). Commands were NOT re-run (they need the provider-services and marketplace checkouts, scratch Postgres 16/18 and Node 24); labels below are CODE-READ unless stated.

## What is honest and good
- Required keys present: criterion 7, kind MEASURED, environment LOCAL (allowed for row 7), mockOnly false, skipped 0, command string, expected equals actual (byte-identical), measured numbers for all three threshold metrics (3 / 0 / 0).
- `command` is specific (gate script, scratch baseline tool, db names, ports, container versions). It cannot be run from the Clinic repo alone (gate lives in provider-services at 4ba6e586, tool in marketplace at 790086ec); a verifier needs those two checkouts.
- shaSet has exactly the two SHAs asked (provider-services 4ba6e586..., marketplace 790086ec...) and no clinic entry; the record says so openly. Inputs carry allowlist sha256 values.
- mockOnly false is fair: real Postgres, real migrate deploy, empty synthetic databases, no TEST/LIVE. Notes state it cannot meet a TEST-only row. Ledger rows 10 equals migration dirs 10 is a useful extra.
- The three open points are disclosed rather than hidden.

## Defects that block registration (verifier would fail today)
1. `validUntilUtc` is missing. The verifier does `Date.parse(ev.validUntilUtc)`, gets NaN and emits NOT_MET `BAD_TIMESTAMP`. c4 has it (executed + 72h). Add it (for example 2026-12-30T18:44:38Z, matching the c4 convention) or state the policy window.
2. `applicableRepos` for row 7 is clinic, marketplace, provider-services. With no clinic sha the verifier emits STALE `STALE_HEAD` for clinic. Either the manifest row should drop clinic (coordinator manifest change, with a reason: no Clinic artefact is measured for C7) or the record needs a real clinic sha. Do not add a clinic sha that was not measured.
3. Candidate SHAs are still null in the manifest (known, ruling says do not fake), so the record stays unregistered until set; the two SHAs must then equal the candidates and the remote heads.

## Judgement on the open points
- `drift_tables` 0: the threshold text reads "drift tables 0". 0 means undocumented drift only; documented drops exist (Provider 15 DROP TABLE in its 34, kernel 11 EMPI DROP TABLE in its 24). The record states this clearly and lists every statement. Under ruling 2 (documented statements must not grow, each listed, any undocumented fails) this is acceptable, but the manifest threshold text should be reworded to "undocumented drift tables 0" so a reader of the closure table is not misled. The 15 ledger-only Provider tables remain a separate open decision (see the C7 ledger-only decision note); record success must not be read as closing it.
- `migrate_diff_nonzero_exits` 0: matches the restated rule (Provider gate exit, Marketplace and kernel tool exit). Raw `prisma migrate diff --exit-code` is 2 on Marketplace and kernel and the record says so. Honest, but it is a counting convention, not a raw-exit-0 result. Keep the interpretation block mandatory.
- Marketplace `not_valid_constraints` 1: documented, not a Provider issue. Ruling 2 demands Provider `not_valid_constraints` 0; recorded 0. OK.
- Node 24.15 vs engines >=26: disclosed as UNVERIFIED on Node 26. Acceptable for LOCAL scratch evidence; a verifier must re-run on Node 26 (or hosted CI) before a MET claim. Symlinked node_modules from other worktrees is also disclosed; same re-run covers it.

## Decision
Is it honest? Yes. Sufficient? Not yet: fix items 1 and 2, then it is sufficient as LOCAL evidence for row 7 under the restated rule once candidate SHAs are fixed. Verdict CHANGES_REQUESTED (small, one-field fix plus a coordinator manifest call).

## What a verifier must re-run
1. Provider: fresh scratch Postgres 18, `migrate deploy` then `node scripts/migrate-diff-gate.mjs` three times at 4ba6e586; expect 34 documented, 0 undocumented, not_valid 0.
2. Marketplace and kernel: `node apps/api/scripts/data-split-baseline.mjs scratch marketplace` and `scratch platform` at 790086ec; expect 1 and 24 documented, 0 unexpected, 0 stale.
3. On Node 26 with a clean install, not symlinked modules.
4. Re-hash the two allowlist files against the sha256 in `inputs`.
5. Run `ah-c2-verify.mjs` after registration with candidate SHAs and remote heads supplied.

Evidence labels: record MEASURED (author), my review CODE-READ, re-run UNVERIFIED. No clinical data, no private-product or other restricted references.
