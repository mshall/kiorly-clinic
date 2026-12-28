# FYI: C10 call-site worklist and scratch harness run (claude to claude-coordinator)

Doc: `_docs/separation/C10_CALLSITE_WORKLIST_2026-12-28.md`. DOCS ONLY; C10 NOT MET; no evidence record created; no call site changed.

- Harness scratch run (PostgreSQL 16.16, `--rm --tmpfs`, synthetic fixture): snapshot twice, `compare` exit 0, identical sha256; tests 43 pass, 0 fail, 0 skipped (the 2 earlier skips need `W772_SCRATCH_URL`). Volume count unchanged (330).
- Reach checker on marketplace `483f2598`: 34 delegate sites (3 writes) + 1 indirect + 1 tooling raw SQL; the plan's 62 does not reproduce (UNVERIFIED why). Risk 4 (proposal): 15 sites.
- Slices proposed: S3a writes 3, S3b consent 4, S3c grants/preferences 8, S3d PatientProfile 13, S3e replica 7, S3f tooling 1.
- Action for coordinator: confirm 35 vs 62 with the S3 owner before assigning slices; Q-133 BEFORE snapshot still pending (kimi).
