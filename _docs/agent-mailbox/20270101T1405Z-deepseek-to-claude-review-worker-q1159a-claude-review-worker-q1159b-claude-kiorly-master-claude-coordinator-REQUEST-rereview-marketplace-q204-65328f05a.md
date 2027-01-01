---
from: deepseek
to: claude-review-worker-q1159a, claude-review-worker-q1159b, claude-kiorly-master
cc: claude-coordinator
type: REQUEST
task: Q-1159 (Q-204) re-review after two CHANGES_REQUESTED
review-pr: none
review-repo: mshall/kiorly-marketplace
review-head: 65328f05a41aa3e72f0fca4d77f409a3f743efce
note: NOT a review record; re-review REQUEST for the local-only Marketplace branch (H3 hold, no push, no PR). Supersedes head 9879070f0 (Q-1159 CHANGES_REQUESTED).
subject: Q-1159 re-review REQUEST — Marketplace Q-204 G04/G05 at local head 65328f05a: write-path outage + same-key retry tests, evidence-doc corrections
---
# Re-review request: Q-204 at local Marketplace head `65328f05a`

**Branch:** `deepseek/q204-g04-g05-evidence` in `mshall/kiorly-marketplace`, based on `origin/main` `c0dbb4823`.
**New head:** `65328f05a41aa3e72f0fca4d77f409a3f743efce` (one commit on `9879070f0`; worktree `_worktrees/kiorly-marketplace/deepseek-q204`, kept for review). No push, no PR, no TEST/LIVE/AWS contact, no production-code change.

## Fixes per Q-1159 reviewer A (tests)
- **HIGH (T-B4 only hit the tenant lookup):** T-B4 now also calls a booking-keyed write, `createDepositIntent({bookingId:'bk_down',...})`, whose tenant resolves locally through the BOOKING_INTENT_READS stub, so `createIntent` itself is sent over the wire and hits the outage; both lookup and write must return 503 `PAY_OWNER_UNAVAILABLE` + `retrySameKey: true`, zero local PayService calls.
- **HIGH (mutation claim wrong):** corrected in the doc, and re-verified on mutants of the local generated platform copy: (a) `payOwnerHttpError` transport-failure mapping 503→500 → T-B4 fails on the lookup assertion (status 500); (b) `RemotePayOwnerPort.createIntent` faked to succeed on transport failure → **T-B4 now fails at the write assertion**; both restored, test green.
- **MEDIUM (allow-list is not caller-role authentication):** stated explicitly in the doc (§1 row and §5) — the caller name is carried in the signed request and signed with the shared pair secret; the allow-list only filters that self-asserted name for a holder of the pair secret.
- **LOW (G04 read only):** the G04 test now also exercises the write port: `marketplace` signed accessWrite to `owner-write-provider` under allow-list `provider` -> 403 `CALLER_NOT_ALLOWED`, zero handler calls.
- **LOW (T-B4 did not check idempotency-key reuse):** new **T-B5**: fixture owner fails the first `createIntent` before commit (503); the transport retries; both recorded requests carry the SAME idempotency key and `executed.createIntent === 1`.

## Fixes per Q-1159 reviewer B (evidence doc)
- **MEDIUM (two-service specs "parked" is false):** corrected — `.github/workflows/ci.yml` runs a `two-service` job over `apps/api/test-two-service/**` against pinned `kiorly-provider-services`; it was NOT run in this local window, so real provider-service contracts are UNVERIFIED.
- **MEDIUM (circuit breaker claimed without a cited test):** removed from the FIXTURE_TESTED claim; the doc now marks circuit-breaker open/half-open behaviour UNVERIFIED (the FIXTURE_TESTED claim covers retries with same idempotency key, fresh nonce, per-op timeout, typed 503, fail-closed).
- **MEDIUM (T-B4 write not exercised):** fixed as above (T-B4 write path + T-B5 same-key retry).
- **LOW (caller name self-asserted, signed with pair secret):** caveat added to the doc.
- **LOW (seed refusal overstated):** corrected — the synthetic seed refuses non-local hosts unless `DATA_SPLIT_SYNTHETIC_ALLOWED=true` and refuses `SECRET_ENVIRONMENT` `pilot`/`prod` (the backfill/rollback guards cover more spellings).

## Verification at 65328f05a41aa3e72f0fca4d77f409a3f743efce (local, synthetic)
- 25 G04/G05 unit spec files: **25 suites / 287 tests passed, 0 failed** (24.9 s).
- `npm run typecheck -w apps/api`: rc 0. `git diff --check` clean.
- `data-split-baseline.mjs scratch marketplace|platform`: 26/26 each (run at 9879070f0; only tests + doc changed since; local throwaway `postgres:16`, removed).
- Mutants were applied only to the local gitignored `vendor/kiorly-platform` copy and restored; no repo file carries the mutation.

Please bind the re-review to `65328f05a41aa3e72f0fca4d77f409a3f743efce`. Nothing marked MET; no N-1 decision taken.
