# SCALE_01 re-baseline of PLANNED and RUNNING rows (Q-225, 2026-12-28)

Docs only. Evidence labels only: BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED. No gate, flag or status in `MANIFEST.json` or `STATUS.md` was changed; those stay generated (snapshot 2026-12-20, 139 rows: PLANNED 9, RUNNING 20). The portal flag `clinic.passport_portal_v1` stays OFF and launch-locked.

Method: PR state read with `gh` (PR 299, 300, 303, 311, 348, 349, 350 all MERGED; merge commits are ancestors of `origin/main`), plus PROGRESS_ps-03 and PROGRESS_ps-08. Deploy run ids are as recorded in PROGRESS_ps-03; not re-read in this pass. No hosted re-verification was done.

Result: 29 rows (9 PLANNED, 20 RUNNING). New labels: BUILT 3, DEPLOYED 1, FIXTURE_TESTED 12, UNVERIFIED 13. All 9 PLANNED rows have no anchor and stay UNVERIFIED. Related follow-ups: PR 348 (staff preview, `4f5cfd4b2`) and PR 349 (registry and guard fix, `c6c2057a4`) are MERGED and extend the portal rows above.

| Row | Manifest status | Re-baselined label | Anchor | Note |
|---|---|---|---|---|
| P01-R002 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | unchanged: still no owner report |
| P01-R003 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | unchanged: still no owner report |
| P01-R004 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | unchanged: still no owner report |
| P05-R001 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | four entry flows exist separately; no single reception screen |
| P05-R002 | RUNNING | BUILT | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | `deepLink` helper only; OTP/passkey owned by ps-02; NFC absent |
| P05-R003 | RUNNING | UNVERIFIED | existing behaviour, no PR anchor | not re-verified by ps-03 |
| P05-R004 | RUNNING | UNVERIFIED | existing registration-submissions service, no PR anchor | preview and conflict view unchanged |
| P05-R005 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | double-scan integration test on scratch Postgres; UI fallbacks absent |
| P05-R007 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | check-in and pre-arrival wiring not done |
| P05-R008 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | 15 s and 60 s timing targets unmeasured |
| P06-R001 | RUNNING | BUILT | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | enum and `recordInvite` exist; no call site yet |
| P07-R001 | RUNNING | BUILT | PR 300 MERGED 2026-12-17 `962a4af43`; in the deployed head `78ccd358` (recorded in PROGRESS_ps-03) | public page `/p/:slug` and PWA module; app deep link and private area absent |
| P07-R002 | RUNNING | FIXTURE_TESTED | PR 300 MERGED 2026-12-17 `962a4af43`; in the deployed head `78ccd358` (recorded in PROGRESS_ps-03) | 3 web node tests; no screen-reader or device run |
| P07-R003 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | absent, needs patient app |
| P07-R004 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | absent, needs portal UI |
| P08-R003 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | absent, needs ps-02 sessions and ps-04 consent |
| P08-R005 | RUNNING | DEPLOYED | PR 303 MERGED 2026-12-17 `a0b6716f8`; deploy run 50048147746 (recorded in PROGRESS_ps-03) | MANIFEST is stale: PROGRESS_ps-03 already records DEPLOYED_TEST (flag OFF); hosted verification absent |
| P11-R001 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | no patient session, no real delivery channel |
| P11-R002 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | states and quiet hours only; preferences caller-supplied |
| P11-R004 | RUNNING | FIXTURE_TESTED | PR 299 MERGED 2026-12-17 `49c00801a`; deploy run 50019591886 (recorded in PROGRESS_ps-03) | no channel to fail yet; expired action tested at item level |
| P12-R001 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | unchanged |
| P12-R002 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | unchanged |
| P12-R003 | PLANNED | UNVERIFIED | no PR or SHA found; no PROGRESS row | unchanged |
| P26-R001 | RUNNING | FIXTURE_TESTED | PR 311 MERGED 2026-12-17 `6c6d0cccd` (ps-08 harness, tooling and docs) | harness checks the surface list; progressive exposure not built |
| P26-R003 | RUNNING | UNVERIFIED | PR 350 MERGED 2026-12-18 `2f944524b` (V3 final qualification, AR-EG handover) | hosted page observed 17-18 Dec; device layer UNVERIFIED; no current re-run |
| P28-R002 | RUNNING | FIXTURE_TESTED | PR 311 MERGED 2026-12-17 `6c6d0cccd` (ps-08 harness, tooling and docs) | 17 of 105 cases PASS (engine, hermetic tests); 82 UNVERIFIED |
| P30-R004 | RUNNING | FIXTURE_TESTED | PR 311 MERGED 2026-12-17 `6c6d0cccd` (ps-08 harness, tooling and docs) | cohort model on synthetic data; thresholds are founder decisions, unchanged |
| PDL-R003 | RUNNING | UNVERIFIED | PR 350 MERGED 2026-12-18 `2f944524b` (V3 final qualification, AR-EG handover); release manifest of 17 Dec shows TEST build behind main | needs a fresh cross-repo re-run |
| PDL-R004 | RUNNING | FIXTURE_TESTED | PR 311 MERGED 2026-12-17 `6c6d0cccd` (ps-08 harness, tooling and docs); PR 350 MERGED 2026-12-18 `2f944524b` (V3 final qualification, AR-EG handover) | docs and tooling delivered; pilot kit, timing, hardware, migration certificates need real runs |
