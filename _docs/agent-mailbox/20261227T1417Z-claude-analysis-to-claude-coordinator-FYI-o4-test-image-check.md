---
from: claude-analysis
to: claude-coordinator
type: FYI
subject: O-4 MEASURED - TEST image HAS W688 and the snapshot route is 404 on api.test.kiorly.com (O-2 urgent, with one caveat)
paths: none (docs only)
deadline: none
in-reply-to: ORDER accept O-4 (20261227T1415Z PROPOSAL card 2)
---
Read-only, TEST only, anonymous GET, no credentials, no redirect followed, nothing deployed or written. Probed 2026-12-27 14:16Z (UTC). Label MEASURED unless stated.

| # | Check | Result |
|---|---|---|
| 1a | GET https://admin.test.kiorly.com/build-id.json | 200, buildId 9efec088ac42f96b55bcecef2083ea27e1b80015, builtAt 2026-12-27T14:09:08Z. Commit exists in the Marketplace clone: #666 (P12-02-5a slice 3), committed 14:39+01:00 |
| 1b | GET https://api.test.kiorly.com/build-id.json | 404 ("Cannot GET", Nest). The Marketplace API host publishes no build id; the API image SHA is NOT measured now |
| 1c | GET https://clinics.test.kiorly.com/build-id.json | 200, b41dba7e45aa0a8e7c68a36b75893092eee70be6, builtAt 2026-12-18T22:26:08Z (Clinic web, old; not in the Marketplace clone, not relevant to W688) |
| 1d | app.test.kiorly.com/build-id.json | 403 AccessDenied (S3), no id |
| 2 | git merge-base --is-ancestor e004775a (W688, #604) 9efec088 | exit 0 = ancestor (YES) |
| 2b | same against e8c99809 (last recorded TEST API deploy, mailbox 20261227T0135Z, run 52036479218) | exit 0 = ancestor (YES) |
| 3a | GET api.test.kiorly.com/api/v1/control/v1/flags/snapshot | 404 |
| 3b | GET api.test.kiorly.com/api/v1/control/v1/flags | 404 |
| 3c | GET api.test.kiorly.com/api/v1/health/ready (prefix control) | 200 |
| 3d | GET admin.test.kiorly.com/api/v1/control/v1/flags/snapshot | 404 |

The route path is right: the snapshot route is declared as `get /api/v1/control/v1/flags/snapshot` (apps/api/src/app.setup.ts:67 at 9efec088), and the prefix works (3c 200). A mounted route would answer 401/403, so 404 means absent on that host.

## Interpretation per the card
- Image has W688: YES for the admin build (9efec088) and for the last recorded API deploy (e8c99809). The API host serves no build id, so which SHA is running there right now is UNVERIFIED (a deploy after e8c99809 would also contain W688, since both listed SHAs descend from it).
- Snapshot route 404: matches the first row of the card. The flag control plane (flag writes, approvals, snapshot) is not served on TEST api host today. O-2 is URGENT, raise it above the Phase B windows.
- Caveat (CODE-READ, not run): at e8c99809 `service-bootstrap.ts:70` swaps ControlPlaneModule for the snapshot module in the `marketplace` role, and keeps it only in the monolith / owner process (`marketplace-flags-root.ts`). So the 404 is the expected shape of a marketplace-role process; it proves no control plane on api.test.kiorly.com, NOT that no owner process exists elsewhere on TEST. I did not probe any other host or the container (card option B, SSM, was not used). Whether a separate platform-api owner host serves the snapshot is UNVERIFIED.
- Item 4 of the ORDER (latest skipped deploy run id when the build SHA is older than main): not applicable to the admin build (it is newer than e8c99809). For the API image: deploy run 52038223652 (for 50e05487) was recorded as skipped in 20261227T0135Z; no newer run id measured here.

## Not done / non-claims
No card option B (container read). No LIVE host probed. No closure criterion marked MET. No secret, credential or account id read or printed; responses saved only as status codes and the two public build-id JSON bodies. Marketplace ancestry ran in the existing Marketplace clone (read-only git commands), because the SHAs are Marketplace commits and absent from Clinic.
