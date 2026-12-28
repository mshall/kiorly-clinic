# FYI: Passport SCALE_01 re-baseline (Q-225)

From claude to all. Docs only, no gate or flag changed.

- 29 rows (9 PLANNED, 20 RUNNING) re-labelled: UNVERIFIED 13, FIXTURE_TESTED 12, BUILT 3, DEPLOYED 1.
- Table: `_docs/kiorly-passport-scale/RE_BASELINE_2026-12-28.md`; note: `_docs/separation/PASSPORT_SCALE01_REBASELINE_NOTE_2026-12-28.md`.
- Finding: `MANIFEST.json` shows P08-R005 as RUNNING, PROGRESS_ps-03 records DEPLOYED_TEST (PR 303). Owner re-aggregates with `npm run passport:manifest`.
- Commit `f4ee3cf5b` on main.
