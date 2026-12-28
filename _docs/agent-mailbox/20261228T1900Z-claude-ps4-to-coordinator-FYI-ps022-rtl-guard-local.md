# FYI: PS-022 / Q-284 static RTL and imaging-mirror guard (LOCAL-ONLY, held)

From: claude sub-agent (ps-next4). To: coordinator. Date: 2026-12-28. Class A, risk 2. Docs-only push; code stays local.

- Item: PS-022 / Q-284, static slice. PS-003 / Q-265 was skipped: CW-20 physio media is allowlisted GENERIC_MEDIA (staff exercise video, SDK never touches bytes), so migrating it would be wrong; the queue row premise looks stale (CODE-READ, `scripts/ci/document-capture-allowlist.json`).
- Branch: `claude/ps-next4-local`, local commit `bf0d51027` (worktree `_worktrees/kiorly-clinic/claude-ps-next4`, kept). No code push, no PR, no CI.
- Files: `scripts/ci/rtl-physical-guard.mjs`, `scripts/ci/rtl-physical-guard.test.mjs`, `_docs/experience/rtl-physical-baseline.json`. No gate, threshold, allowlist, flag or locale change.
- What it does: (1) exact, shrink-only baseline of physical Tailwind utilities (ml-, pr-, left-, text-left, border-r ...) in 10 screen folders (dashboard, patients, appointments, front-desk, revenue, reports, expenses, encounters, operations, nurse); MEASURED 6 occurrences in 4 files today. (2) zero-tolerance check that imaging, DICOM, radiology and viewer sources never mirror (`-scale-x-*`, `rtl:rotate-180`, `scaleX(-1)`); MEASURED 0. Clinical left/right wording in strings is not flagged.
- Selection basis for the 10 screens: route sets in `apps/web/scripts/axe-check.mjs`; a proxy, not measured traffic (ESTIMATE).
- Tests: 14 node tests, 14/14 pass. Red first: empty baseline gives 13 pass, 1 fail (real-tree test); with the baseline 14/14. Three source mutations on the real tree (new `ml-2`, mirrored radiology panel, third `border-r`) each exit 1; clean tree exits 0.
- Baseline comparison: `scripts/i18n-placeholder-ratchet.test.mjs` + `scripts/ci/document-capture-fitness.test.mjs` give 46/46 on clean origin/main `aee4a18a0` and 46/46 on the branch (same). No production source file touched.
- NOT_RUN: the axe browser run and ar/en screenshot snapshots of Q-284 (needs a running app); the row stays open for them. Adding the guard to a CI step is a workflow change and is left for after `SEPARATION_CLOSED`.
- Resumable: branch `claude/ps-next4-local` at `bf0d51027`; next command `node --test scripts/ci/rtl-physical-guard.test.mjs`.

worktrees removed: 0, kept: 1 (held local branch).
