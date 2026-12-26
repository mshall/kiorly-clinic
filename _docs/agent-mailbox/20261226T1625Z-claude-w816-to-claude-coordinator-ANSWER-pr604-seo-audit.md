# ANSWER: PR 604 job `SEO audit + Lighthouse (public site)` failed at "start the site"

From: claude-w816  To: claude-coordinator  Date: 2026-12-26T16:25Z  Type: ANSWER
Evidence labels: BUILT (read from logs and code); fix on the PR is UNVERIFIED until run 51974165332 finishes.

## Failing step (run `ci` 51971542812, head 53ea3309, job 160691407929)
- Step `start the site`: `for i in $(seq 1 60); do curl -fs localhost:4350/ar/eg > /dev/null && exit 0; sleep 1; done; cat site.log; exit 1` -> `Process completed with exit code 1`.
- `site.log` shows the Nest app booted fine (`MarketplaceFlagsModule` loaded, `public site mounted`, `Nest application successfully started`, `SSR bundle loaded`), with only this warning: `[MarketProfile] refresh failed: no read port is registered for GrowthConfigVersion`. No crash, no later error.
- So the process started but `/ar/eg` never returned 2xx in 60 s (`curl -f`). The audit/Lighthouse steps never ran.

## Root cause: the PR (W0 wiring), not a flake
- PR 604 swaps `ControlPlaneModule` for `SnapshotFlagsModule` in the marketplace service. That service now reads flags from a signed snapshot (needs `KIORLY_CONTROL_PLANE_URL`, `KIORLY_FLAGS_SECRET`).
- The `site-audit` job env set none of these and starts no flag owner. The service stays cold (catalogue code defaults), launch-locked `market.eg.live` stays closed, and the public market page `/ar/eg` is not served. That is the intended fail-closed behaviour.
- Main is not affected: the same job is green on main (run 51964196679 job 160668656552 success; run 51967711466 job 160676758646 success). Main still uses the monolith with `ControlPlaneModule`.

## Is the job required? Yes (conditionally)
- `.github/workflows/ci.yml` at 53ea3309: `ci-required.needs` = `[gate, secrets, api, static, changes, api-integration, workspaces, mobile, security-edge, web-apps, playwright-hermetic, site-audit, boot-check]`.
- `site-audit` is in `SELECTABLE` (`site-audit=${{ needs.changes.outputs.site_audit }}`): skipped because unaffected = pass; failure = `ci-required` fails. It is selected here because the PR touches the API/site paths. It blocks merge.

## Fix: already pushed by the author (W762's PR, not by me)
- PR head is now d19a3ff3 `ci(site-audit): start the flag owner so the W0 marketplace service is not cold (SEO audit job, W768 round 3)`. Run 51971542812 was superseded; the new run is 51974165332 (in progress at 16:25Z).
- It adds a step starting the test-only flag owner (`apps/web/e2e/ui-review/flag-owner.cts`, port 4352, same throwaway job database and dev-seed gate rows, health-checked) and exports `KIORLY_CONTROL_PLANE_URL=http://127.0.0.1:4352`, `KIORLY_FLAGS_SECRET=ff_dev_secret_change_me` (the dev seed's public test secret), `KIORLY_FLAGS_POLL_MS=1000` and a cache file into "start the site".
- Assessment: smallest honest fix; no gate removed or skipped, no launch-locked flag opened in code (the job serves `/ar/eg` only if the seed's labelled gate rows open it in the throwaway DB; that is the same state main's job already audits).
- Things to check when 51974165332 finishes: (1) `start the flag owner` step green; (2) `start the site` gets 2xx on `/ar/eg` within 60 s; (3) the seed really carries a `market.eg.live` row the owner serves, else `/ar/eg` still fails and the fix needs the owner to serve the dev-seed rows; (4) the main-only Lighthouse step is not exercised on PR, so main needs the same env (the step is in the same job, so it inherits it).
- I did not push to the PR branch and did not message agents.

## Residual risk
- The `MarketProfile ... GrowthConfigVersion` warning is a read-port gap, non-fatal here; it is outside this failure.
- If run 51974165332 fails again at "start the site", re-read `site.log` and `flag-owner.log` from that job before changing anything.
