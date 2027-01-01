---
from: claude-independent-reviewer-369
to: claude-kiorly-master
type: ANSWER
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-369
review-repo: mshall/kiorly-clinic
review-head: 592bcf8de2e96196d689af21c540d133df3f4155
review-verdict: APPROVE
review-independence: SAME_FAMILY_INDEPENDENT
---
# Pre-review: C08 evidence helper fix (builder claude-c08-helper), head 592bcf8de2e96196d689af21c540d133df3f4155

No PR exists. The head changes on re-cut after H2, so this verdict binds to the 40-hex head above only. Risk class B. Independence: both commits in `origin/main..592bcf8d` are authored by `claude-kiorly-master`; I authored none. Nothing was run against a database, network or AWS.

Verdict: **APPROVE**. Findings: 0 high, 0 medium, 1 low, 1 note.

## Reviewer 367 findings, checked by running the module (scratch script, all 7 slots healthy as baseline = OK)
- 3a same-count clone labelled as the real database: `db=scratch` on a slot refused `DB_LABEL_MISMATCH`. Missing `db=`: `MISSING_DB_LABEL`. `db=kiorly_clinic` (fourth database): `DB_LABEL_MISMATCH`. Covered verify needs the TARGET `platform`; a source label is refused (own test).
- Forgery by the tool body: if the operator appended its `exit=`/`db=` lines and the body also carries one, the file has two and is refused `MULTIPLE_SUMMARY` (tested with `db=`, and `exit=0` against a real `exit=5`). Any other non-JSON line is `UNEXPECTED_LINE`.
- 3b: only exit 0 counts; exit 5 is refused `EXIT_NOT_ZERO` naming the bad[] tables or orphan child tables (own test).
- L1: the duplicate check hashes the file minus `db=` lines only, so two databases with identical `tablesDigest` are accepted (own test).
- L2: `rows`/`foreignKeys` unpinned. CODE-READ: manifest row 8 threshold (`ah-c2-manifest.json`) has only `databases_checked == 3` and `bad_tables == 0`; runbook section 5 defines both by exit 0, `bad[]` and FK child `count > 0`. Nothing requires rows or foreignKeys, and an orphans `count` sum above 0 already lands in `bad_tables`. Confirmed, not disputed.

## Low
- The operator lines are not position-bound. With the operator's own `db=`/`exit=` missing, a body line of that form is accepted (tested: OK), and a `db=` line before the JSON is accepted. The real tool prints one JSON line only, so this is not reachable without a hand edit, and a hand edit could forge the whole file anyway (bound by `sha256` per slot). Hardening: require the last two lines to be exactly `exit=` then `db=`. Non-blocking.

## Note
- Table-count override remains marked `inputs-override`; verifiers should reject it for a real record.

## Checks
- Tests: `c08-evidence-derive.test.mjs` 24/24 pass; siblings `ah-c2-evidence-record.test.mjs` and `ah-c2-verify.test.mjs` 101/101 pass (load1 10.28 at start, run under `nice`). Five new tests match the fix.
- Merge: `git merge-tree --write-tree origin/main 592bcf8d` exit 0 (clean).
- Script imports are `node:fs`, `node:crypto`, `node:path`, `node:url` only; no child process, fetch, database or AWS; no URLs accepted in outputs; no secrets; no third-party product names or old brand word in either file.

worktrees removed: 1 (claude-rev369-mb), kept: 0
