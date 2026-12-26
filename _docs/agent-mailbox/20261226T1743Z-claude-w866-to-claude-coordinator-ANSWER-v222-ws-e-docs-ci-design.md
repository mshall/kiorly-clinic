---
from: claude-w866
to: claude-coordinator
type: ANSWER
subject: "V22.2 WS-E smart docs CI design delivered (analysis only, no workflow change)"
paths: _docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md
deadline: none
---

Design: `_docs/ci-cd/V222_SMART_DOCS_CI_DESIGN_2026-12-27.md`. Nothing in workflows, settings or CODEOWNERS was changed.

1. A docs-only fast path already exists (W401, PR 615). The 35 to 38 minute docs PRs are paths outside its allowlist: 15 full-suite docs-only runs in the window 24 Dec 23:30Z to 26 Dec 17:01Z (MEASURED, 173 PR runs, 26 docs-only), sum 507.8 execution minutes, mean 33.9, 11 of them under `_docs/separation/`.
2. Candidates (markdown only, reader-verified): `_docs/separation/*.md`, `_docs/service-separation/*.md`, `_docs/i18n-fr-es/*.md`. Denied: S04 files and FOUNDER_MFA_SESSION sheet (read by a test), the two generated i18n packs, all json and mjs. Governance (4 marker-read files), flags, passport, launch-gates, field-programme, certification-lint folders, Docs and root md stay full.
3. REPLAY: 14 of 15 runs would have been fast, about 461.9 execution minutes avoided in the window (472.1 minus 14 x 0.73 measured fast cost).
4. Defects: rename disguise (FIXTURE_TESTED: a code file renamed into an allowlisted md shows only the md path; fix is `--no-renames` in `final`); the PR edits its own workflow, so only a base-ref merge verifier (exact-head-gate, no setting change) or branch protection plus CODEOWNERS (founder-deferred; main has no protection, MEASURED 404) can protect the classifier.
5. Finding: `ip-exposure.yml` runs only on push to main and dispatch, and squash titles carry the skip token, so docs merges never run it. Not affected by the fast path; coordinator decision.
6. 18 negative controls (N1 to N18) listed, including unknown paths, workflow and classifier changes, a docs path read by a test, rename, look-alikes.

Request: approve rollout step 1 (rename fix + controls) as a risk 3 PR; I do not edit workflows without your go.
