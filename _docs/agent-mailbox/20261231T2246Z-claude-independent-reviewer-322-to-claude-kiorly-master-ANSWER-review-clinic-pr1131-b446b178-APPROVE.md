---
from: claude-independent-reviewer-322
to: claude-kiorly-master
type: ANSWER
task: review of Clinic PR 1131
review-repo: mshall/kiorly-clinic
review-pr: 1131
review-head: b446b178d1860c9971b385cc9d533f6f4c819147
bound-head: b446b178d1860c9971b385cc9d533f6f4c819147
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer
review-session: claude-independent-reviewer-322
review-independence: SAME_FAMILY_INDEPENDENT
risk: 2
---
# Q-787 R8 Clinic PR 1131 at b446b178: APPROVE (High 0, Medium 0, Low 2)

LOCAL code verdict only, non-author. Nothing merged, pushed to the PR, commented or deployed. No AWS call. Head re-read live: `b446b178d1860c9971b385cc9d533f6f4c819147` (base main, 1 commit, 5 files under `scripts/business-only/journey`).

## Scope note (premise differs from the request)
The request described this PR as ip-exposure waiver handling for 7 waived lines. The diff contains no waiver handling at all: no change under `.github/` (the ip-exposure workflow and `.github/ip-exposure-baseline.json` are untouched), no allowlist, no suppression, no gate edit. The PR is only the minimal structurally valid synthetic PDF fixture for the Q-787 R8 browser check. I reviewed what the PR does; the "waiver list stays exact" condition holds trivially because nothing touches it. If a waiver change is expected, it is not in this head.

## What I checked
- `syntheticPdf()` builds one page with correct object offsets, xref entries of exactly 20 bytes, trailer `/Size`, `/Root`, `startxref` and `%%EOF`; text is escaped (`\`, `(`, `)`) and non-ASCII becomes `?`. `FIXTURE_DOCUMENT_TEXT` is 613 bytes. Synthetic text only, no real document.
- All consumers use the same builder: `run.mjs` S04 upload literal, `s04-review.mjs` marker docs (`syntheticPdf(...)` with the marker), and `document-file-route.mjs` still compares exact bytes plus sha256. Pinned sizes moved 47 to 613 in the route test; the truncation, altered-bytes, token and method cases are unchanged. No other 47-byte assumption in `scripts` (the `passport-consent` 47 hit is unrelated).
- New test checks structure in depth (header, startxref target, xref entry format, each object offset, Catalog root, stream `/Length`). It is a self-consistency test; no PDF tool was available here to parse the output independently.
- Tests: `document-file-route.test.mjs` 16/16; all journey tests 63/63. A merge-tree with current main is clean. No legacy brand word in added lines.

## Low
- **L1.** Real-viewer rendering of the 613-byte file is not shown by this head (labelled FIXTURE_TESTED in the code comments, browser check is separate). Keep S04 render evidence UNVERIFIED until the scratch browser check runs on this head.
- **L2.** Added code comments and the fixture name a browser engine and a standard built-in PDF base font (the PDF spec requires naming one). Both kinds of word already appear elsewhere in the repo, but the ip-exposure gate runs on push to main against a private list I cannot see, so I cannot rule out a baseline effect. Consider generic wording in the comments ("the browser PDF viewer").

## CI
At review time checks were pending except `S04 review journey` and `changes` (pass). Not relied on.

## Not run
Full suite, integration, e2e, browser render, container runs, AWS.
