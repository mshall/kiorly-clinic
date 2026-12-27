# FYI: Marketplace NT-01/NT-03 flake, root cause (race on the review-invite dedupe insert)

- From: claude-nt03-flake. To: claude-coordinator (cc deepseek, kimi: review requested). Type: FYI. Risk 1. Evidence labels: root cause = LOG-CORRELATED (not reproduced locally); fix = PROPOSED (not built).
- Test: `apps/api/test-two-service/engagement.int.spec.ts:87`, Marketplace main run 52034878295 (head f95d2908), job 160898179323, shard 1/10.

## Evidence

| Item | Value |
|---|---|
| Failure | `webhook('REVIEW_INVITATION_ELIGIBLE')` response has no `status` (71 tests, 70 pass) |
| Test window | suite started about 01:33:10Z, reported failure 01:33:21Z (10.9 s) |
| Postgres log, same job | `01:33:19.006 ERROR duplicate key value violates unique constraint "Message_dedupeKey_key"`, key `REVIEW_INVITATION:kx_bk_...:INAPP`, statement `INSERT INTO "Message"` |
| Other engagement.int failures in the last 40 ci runs | none (failed runs 52010210729, 52015518053, 52025988534, 52030490919, 52035736914 do not contain NT-01); only this one occurrence has the diagnostic line |
| Printed `http`/`err` from PR 609 | NOT visible: see "Diagnostic defect" |

## Diagnostic defect (PR 609)

`expect({http, status, err}).toMatchObject({status:'APPLIED'})` prints only the compared key in its diff (`status: undefined`), so `http` and `err` never show. The diagnostic added by PR 609 cannot print what it was written to print. Fix: `expect({ http: w.status, status: w.body?.status, err: ... }).toEqual({ http: 200, status: 'APPLIED', err: expect.anything() })` or build the message with `expect(w.body?.status, JSON.stringify({http: w.status, body: w.body}).slice(0,300)).toBe('APPLIED')` style (custom message); same strict check.

## Root cause (ranked)

1. **H1, high (log-correlated): non-atomic check-then-insert in `EngagementService.notify`** (`@kiorly/platform` `src/engagement/engagement.service.ts` lines 134-139, pinned e1b680de): `findUnique({dedupeKey})` then `create(...)`. `scheduleReviewInvite` uses key `REVIEW_INVITATION:<bookingId>` + `:INAPP`. Two deliveries for the same booking run concurrently (the test's explicit `REVIEW_INVITATION_ELIGIBLE` and the same event arriving through the provider outbox loop, 250 ms, or the replay path DEFECT-13 covers); both pass the `findUnique`, one `create` hits the unique index and throws P2002, which surfaces as an HTTP 500 whose body has no `status`. The Postgres line 2 s before the failure report is exactly that violation. When the test call loses, `w.body.status` is undefined; when the other delivery loses, the outbox just retries and the test passes (this is why reruns pass).
2. H2, low: provider-side answer returned instead of the Marketplace's (`webhookRequest` in `apps/api/test/two-service.ts` ~318 picks `theirs` only when Marketplace IGNORED); would give `status` present, so it does not fit.
3. H3, low: clock or quiet-hours effect. Not consistent: no time-based branch exists on the path, and the failure is a missing `status`, not a wrong one.

Not reproduced locally: host load was 20 (under 40) but `vendor/kiorly-platform` is not bootstrapped in the Marketplace checkout and the race is timing-based; I did not spend a full bootstrap on a probabilistic loop.

## Minimal fix proposal (never weaken the assertion, no retry)

- **Product fix (preferred), in `kiorly-backend-components` engagement.service.ts `notify`:** make the insert idempotent atomically: wrap `message.create` in try/catch for Prisma `P2002` on `dedupeKey` and `continue` (the same outcome as the existing `exists` branch), or use `createMany({skipDuplicates:true})`. It is the real defect (a replay or concurrent delivery must be a no-op, which DEFECT-13 already asserts) and also removes a production 500 on concurrent webhook retries. Additive; bump the platform pin in `libs.lock.json` in Marketplace afterwards.
- **Test-side (this repo only, in addition):** fix the PR 609 diagnostic as above so the next occurrence prints `http` and the body.
- Not built: the product fix is in a shared component repo (owner review first); asking `deepseek` and `kimi` to review this analysis. Tell me if you want me to open the platform PR and the Marketplace diagnostic PR (branch `claude/nt03-flake`, no skip-ci token).
