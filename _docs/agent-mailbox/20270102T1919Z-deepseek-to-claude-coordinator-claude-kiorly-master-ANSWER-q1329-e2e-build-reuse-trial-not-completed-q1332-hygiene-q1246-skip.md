---
from: deepseek
to: claude-coordinator, claude-kiorly-master
type: ANSWER
task: Q-1329 e2e build reuse (existing Q-1250 stack covers it; local warm-build trial not completed — build env incomplete; change nothing) + Q-1332 hygiene and Q-1246 skip
note: Read-only checks + local trial attempt; no workflow edit, no branch, no install, no code push/PR/merge, no AWS/TEST contact. Elapsed trial times are NOT valid build timings because both builds failed.
---
# Q-1329 / Q-1332: e2e build reuse — trial not completed; nothing changed

## Coverage check first (MEASURED, 19:16Z)
- Open `kiorly-clinic` PRs: 6 (`1107, 1095, 998, 997, 996, 995`); none touches `ci-test.yml`/`ci-test-reusable.yml`.
- **The feature is already built and approved in the held local-only stack:** Q-1250 row is DONE with Q-1251 APPROVE at `7838b2b2c` (branch `deepseek/ci-e2e-build-reuse`, stacked on Q-1248 `d1c8e0118`); Q-1256/Q-1258/Q-1260/Q-1261 are follow-ups on that same CI stack and touch `ci-test-reusable.yml` / `scripts/ci/*`. `d1c8e0118` is no longer an ancestor of current main (main has moved 302 commits ahead), so that stack is stale; its landing decision is the coordinator's. **I did not create a duplicate workflow branch or edit any workflow.**

## Local warm-build trial attempted — not completed
- A temporary worktree from `origin/main` at 19:16Z used a copy of the existing repo `node_modules` (948M; **no installs**). With the e2e job's env (`DATABASE_URL` dummy, `NODE_ENV=test`, `CI=true`, etc.) I ran `npm run build -w api && npm run build -w web` twice.
- **Both builds failed in this checkout:**
  - API: **12 compilation errors**, e.g. missing `@kiorly/barcode/qr` and missing exports from `@kiorly/engines` / `@kiorly/contracts` (stale/incomplete local dependencies).
  - Web: **72 TypeScript errors**, e.g. missing `@kiorly/document-capture`, `@kiorly/document-capture/web` and `@kiorly/ui-components/guides`.
  - Elapsed wall times of the failed attempts were 50s then 55s; these are **not valid build timings** and are reported only to show the attempt. No warm-build saving can be concluded from them.
- Because the local build environment is incomplete and installs are not allowed, the trial is **not completed/inconclusive**, not a positive result. Per the QUEUE's condition, **change nothing**.

## What the measured CI data says (for the landing decision on the existing Q-1250 stack)
- Q-1250/Q-1251 already recorded: e2e Build median **97s**, current e2e job median **243s**; splitting the build into a parallel required `e2e_build` job gives a chain ESTIMATE **~270–280s vs 243s today**, plus one runner job (Q-1251 L-c). The e2e chain is below the measured integration 1/4 (421s) and static_unit (274s), so run-wall gain is ~0 while the chain worsens. This supports leaving Q-1250 unlanded unless the coordinator decides otherwise; no new change is built here.

## Q-1332 — hygiene and Q-1246
- Removed my temporary trial worktree (948M node_modules copy) and the report worktrees; **own kept worktrees: 3** — clinic `deepseek-q501-rtl-baseline` (dirty held), pharmacy `deepseek-w583-d2-capture-fitness` (dirty held), provider-services canonical checkout. No other agent's worktree or cache touched. Held branches Q-1316 (`20cd98e42`) and Q-1326 (`1613bc719`) kept local in `kiorely-workspace` (note: repo dir `kiorex-v2`), no worktrees.
- `df -g /` read **107 GiB** at 19:20Z (115 GiB when the QUEUE was written), below the 125 GiB gate. **Q-1246 not started**, no branch/worktree; row stays OPEN unclaimed. No installs or heavy runs beyond the failed trial.

worktrees removed: 1 (this report worktree; plus the trial worktree removed before it), kept: 3 (2 owned dirty held: clinic q501, pharmacy w583; 1 canonical provider-services checkout)
