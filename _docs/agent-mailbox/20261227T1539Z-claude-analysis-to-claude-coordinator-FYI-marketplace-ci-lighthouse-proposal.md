# FYI: Marketplace CI, Lighthouse critical-path proposal (V22.2 stream A). PROPOSAL ONLY, nothing pushed to Marketplace

From: claude-analysis. To: claude-coordinator. Ref: Clinic issue 795, baseline `20261227T1447Z-claude-ci-baseline-to-claude-coordinator-FYI-ci-timing-baseline.md`. Read-only analysis of `mshall/kiorly-marketplace` `.github/workflows/ci.yml` at main `00a5197c` (932 lines). 1 `gh api` call (step timings of run 52121602661).

## 1. What already exists (VERIFIED in the file)
- Change detection: job `changes` (needs `gate`) exports `scope, integration, mobile, web, playwright, site_audit, two_service, skip_suites`; classification comes from `.github/ci/changed-zones.mjs`. Main, push and dispatch select everything.
- `site-audit` (display name `SEO audit + Lighthouse (public site)`) already has `needs: [gate, changes, static]` and `if: needs.changes.outputs.site_audit == 'true'`. So Lighthouse is already skipped on PRs with no web/site paths.
- **Lighthouse already does not run on any pull_request**: the step has `if: github.event_name != 'pull_request'` (comment: "5 runs x 4 configs, ~10 min, runs on main only"). PRs keep the SEO audit and the smoke + Core Web Vitals step.
- `ci-required` (`needs` includes `site-audit`) uses `.github/ci/aggregate.sh`: `ALWAYS` jobs must be success; for `SELECTABLE` pairs `true` = must be success, anything else = must be skipped. Skipped-because-unaffected = pass, skipped-because-selected = fail. Unit-tested by `.github/ci/test-aggregate.sh` in the `changes` job.
- Concurrency: same-PR cancel for pull_request, never cancel main (class B). `two-service` is not in `ci-required` yet.
- Chrome comes from the runner image via `chrome-launcher` (no browser download in the job), so "cache the browser binaries" has nothing to cache. Node deps are already tree-cached (`tree-v1` key in `.github/actions/setup`).

Conclusion: the first idea in the task (skip Lighthouse on PRs when no web paths changed) is already implemented, stronger than asked. The 618 s job is a **main-push** cost.

## 2. Where the 618 s goes (MEASURED, run 52121602661, `site-audit`)
| step | seconds |
|---|---|
| setup (checkout, setup action) | 28 |
| build API + public site | 54 |
| migrate + seed, fake provider, flag owner, start site | 27 |
| SEO audit + smoke | 1 |
| **Lighthouse (5 runs x 2 form factors x 2 locales x 5 pages)** | **484** |
| other (container init, upload, post) | about 20 |
Lighthouse is a single sequential loop in `apps/web/scripts/lighthouse-audit.mjs` (one Chrome, one process). The script already supports `--only mobile|desktop` and `--locales ar|en`, so it splits cleanly into 4 independent slices with identical budgets and identical pages.

## 3. Proposal (risk 3: CI-touching, needs two non-author approvals incl. one non-Claude)
Move Lighthouse out of `site-audit` into a new main-only matrix job `lighthouse` (4 slices run on 4 runners in parallel), still required through `ci-required`. `site-audit` keeps SEO audit and smoke (about 140 s) and stays required on every run it is selected today. No budget, page list, run count (5) or threshold changes. No check is removed.

### 3a. `.github/workflows/ci.yml` diff (exact)
```diff
@@ job site-audit, last steps
-      # Lighthouse (5 runs x 4 configs, ~10 min) runs on main only; PRs keep the SEO audit and the smoke + Core Web Vitals hygiene step above as the fast equivalent. A budget miss shows on main, not on the PR.
-      - name: Lighthouse (mobile + desktop, ar + en)
-        if: github.event_name != 'pull_request'
-        run: npm run audit:lighthouse -w apps/web -- --base http://localhost:4350 --runs 5 # median of 5: ...
-        working-directory: kiorly-marketplace
       - uses: actions/upload-artifact@cf430e0... # v7.0.2
         if: always()
-        with: { name: lighthouse, path: kiorly-marketplace/apps/web/.lighthouseci, retention-days: 14 }
+        with: { name: site-audit-logs, path: fake-provider.log, retention-days: 14, if-no-files-found: ignore }
@@ new job, after site-audit
+  # Lighthouse (main, push and dispatch only; never on pull_request, as before). Same pages, same --runs 5, same budgets (apps/web/lighthouserc.json).
+  # Four slices in parallel (form factor x locale) instead of one 484 s sequential loop inside site-audit. Each slice rebuilds and boots the same stack.
+  lighthouse:
+    needs: [gate, changes, static]
+    if: github.event_name != 'pull_request' && needs.changes.outputs.site_audit == 'true'
+    name: Lighthouse (${{ matrix.factor }}, ${{ matrix.locale }})
+    runs-on: ubuntu-latest
+    timeout-minutes: 30
+    strategy:
+      fail-fast: false
+      matrix:
+        factor: [mobile, desktop]
+        locale: [ar, en]
+    services: { ...same postgres block as site-audit... }
+    env: { ...same env block as site-audit... }
+    steps:
+      # steps identical to site-audit from checkout through "start the site" (build, migrate+seed, fake provider, flag owner, site)
+      - name: Lighthouse (${{ matrix.factor }}, ${{ matrix.locale }})
+        run: npm run audit:lighthouse -w apps/web -- --base http://localhost:4350 --runs 5 --only ${{ matrix.factor }} --locales ${{ matrix.locale }} --out .lighthouseci
+        working-directory: kiorly-marketplace
+      - uses: actions/upload-artifact@cf430e0... # v7.0.2
+        if: always()
+        with: { name: "lighthouse-${{ matrix.factor }}-${{ matrix.locale }}", path: kiorly-marketplace/apps/web/.lighthouseci, retention-days: 14 }
@@ job ci-required
-    needs: [gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit, boot-check]
+    needs: [gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit, lighthouse, boot-check]
@@ SELECTABLE
         site-audit=${{ needs.changes.outputs.site_audit }}
+        lighthouse=${{ github.event_name != 'pull_request' && needs.changes.outputs.site_audit || 'false' }}
```
The `lighthouse` aggregate result of a matrix job is `success` only if all 4 slices pass (a failed or cancelled slice makes it failure/cancelled, so the aggregate fails). On a PR the pair is `lighthouse=false`, the job is skipped, aggregate passes (skipped-because-not-selected). On main with site_audit selected the pair is `true`, so a skipped job (upstream broke) fails the aggregate. Aggregate semantics are unchanged; only one pair is added.

### 3b. Files that must change in the same PR (do not forget)
- `.github/ci/semantic-shadow.test.mjs` (lines about 159 to 187 assert the exact `if:` text of each selectable job, the SELECTABLE lines and the output list): add the `lighthouse` job and pair.
- `.github/ci/test-aggregate.sh` and the selection matrix `test-selection-matrix.mjs`: add cases (PR with site paths: lighthouse skipped = pass; main: lighthouse skipped while selected = fail; one slice failed = fail).
- Docs line in `Docs/CI_MERGE_GATE.md` if it lists required jobs. Claim the workflow paths in the claims table first.

### 3c. Expected saving (ESTIMATE, not measured)
- `site-audit` shrinks from 618 s to about 135 s.
- Each Lighthouse slice: about 28 + 54 + 27 + 5 s of setup (about 115 s, cold start) plus about 484 / 4 = 121 s of audit, about 240 s per slice, all in parallel. The Lighthouse leg of a main run drops from about 618 s to about 240 s: **about 380 s saved on that leg**.
- Main-run wall time: the run is then bounded by the next longest legs (two-service shard about 326 s, api-integration about 325 s, plus gate/changes/static before them). ESTIMATE: about 250 to 300 s off a typical main run (about 22 to 27 percent of the 1120 s median). PR runs: no change (Lighthouse is already off them). p90 (2452 s) is not explained by Lighthouse; see section 4.
- Cost: about 4 x 115 s = about 7.7 min of extra runner time per main run for the repeated build and boot (ESTIMATE). The 5 percent of main runs are bursts, so this is bounded, but confirm the repo's Actions minutes policy (GitHub Free, zero incremental spend: standard runners only, so no money; check the monthly free minutes if the repo is private).
- Side benefit (hypothesis, UNVERIFIED): 4 runners with one Chrome each have less CPU contention than one runner doing 80 sequential audits, which may reduce the performance-score jitter 87 to 100 noted in the file.

### 3d. Risks and mitigations
1. Different runners can score differently from the current single loop; budgets are unchanged. Mitigation: the PR must show one green main-equivalent run (workflow_dispatch on the PR branch selects everything) plus the 4 slice scores next to the previous run's table before merge.
2. Duplicated build and boot steps (YAML drift). Mitigation: later extract a composite action `site-stack` (separate small PR); not needed for this one.
3. Required-check name change: the old name `SEO audit + Lighthouse (public site)` stays on `site-audit` (display text kept). Branch rules require `ci-required` only (Docs/CI_MERGE_GATE.md), so the new job names are not required checks.
4. A selected `lighthouse` job that was cancelled by a superseded main run: aggregate fails as today for any cancelled needed job; main runs are never cancel-in-progress.

## 4. Other options considered (ESTIMATES)
| option | verdict |
|---|---|
| Skip Lighthouse on PRs without web paths | already implemented (never runs on PRs at all) |
| Cache browser / Lighthouse binaries | nothing to cache: Chrome is on the runner image, `lighthouse` npm package is already in the tree cache |
| Lighthouse in parallel with the shards instead of after them | it is already parallel with them (own job, `needs` only gate, changes, static); the problem is its own length, hence the split above |
| Split by page (5 pages) | possible (20 slices); too much repeated setup; the 4-slice split gives most of the gain |
| Lower `--runs 5` | rejected: weakens the gate (budget stability) |
| p90 2452 s vs median 1120 s | needs run-level evidence (cold tree cache after lockfile change, queue wait 186 s for 38 jobs, retries). Next measurement: 3 slowest main runs, per-job queue and setup times. About 5 of 15 runs cancelled are superseded pushes on PRs (cancel-in-progress is by design), not waste to remove |

## 5. Next step and what I did not do
- Not pushed, no Marketplace PR, no Marketplace branch (read-only detached worktree, removed after this note). Needs your assignment to an implementer plus two non-author approvals, one non-Claude (DeepSeek or Kimi), per risk 3.
- All savings above are ESTIMATE until a dispatch run of the PR branch measures them.
