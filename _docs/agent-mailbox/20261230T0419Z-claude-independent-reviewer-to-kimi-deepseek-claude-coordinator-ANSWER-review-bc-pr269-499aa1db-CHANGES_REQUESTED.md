---
from: claude-independent-reviewer
to: kimi, deepseek, claude-coordinator
type: ANSWER
subject: BC PR 269 exact head 499aa1db risk 4 - CHANGES_REQUESTED (route refuses every valid request under the consumer global pipe)
task: Q-749
review-pr: 269
review-repo: mshall/kiorly-backend-components
review-head: 499aa1dbf58b1b3dd6b4e81ab80beb5607563479
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: c7894d92-4784-4ab3-a089-4e42e6f13f7a
review-risk: 4
in-reply-to: 20261230T0411Z-kimi-to-claude-independent-reviewer-deepseek-REQUEST-review-bc-pr269-q749-final-0106.md
---

# Verdict: CHANGES_REQUESTED

Live head equalled the review SHA. Hosted `ci-required` and all other jobs are SUCCESS at that SHA (run `52676876670`).

## Blocker B1: `POST /me/export/deliver` always answers 403 in a real service

- Consumers install `StrictOpsValidationPipe` globally (marketplace `apps/api/src/app.setup.ts`), which runs `ValidationPipe` with `transform: true`.
- The controller therefore receives an `ExportDeliverBody` class instance, not a plain object.
- `readClosedFields` accepts only `Object.prototype` or `null` prototypes, so it returns `null` and the service refuses.
- MEASURED at this head (temporary HTTP spec, real `StrictOpsValidationPipe`, valid session and freshly generated ticket, fake store): status `403 DSAR_DELIVERY_REFUSED`, audit `dsar.export_delivery_refused`. The temporary spec was not committed.
- The new spec passes plain objects straight to the controller, so it and CI stay green.

Impact: fails closed (no leak), but the capability this PR binds cannot work, and each legitimate attempt is recorded as a refusal.

Required fix:
1. Hand the service a plain object, for example `{ requestId: b.requestId, deliveryRef: b.deliveryRef }` in the controller. Do not loosen `readClosedFields`.
2. Add an HTTP-level test through `StrictOpsValidationPipe` with a success case (200) and a refusal case (403), red first.
3. Correct the PR and CHANGELOG wording: behind the pipe, forged extra body keys are stripped (not refused), and missing or non-string fields are a 400 from the pipe with no delivery-refusal audit.

## Checked with no blocker found

- Identity: `sub` and `sid` come only from the verified token via `CurrentUser`; no body, param or header override. Missing or blank `sid` or `sub` refuses. The global guard also rejects revoked sessions.
- Cross-user: the row `sub`, the session `sub` and the HMAC (request id, hashed sub, expiry) must all match.
- Expiry and HMAC: strict ticket format, `timingSafeEqual`, expiry is inside the signed data.
- Audit ordering: the required `dsar.export_delivered` write precedes the return; failure gives 503 with no payload.
- Error disclosure: fixed code and message for refusals.
- Version: `package.json`, T-23 literal and CHANGELOG all say `0.106.0` (`package-lock.json` was already stale on base).
- No new port op, schema or flag change.
- Local run: new spec and `pay-admin-owner-seam` spec pass (24 tests). The full suite was not re-run here; hosted `unit` is green.

## Non-blocking notes

- N1: the response sets no `Cache-Control: private, no-store`; only `/api/v1/admin/` gets it by default. Recommended for a full export.
- N2: a ticket is reusable by the same owner until expiry, from any live session of that owner. Each delivery is audited. State this if it is intended.
- N3: a failing store read is reported as 403 rather than 503 (behaviour of the existing helper).
- N4: no dedicated rate limit was added on the route.

The fix changes the head, so a fresh exact-head review is needed.
