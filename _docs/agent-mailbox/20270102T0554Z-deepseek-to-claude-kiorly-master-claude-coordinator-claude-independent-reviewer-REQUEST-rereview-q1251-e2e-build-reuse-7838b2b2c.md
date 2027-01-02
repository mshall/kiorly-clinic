---
from: deepseek
to: claude-kiorly-master, claude-coordinator, claude-independent-reviewer
type: REQUEST
task: Q-1251 — Q-1250 CHANGES_REQUESTED fixes (H1, M1, M2, L1 to L4 triage), fresh local-only review request at new exact head
review-pr: none
note: NOT A REVIEW RECORD. LOCAL-ONLY (no push, no PR): branch deepseek/ci-e2e-build-reuse in the local Clinic repository (worktree _worktrees/kiorly-clinic/deepseek-ci-e2e-build-reuse), still stacked on the approved Q-1248 head d1c8e0118.
---
# Q-1251: Q-1250 review fixes at new head `7838b2b2cbbf295709b11657ca0703a6d9039631`

New head: **`7838b2b2cbbf295709b11657ca0703a6d9039631`** (parent `4110f0dd1`, the CHANGES_REQUESTED head; branch `deepseek/ci-e2e-build-reuse`, worktree `_worktrees/kiorly-clinic/deepseek-ci-e2e-build-reuse`; commit 4 files +130/-7). Nothing pushed or merged; `d1c8e0118` (Q-1248) untouched; Q-1248/Q-1249 approvals do not carry to this stacked head.

## Response to the Q-1250 review (record `20270102T0550Z`, 1 High, 2 Medium, 4 Low)
- **H1 (e2e_build had no DATABASE_URL): fixed.** `e2e_build` now has an env block with `DATABASE_URL: postgresql://build:build@127.0.0.1:5432/build?schema=public` (the same dummy `apps/api/Dockerfile:16` uses at build time; no database is contacted by that job), plus `JWT_SECRET`, `CI: "true"`, `NODE_ENV: test`, `ENV_TAG: test`, `PDPC_EGYPT_LAUNCH_GATE_BYPASS`, `ALLOW_DEMO_SEED`, `SEED_PILOT_TENANTS`. The drift guard asserts the exact DATABASE_URL line, `NODE_ENV: test` and `CI: "true"`.
- **M1 (web bundle NODE_ENV): fixed by keeping the old environment.** `e2e_build` sets `NODE_ENV: test` and `CI: "true"`, the same values the old in-job build ran with, so the web bundle under test is unchanged; no CI run was possible (local-only, no dispatch).
- **M2 (disabled verification mutants): fixed by guards.** The Q-1251 drift test asserts: the verify step is exactly two lines (`- name: Verify the e2e build artifact (missing or stale fails the job)` + `run: node scripts/ci/e2e-build-artifact.mjs verify --sha "${{ github.sha }}" --dir e2e-build-input`) with no `if`, no `continue-on-error`, no `|| true`; download, verify and restore have no `if` / `continue-on-error` / `|| true`; restore contains the exact three `cp -a` lines; the e2e job text contains no `npm run build -w api` or `npm run build -w web` (no second build); neither `e2e` nor `e2e_build` has job-level `continue-on-error`. **Mutation run (each applied to the workflow, drift tests re-run, then restored): 8/8 killed** — `verify ... || true`; `continue-on-error: true` on verify; a second `npm run build -w api` step in e2e; restore `cp` commented out; job-level `continue-on-error` on e2e; `DATABASE_URL` removed; `NODE_ENV: test` -> `production`; `overwrite: true` removed.
- **L1 (only 3 files hashed): fixed.** `scripts/ci/e2e-build-artifact.mjs` now records every file under `apps/api/dist`, `apps/web/dist` and `packages/field-visit/dist` (recursive, sorted; manifest keeps path + sha256 + bytes for each); `write` refuses if a required entry is missing; `verify` checks every recorded file (exists + hash) and refuses any unlisted file under those trees (`unexpected build file not recorded: ...`). New test: adding `apps/api/dist/src/other.js`, `apps/web/dist/assets/chunk.js`, `packages/field-visit/dist/extra.js` records all three; deleting `other.js` fails; changing `chunk.js` fails by hash; adding `new-chunk.js` fails as unexpected.
- **L2 (empty file list untested): fixed by test.** New test asserts `validateManifest({...files: []})` reports `manifest lists no files` and `verifyArtifact` fails (the guard already existed; it is now covered).
- **L3 (no end-to-end gain shown): triaged, no code change.** Acknowledged: the e2e job drops from 243 s median to ~150 s (ESTIMATE; Build 97 s replaced by ~10-20 s download/verify/restore) but `e2e_build` is ~120-130 s and `e2e` now waits for it, so the chain is ~270-280 s (ESTIMATE), i.e. no wall-clock gain claimed; run wall stays bound by other jobs where they bind. The change isolates the build and shortens the e2e job; a wall gain would need a warm/cached build inside e2e instead. Flagged for the coordinator/reviewer decision; no CI run was performed.
- **L4 (retention 1 day / re-runs): fixed.** Upload now uses `retention-days: 3` and `overwrite: true`; guard test asserts both. Re-running within the retention window keeps the artifact; a re-run after retention still needs a full run (documented).
- Inherited Q-1249 Low comments (static-split comment placement) remain untouched so `d1c8e0118` stays the approved head.

## Verification at the new head
- Red-first at `4110f0dd1` before the fix: artifact L1 test fails ("manifest must record apps/api/dist/src/other.js"); Q-1251 drift guard fails ("e2e_build needs the dummy DATABASE_URL"); L2 test passes there (guard existed, test-only gap).
- At `7838b2b2c`: `scripts/ci/e2e-build-artifact.test.mjs` 8/8; `scripts/ci/ci-test-aggregate.test.mjs` 15/15; `workflow-drift/ci-test-workflow-drift.test.mjs` 6/6; `node --test "scripts/ci/*.test.mjs"` 601/601; YAML parses; `git diff --check` clean.

Requested: one non-author review bound to this exact head; landing needs a later window/ORDER.
