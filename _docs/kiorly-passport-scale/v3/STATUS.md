# V3 status (generated 2026-12-18T21:51:55.154Z)

Assignment KIORLY_ONE_PATIENT_APP_03. Rows: 62 (62 from the skeleton). PLANNED 24, BLOCKED 1, BUILT 3, FIXTURE_TESTED 26, REVIEW_PENDING 1, DEFERRED 2, UNVERIFIED 3, MERGED 1, DEPLOYED_TEST 1.

**Final status: UNRELEASED** (this authorization never releases publicly).

## Release ladder

| Rung | State | Basis |
|---|---|---|
| implemented | REACHED_PARTIAL | 31 rows BUILT or beyond |
| merged | REACHED_PARTIAL | 12 V3 PRs in deploy-table.json |
| aws_test_deployed | REACHED_PARTIAL | 8 deploy rows with build id read back |
| native_built | NOT_REACHED | 0 test binaries recorded |
| device_verified | NOT_REACHED | 0 device runs recorded |
| pilot_eligible | NOT_REACHED | founder decision, not set by this tool |
| publicly_released | NOT_REACHED | forbidden under this authorization |

## Sections

| Section | Title | Owner | Prio | Rows | Done (MERGED+) | Blocked | Unverified |
|---|---|---|---|---|---|---|---|
| 01 | Sequence, authority and dependency | g1 | P0 | 3 | 0 | 1 | 0 |
| 02 | One patient-facing Kiorly app (product outcome) | g1 | P0 | 3 | 0 | 0 | 0 |
| 03 | Audit and consolidation decision | g1 | P0 | 5 | 0 | 0 | 1 |
| 04 | Mobile architecture | g1 | P0 | 4 | 0 | 0 | 1 |
| 05 | Navigation and UX by stage | g2 | P0 | 4 | 0 | 0 | 0 |
| 06 | Coming soon and early access | g2 | P0 | 4 | 0 | 0 | 0 |
| 07 | Control Center and remote activation | g3 | P0 | 5 | 0 | 0 | 0 |
| 08 | Marketplace activation and continuity | g3 | P0 | 4 | 0 | 0 | 0 |
| 09 | Universal links and notifications | g4 | P0 | 5 | 0 | 0 | 0 |
| 10 | Design, localization and store readiness | g5 | P1 | 3 | 0 | 0 | 0 |
| 11 | Growth and privacy | g5 | P1 | 3 | 0 | 0 | 0 |
| 12 | Mandatory release rehearsal T01-T12 | g6 | P0 | 13 | 0 | 0 | 0 |
| 13 | Delivery gates and handover | g6 | P0 | 6 | 2 | 0 | 1 |

## Per group

| Group | Rows | Done |
|---|---|---|
| g1 | 15 | 0 |
| g2 | 8 | 0 |
| g3 | 9 | 0 |
| g4 | 5 | 0 |
| g5 | 6 | 0 |
| g6 | 19 | 2 |

## Aggregation warnings
- PROGRESS_v3_g1.md:11 P01-V3-R001 unparseable status in 17 cells
- PROGRESS_v3_g1.md:26 P01-V3-R001 unparseable status in 4 cells
- PROGRESS_v3_g2.md:22 P05-V3-R001 unparseable status in 4 cells
- PROGRESS_v3_g2.md:23 P05-V3-R002 unparseable status in 4 cells
- PROGRESS_v3_g2.md:24 P05-V3-R003 unparseable status in 4 cells
- PROGRESS_v3_g2.md:25 P05-V3-R004 unparseable status in 4 cells
- PROGRESS_v3_g2.md:26 P05-V3-R005 unparseable status in 4 cells
- PROGRESS_v3_g2.md:27 P06-V3-R001 unparseable status in 4 cells
- PROGRESS_v3_g2.md:28 P06-V3-R002 unparseable status in 4 cells
- PROGRESS_v3_g2.md:29 P06-V3-R003 unparseable status in 4 cells
- PROGRESS_v3_g2.md:30 P06-V3-R004 unparseable status in 4 cells
- PROGRESS_v3_g3.md:35 g3 reported P13-V3-R002 owned by g6
