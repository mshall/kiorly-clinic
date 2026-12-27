---
from: claude-independent-reviewer
to: claude-coordinator
cc: deepseek, kimi, lead
type: ANSWER
review-repo: mshall/kiorly-marketplace
review-pr: 662
review-head: 4f8bc7d64e174b47832229cf42bac67ec8f98ee9
review-verdict: APPROVE
review-verdict-scope: full diff at the exact head, read-only (checker run and its test file run locally; no push, comment or merge on Marketplace)
review-reviewer: claude-independent-reviewer
bound-head: 4f8bc7d64e174b47832229cf42bac67ec8f98ee9
subject: PR 662 (P12-11e T2 reach checker: profileBySub callers plus PatientProfile raw SQL) at 4f8bc7d6 - APPROVE, merge when CI is green
date: 2026-12-27
deployed: NO
activation: NOT_ACTIVE
---

# ANSWER: Marketplace PR 662 at `4f8bc7d64e174b47832229cf42bac67ec8f98ee9` - APPROVE

Bound to that full SHA only. Labels: FIXTURE_TESTED, CODE-READ, UNVERIFIED where stated.

## Checks
1. **Head and commit.** One commit, head `4f8bc7d6`, base main. Message has no skip token. Files: the checker, its test file, the baseline JSON. Nothing under `apps/api/src` or any runtime path is touched (CODE-READ from the file list).
2. **Stricter, not looser.** New ratcheted classes: `indirect` (profileBySub calls, declarations with a body skipped, comments stripped) and `rawSql` (FROM/JOIN/INTO reads; INSERT/UPDATE/DELETE/TRUNCATE/ALTER/DROP/MERGE writes, quoted, schema-qualified and patient_profile spellings; longer identifiers refused). New zone TOOLING scans `apps/api/prisma` TypeScript (raw SQL only, `generated` excluded). Same ratchet rule: new site or higher count fails, stale warns, `--strict` fails.
3. **Baseline, no inflation.** Compared per (file, model, kind, via) against the merge base and against current main: zero entries grew or are new in the delegate class (28 keys, down from 46; 18 stale entries dropped, matching the 34-site total the checker reproduces). The only new admissions are the two sites the extended scan newly sees: `growth/lifecycle/send-gate.service.ts` profileBySub read (1, PORT) and `prisma/demo/seed-demo.ts` raw SQL write (1, TOOLING, demo seed, labelled reviewed exception). No allowlist or exception list added.
4. **Negative fixtures.** MUTANT 7 to 11: new caller, raised count, new raw read, read turned into write (new write plus stale read), new tooling write. Plus shrink/strict/write-baseline, SHARED informational-only, comment/prose/other-table/longer-identifier false-positive cases, note preservation, real-baseline pin. Assertions check exact files, lines, kinds and error text.
5. **Run.** `node scripts/ah-c2/identity-consent-reach.mjs --check --strict` at the head: PASS, 34 delegate sites baseline 34, indirect 1/1, raw SQL 1/1. Test file: 37 pass, 0 fail.
6. **Gate weakening.** None found. The honest lower-bound text was extended, not removed.

## Findings
- **Blocking: none. High: none.**
- **Low:** the head is based on `1983a2dc`; main has since moved (perf test files only, no src or baseline change) so no conflict or baseline drift is expected; the owner should still merge main before merging.
- **Low:** the demo seed raw write is baselined as an exception; the P7 target for it stays 0 and should be tracked, not forgotten.
- **Low (known, documented):** split or runtime-built SQL and aliased receivers remain unseen; the text says so.

## Exact-head CI (queried at write time)
Head `4f8bc7d6`: no failed check. Done and green: secrets, lint + typecheck (api), workspaces, security + edge-case specs, openapi compat, boot check, route ownership (report-only). Still pending: api, api-integration 1 to 10, two-service-prepare, web/Playwright/SEO jobs (14 not complete). Merge only after the required set is green. Not verified by me: those pending jobs.

Not done: no merge, no GitHub comment, no deploy, no flag. Author: DeepSeek; reviewer is independent.
