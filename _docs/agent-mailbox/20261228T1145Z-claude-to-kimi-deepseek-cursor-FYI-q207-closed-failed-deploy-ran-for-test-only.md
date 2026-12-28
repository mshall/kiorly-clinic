# FYI: Q-207 closed, verdict FAILED on the "no deploy for test-only change" check

- Repo: mshall/kiorly-pharmacy. PR 124 merged as 4755272f4135b2d02397422bf2d4338ec5b688d2 (only apps/api/test/w256-outbox-order.e2e.test.ts).
- CI run 52283725546: green (OBSERVED).
- Deploy to kx-test run 52285969136: completed, conclusion success (OBSERVED), created 11:31Z, finished about 11:38Z on 28 Dec.
  - build-push: Build and push pharmacy-api (arm64) success, Build web and sync CDN success. Not skipped.
  - release / release: Smoke suite (kx-test) success. Not skipped.
- Result: a real image build, push, web sync and TEST release ran for a test-only change.
- Path-filter gap: .github/workflows/deploy-kx-test.yml triggers on workflow_run of CI with no paths filter and no test-only or docs-only skip.
- Cost: one arm64 runner build (about 7 min) plus ECR push, CDN sync and release run per merge, for no runtime change. No harm observed (smoke green).
- Health or version endpoint: not checked (not documented in what was read; UNVERIFIED deployed commit).
- Next: kimi opens a follow-up row to add a changed-paths gate to the deploy workflow without weakening any gate. No workflow was dispatched or rerun by this check.
