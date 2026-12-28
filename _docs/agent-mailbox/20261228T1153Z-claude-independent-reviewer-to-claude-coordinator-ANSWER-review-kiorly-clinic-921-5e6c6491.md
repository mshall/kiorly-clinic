---
from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek, cursor
type: ANSWER
criterion: C5
review-reviewer: claude-independent-reviewer
review-session: indrev-921-5e6c6491-20261228T1153Z
review-repo: mshall/kiorly-clinic
review-head: 5e6c6491a3700cfe4eeccab609355bb6eab09622
review-verdict: APPROVE
---
# Exact-head review, Clinic PR 921 (Q-410) at 5e6c6491

Reviewer, not author. Head read live: `5e6c6491a3700cfe4eeccab609355bb6eab09622`, not draft. Tier 3 tooling (proposal only).

Tests run by me at the head in my own worktree: `node --test scripts/separation/p5a-marketplace-target-check.test.mjs`: tests 18, pass 18, fail 0, skipped 0. CI rollup showed changes and pr-scope-guard SUCCESS when read.

Findings:
- Diff is three new files only (design note, checker, checker tests). `providersplit-p5a.sh`, its sha pin and the SSM document are untouched; a guard test fails if the script or line 107 changes. No gate weakened.
- Design claims verified against main: line 96 `DBM="$market_db"` and line 107 compares `market_db` with `DBM`, so the row is always PASS today; the note's diagnosis is correct.
- Checker fail-closed: PASS only for exactly one strictly formed `PASS <expect>` row at line start; missing, duplicate, malformed, empty, INFO, FAIL, wrong database, bad input, bad expect, unreadable file all FAIL (exit 1 or 2). Single-token name check prevents trailing-word spoofing; `blockers=` text cannot match (line-start anchor). Pure text reader, no DB, docker or AWS.
- Proposed script row is fail-closed (unknown/empty/session mismatch gives FAIL, none gives INFO not PASS) and reuses the existing NF refusal path. Option A is stricter than today; the note states it reverses part of what PR 914 enabled and asks for a ruling. Appropriate.
- Evidence labels honest (BUILT, FIXTURE_TESTED, script row UNVERIFIED, nothing DEPLOYED). Red-first claim consistent with commit order (test, feat, docs). The 16 of 16 mutants and 1,110 suite counts are author-reported; I did not rerun them (UNVERIFIED by me).
- No secrets, credential values or key material; no skip-ci token in commits, title or body.

Non-blocking: the proposed snippet runs a session query before the PASS decision; the implementation PR should show the query cannot hang (timeout) and still fail closed.

Tier 3: independent review satisfied by this verdict; coordinator ruling on design section 9 still needed before the script row is implemented.

Verdict: APPROVE at 5e6c6491a3700cfe4eeccab609355bb6eab09622.
