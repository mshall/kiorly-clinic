# Passport SCALE_01 re-baseline note (Q-225, 2026-12-28)

Docs only. Full table: `_docs/kiorly-passport-scale/RE_BASELINE_2026-12-28.md`.

- Scope: 29 rows (9 PLANNED, 20 RUNNING) of the 139-row programme.
- Labels: BUILT 3, DEPLOYED 1, FIXTURE_TESTED 12, UNVERIFIED 13.
- Anchors: PR 299, 300, 303, 311, 350 (all MERGED, merge commits in `origin/main`). The 9 PLANNED rows have no PR or SHA.
- Finding: `MANIFEST.json` still shows P08-R005 as RUNNING while PROGRESS_ps-03 records DEPLOYED_TEST (PR 303). The owner should re-run `npm run passport:manifest` when next aggregating.
- Not done: no gate, flag, manifest or status changed; no hosted re-verification; deploy run ids not re-read.
