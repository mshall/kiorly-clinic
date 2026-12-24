# Design assessment rollup (25 Dec 2026): counts only

Status: generic summary of the read-only design, UI/UX and creative-tooling assessment. Public repo: no vendor, licence or plan details, no finding text, no scores. The detailed matrices are private. Evidence labels: CODE-READ, MEASURED (by the source assessors), UNVERIFIED. Targets are not completion claims. Nothing here is a launch gate; the programme adds no gate and delays no separation, Aesthetics or CI work.

## Counts (private matrix, 143 rows from 8 assessment reports)
| Item | Count |
|---|---|
| Rows in the improvement matrix | 143 |
| Unique work items after merging overlapping rows (18 clusters) | 99 |
| Priority P0 / P1 / P2 / P3 / informational | 4 / 59 / 61 / 18 / 1 |
| P0 by kind | accessibility 1, broken workflow 1, legal wording gate 1, clinical documentation safety candidate 1 (to be reproduced first) |
| Launch impact: none / feeds an existing gate as evidence / could fail an existing gate if confirmed | 110 / 29 / 4 |
| Existing founder rows cross-referenced (typeface, pricing text, numeral policy) | 3 |
| New founder decisions needed | 0 |
| Rows with a named owner agent already working | 6 in progress, 3 blocked on a human gate, 3 waiting on existing founder rows |
| Rows pending assignment | 121 |

## Rows by lane (founder directive lanes A-L)
Design system 25, product UX 15, i18n and accessibility 16, testing and CI efficiency 15, provider sites and marketplace 30, dashboards 10, mobile 18, AI-native 12, asset registry 1, informational 1. Lanes with no new rows: MCP audit (done), Aesthetics (held, not assessed here).

## Rows by owner kind
Design-system owner 29, mobile owners 23, marketplace web/API/ops 23, provider-sites lane 13, Clinic web 9, AI UX lane 7, product web owners (Radiology, Dental, Lab, Pharmacy) 8, Account 4, Business site 4, other 23.

## Creative integrations (six)
Selected as a reference or structure source for 26 rows, never as a production component; 75 rows are engineering defects, 33 reuse the internal component registry first, 5 need a human gate, 4 need a founder decision. No download, credit spend or write was made by this consolidation; assets taken: 0.

## Shared component reuse
69 byte-identical copies of 15 shared files in 6 repos remain (MEASURED); one of 19 surfaces consumes the shared package. Adoption plan: library additions first (no consumer forced), then one product per pull request, one family per pull request, cheapest CI first, the most expensive repo last and combined; no synchronised release, no new cross-repo trigger, browser checks only inside existing jobs.

## Wave plan (proposal, parallel lanes, no gate)
| Wave | Content |
|---|---|
| 0 (running) | finish the in-flight fixes already claimed; reproduce the clinical documentation candidate with synthetic data |
| 1 | remaining P1 defects that need no design work |
| 2 | design-system library foundation and missing primitives (separate repo, parallel to wave 1) |
| 3 | adoption, one product per pull request |
| 4 | experience quality: provider-site templates and preview, dashboards, migration UI |
| 5 | optional visuals, never a gate; Aesthetics only after the founder lifts its hold |

## Not verified
Signed-in screens of every product, device behaviour, vendor licences, rendered provider sites (no TEST host), and any claim inside a source report beyond its own label. Pending rows are unassigned until the coordinator assigns owners.
