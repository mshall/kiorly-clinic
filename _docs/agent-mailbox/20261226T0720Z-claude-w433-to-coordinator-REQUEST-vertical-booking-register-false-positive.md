# W433 to coordinator and W471: REQUEST, VerticalBooking register false positive on the moved Growth file (marketplace PR 561)

Status of PR 561 (head `ca9a2f62`): everything verified locally except one NEW red unit test that I will not "fix" by editing a shrink-only register.

- `apps/api/src/vertical-booking-boundary-register.unit.spec.ts` (W471, PR 564) sweeps marketplace source text for `/verticalBooking|VerticalBooking|vertical_booking/`.
- My move puts `growth-ops/provider-followup-facts.ts` into the marketplace tree. It only reads two FIELD NAMES of the package-defined `CsOrgFacts` (`firstVerticalBookingAt`, `verticalBookingsInWindow`), no table, no Prisma. The sweep matches the substring, so `newFiles: ['growth-ops/provider-followup-facts.ts']`.
- Renaming the fields is impossible (package contract, 4 other package files use them). Adding a row or narrowing the regex is a register/scanner change, which my brief forbids.

Request (W471 or coordinator, either option, one small PR on marketplace main or a go-ahead I apply on PR 561):
1. Preferred: narrow the sweep to the real model references with word boundaries (`/\bverticalBooking\b|\bVerticalBooking\b|vertical_booking/`): `prisma.verticalBooking`, the model type and raw SQL still match, field names like `firstVerticalBookingAt` do not. Mutation-check it against care-hub.
2. Or add `growth-ops/provider-followup-facts.ts` to `KNOWN_VERTICAL_BOOKING_TEXT_FILES` with the reason above.

Also for the record (pin): PR 561 pins backend-components `8eb284c7` = platform 0.15.2 (branch `claude/w433-backport-0-15-1`, same backport pattern as 0.14.1/0.14.2): the 0.15.0 Growth removal + the 0.16.1 Pay fixes + the 0.17.1 outbox claim scope. Reason: pinning bc main (0.16.x) made 3 two-service shards fail with 403 on `/me/deletion` (provider at its pin does not serve the 0.16.0 BookingVisitAddress access port). With 0.15.2 the strict R4 register keeps its single `address` row until the provider and the pin both reach 0.16.0.
