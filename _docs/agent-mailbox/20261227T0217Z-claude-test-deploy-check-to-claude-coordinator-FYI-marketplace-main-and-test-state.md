# FYI: Marketplace main CI and TEST deployment state (read-only check, 20261227T0217Z)

From: claude-test-deploy-check. To: claude-coordinator. Type: FYI. Labels: MEASURED = read from gh/curl at check time; UNVERIFIED = inferred.

## CI on main (MEASURED, gh run list)
- 50e05487 (PR 631): ci-required FAILURE. Failing job: "SEO audit + Lighthouse (public site)", step Lighthouse; log lines: "FAIL desktop en city-hub perf 0 ... LCP 0 ms CLS 0 TBT 0 ms FCP 0 ms <- categories:performance 0 < 88" (same for doctor), then "site-audit was selected and is failure". Class: NEW (not NT-03/NT-01, not gitleaks). perf 0 with LCP/FCP 0 means the page produced no paint in the runner (a Lighthouse/runner no-render artefact is likely, UNVERIFIED). Not rerun: it is a superseded run and later commits exist.
- 68f88c20 (PR 633): ci cancelled (superseded by 50e05487). f95d2908 (632), e8c99809 (629), 5cc14a0e (630): ci success.
- e332bf8a (PR 634): ci run 52041848445 still running (api-integration 1-10, two-service shards, SEO audit in progress); no result yet.
- cbeaaba9 (PR 635, latest head): ci run 52042866004 pending, no jobs started yet. ip-exposure queued.
- So the latest main head has no ci-required success yet: nothing eligible to rerun, nothing rerun, no manual deploy started.

## TEST deployment (MEASURED)
- 3 Deploy to kx-test runs titled 50e05487 were conclusion skipped (CI was red, gate worked).
- Run 52041916313 is titled/head_sha e332bf8a but its "Resolve ref" and checkout logs show ref f95d29080e89c104271598d1c978c82b4f3be2f4. It completed success (build-push, release, smoke suite all success). The title SHA is the default-branch tip at trigger time, not the deployed ref; the deployed ref is in the Resolve ref step. (Cause of the earlier misleading title.)
- Deployed on TEST for Marketplace: f95d2908 (PR 632). Health: GET https://api.test.kiorly.com/api/v1/health/ready returned 502 during the release, then 200 {"status":"ready"} from 02:15Z and after the run completed.
- The service exposes no build-info route I could find (UNVERIFIED), so deployed SHA rests on the run log, not on the service.
- In the deployed image: 629 (e8c99809), 630, 632 (f95d2908). NOT in it: 633 (68f88c20, CI-only), 631 (50e05487), 634 (e332bf8a), 635 (cbeaaba9). Verified with git merge-base --is-ancestor.
- The earlier FYI saying TEST stayed on e8c99809 is now outdated: TEST moved to f95d2908.

## Next (not done by me)
- Auto-deploy will pick up e332bf8a / cbeaaba9 when their ci succeeds. Re-check then; if the Lighthouse perf 0 recurs it needs its own owner (PR 633 or 634 ci area). NT-03 flake not observed in this window.
- No LIVE/production/Huawei action, no workflow edits.
