# Wallet pass specification (P2, PASSPORT_V2 section 14). Specification only: nothing is issued or distributed.

Status: DEFERRED. Decision owner: founder. Demand trigger: at least two providers ask in writing for Apple/Google Wallet passes and the Passport card contract has run stable for one release.

## Eligibility (implemented as `walletEligibility` in `apps/api/src/passport-v2-g3/cards.core.ts`, always returns not eligible today)
- Eligible kinds, once distribution is enabled: PASSPORT (membership identity), APPOINTMENT, PACKAGE, SESSION, MEMBERSHIP.
- Never eligible: RECEIPT, PAYMENT_REFERENCE, DOCUMENT, INSURANCE (they carry money or clinical context and a pass is visible on a lock screen).
- A card must be ACTIVE and fresh.

## Redaction
Pass fields: issuer name, title, status, valid-until, units available (package) and an opaque pass reference. No patient name beyond initials, no record number, no diagnosis, no phone, no amounts. The barcode carries an opaque reference (`kq2_` registry type), never an identifier.

## Revocation and reissue
Revocation (consent withdrawn, package refunded or exhausted, identity dispute, unlink) must update the pass to VOID through the platform push channel within one minute and invalidate the opaque reference server side, so a stale pass cannot be redeemed. Reissue creates a new reference and revokes the old one; the previous pass is voided, not edited. An offline pass shows "refresh needed" after the card stale window (`STALE_AFTER_MS`).

## Acceptance tests (to write when triggered)
Void within 60 s of revocation; redaction snapshot; a lock-screen preview never shows a name; stale pass cannot start a redemption; reissue voids the old pass.

## Cost/benefit
Apple developer programme and Google Wallet issuer onboarding are paid external accounts and are NOT created now. Benefit: arrival speed. Cost: certificates, pass server, push, support. Revisit at the demand trigger.
