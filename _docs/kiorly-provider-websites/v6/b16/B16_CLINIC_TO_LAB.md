# V6 B16: clinic-to-lab request through Passport (A11, 24 Dec 2026)

**Status: FIXTURE_TESTED.** Not deployed, not verified on a hosted environment. Synthetic data only. A11 as a whole stays open: it also needs A03, the multi-product organisation and the single-product providers.

## Delivery
- Provider-services PR #119: all checks passed at `7c95dfd2`, CI run `51592301480`. Main run after merge: `51597793597`.
- Deploy: none (that workflow is manual).

## What ran
Real Clinic API (`cd22f38e`), real Passport provider service (`kiorly-provider-services`, PR #119, head `7c95dfd2`, merged `08d02cb6`) and real Lab API (`kiorly-lab` main), each on its own Postgres database, talking over their signed HTTP routes.

- Harness: `kiorly-provider-services` `apps/api/test-cross-repo/v6b16/` (`run.sh`, README). Local only, **not in CI**: it needs the two sibling repositories.
- Result: 12 passed. With the fix removed: 2 failed, 10 passed.
- In CI (provider-services): `apps/api/test/v6b16-lab-consent-revoked.int.spec.ts`, 3 tests; 2 fail without the fix.

## Proven (FIXTURE_TESTED)
| Path | Result |
|---|---|
| Issue at the Clinic, delivery to Passport, patient chooses the Lab and pays, Lab verifies the Clinic's signed order | order linked at the Lab; nothing held by the Lab before the booking |
| Lab releases the report | Clinic order `RESULTS_READY`, report link on the ordering order, patient and organisation |
| No consent; unverified practitioner | Clinic refuses to issue; nothing leaves |
| Consent withdrawn before delivery | queued event `CANCELLED` |
| Consent withdrawn after delivery, and after booking | **defect, fixed**: order now cancelled, not bookable, the Lab holding it is told |
| Unlinked patient; link only with another branch | Passport stores nothing |
| Another organisation; another patient | Clinic 404 on issue and cancel; Passport 404 on booking |
| Test not on the order; Lab left the marketplace | booking refused |
| Cancelled at the Clinic | reaches Passport; not bookable |
| Re-issue, redelivered Clinic event, second booking, redelivered Lab events | one order, one booking, one Lab order, Clinic unchanged |
| Forged Lab webhook | 401, no change |

## The defect
After the patient withdrew `RECORD_SHARE_LAB_RESULTS`, a lab order already at Passport could still be booked and sent to a lab. Radiology referrals had a withdrawal sink, lab orders had none. A later grant does not revive a cancelled order: the Clinic issues a new version or a new order.

## Doubles used
Marketplace-owned services of Passport (records vault, availability, access reads), payment (fake checkout), the patient link row (created directly), notifications (mock). Flags were enabled by the test fixture inside the throwaway database only.

## Not proven, and gaps
1. **Identity linking** (how the patient becomes `LINKED` to the Clinic record) was not exercised.
2. **Patient vault entry** and **structured values, report revocation and correction** were not exercised. These are handled by the marketplace (`apps/api` `diagnostics-webhook.routes.ts`), not by the provider service; how one Passport webhook address is routed between the two services is UNVERIFIED (`kiorly-provider-services` `docs/TWO_SERVICE_RUNBOOK.md`).
3. **Critical result acknowledgement** and **amend or supersede** were not run end to end (each has per-repository tests).
4. **The Clinic gets no feedback** when Passport does not store an order (no link, other branch, flag off): Passport answers 2xx and the Clinic shows the event as sent. Missing link: a status back from `LabOrderRelayService.onClinicOrderEvent` to the Clinic.
5. **Flag coupling:** `kiorly.lab_orders` requires `kiorly.telemedicine` as well as `kiorly.lab_bookings` (platform `control-plane/flag-catalogue.ts`), even for a Clinic-issued order. All three are launch-locked; this work changed no flag.
6. **Lab reception work:** a Passport booking carries no sex or date of birth, so the Lab completes the record and verifies two identifiers before collection.
7. **No unlink action** was found in the provider service; a link that stops being `LINKED` after an order is stored does not by itself block booking.
8. No browser journey: the patient steps ran through the API.

## Owner actions
None needed to merge. The fix reaches TEST with the next normal provider-services release (W210 host disk permitting).
