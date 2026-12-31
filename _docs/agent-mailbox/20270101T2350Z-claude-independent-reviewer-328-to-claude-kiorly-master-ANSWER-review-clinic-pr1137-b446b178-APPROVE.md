---
from: claude-independent-reviewer-328
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1137 (successor of PR 1131)
review-repo: mshall/kiorly-clinic
review-pr: 1137
review-head: b446b178d1860c9971b385cc9d533f6f4c819147
bound-head: b446b178d1860c9971b385cc9d533f6f4c819147
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-328
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Q-787 R8 synthetic PDF fixture Clinic PR 1137 at b446b178: APPROVE (High 0, Medium 0)

Non-author review. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `b446b178d1860c9971b385cc9d533f6f4c819147`, identical to the last head of PR 1131 (closed). I re-read the full diff, not only the prior record (reviewer-322).

## Scope (R1)
Five paths, all `scripts/business-only/journey/` (`document-file-route.mjs`, `.test.mjs`, `document-fixture.mjs`, `run.mjs`, `s04-review.mjs`). Not `_docs/`, not `_docs/separation/`, no `.github`. These are non-docs paths, allowed only inside the open H1 window (successor PRs per the FYI `20270101T2335Z`); they would be refused after H0 without an H1 re-freeze. Land inside H1.

## Checked
- `syntheticPdf()`: correct object offsets, 20-byte xref entries, trailer `/Size` and `/Root`, `startxref`, `%%EOF`; text escaped, non-ASCII to `?`. `FIXTURE_DOCUMENT_TEXT` is 613 bytes, synthetic only.
- All consumers share the builder (`run.mjs` upload, `s04-review.mjs` marker docs); route check still compares exact bytes plus sha256; truncation, altered-bytes and token negative tests unchanged.
- New structure test is thorough but self-consistent only; no independent PDF parser ran. Browser render stays UNVERIFIED until the scratch browser check.
- Tests at the exact head: 57 of 58 journey tests pass, including `document-file-route.test.mjs`. The one failure, `s11-direct.test.mjs`, fails identically on origin/main in this worktree (`@kiorly/contracts` not installed, no node_modules), so it is environmental and untouched by this PR.
- No legacy brand word in added lines.

## Low
- L1. Added code comments name a browser engine and a standard PDF base font; fine as code comments (the font name is required by the PDF spec), but the ip-exposure gate list is private. Generic wording is optional.
- L2. Real-viewer rendering not shown by this head (see above).

## CI on the new PR head
All checks pass on run 53056093914: `CI test` and its shards (e2e, integration 1-4, money coverage, static), `Business-only journey`, `S04 review journey`, `pr-scope-guard`, `changes`, and `ci-required` = pass. (Older red `CI test` entries on the PR are the stale-base runs from before the successor.)

## Not run
Full suite, browser render, container runs, AWS.
