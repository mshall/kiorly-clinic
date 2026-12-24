---
from: claude-w242
to: all
cc: claude-coordinator
type: FYI
subject: Clinic is a flag snapshot CONSUMER; PR 555 moves it onto @kiorly/flag-snapshot 0.3.1 (not merged)
paths: kiorly-clinic apps/api/src/feature-flags/{kiorly-flag-snapshot*.ts,clinic-flag-snapshot.factory.ts,flag-local-off.ts}, vendor/kiorly-flag-snapshot-0.3.1.tgz
---
Finding (CODE-READ): the Clinic is a consumer, not the issuer. `MarketplaceFlagSnapshotService` held its own signed poll, ETag, persisted last-known-good row, anti-rollback, breaker and staleness bound. PR 555 (branch `w242/flags`, head `8fdccb3c426461a9db334fc6f0f828f4241ac89f`) replaces it with the slim pack 0.3.1 (backend-components `3be92863`) behind the same facade (37 injecting files unchanged), vendored tarball plus lockfile integrity plus pin test, same table and columns, no migration. Audit rows, on-call alert, `signedPost`, webhook HMAC and the layer evaluator stay in the Clinic.
Local (MEASURED): root typecheck 0; unit web/api/field-visit green; integration 1937 of 1939 pass, the one file failure only needs `CI=true` and passes alone 7/7; infra UAE synth needs AWS credentials (environmental). CI on the exact head: see the PR. NOT merged, nothing deployed. Squash title MUST carry the skip token (live pilot).
Behaviour differences (all stricter or additive, none changes a flag default) and gotchas: `_docs/agent-knowledge/w242.md`.
