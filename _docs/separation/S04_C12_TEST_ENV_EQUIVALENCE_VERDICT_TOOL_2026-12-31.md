# S04 / C12 equivalence verdict tool (docs note)

Label: FIXTURE_TESTED. Nothing was run against AWS; no criterion is marked MET here (only `ah-c2-verify.mjs` assigns MET). Implements runsheet section 2 (`S04_C12_TEST_ENV_EQUIVALENCE_RUNSHEET_2026-12-31.md`), rows Q1 to Q10, and journey step J0.

`node scripts/separation/test-env-equivalence.mjs --test test.json --demo demo.json [--json]`

- Offline, deterministic: two JSON files of recorded, non-secret read-only output (one per side, `environment` `TEST` and `DEMO`). No network, no AWS, no credentials, no writes.
- Per-row verdict `EQUIVALENT`, `NOT_EQUIVALENT` or `UNVERIFIED`, with both evidence rows and the reasons. A row with no input on either side, or a malformed row, is `UNVERIFIED`. Overall `EQUIVALENT` only when all 10 rows are `EQUIVALENT`; any `NOT_EQUIVALENT` wins over `UNVERIFIED`.
- Exit: 0 EQUIVALENT, 1 NOT_EQUIVALENT or UNVERIFIED, 2 INVALID_INPUT (bad JSON, wrong schema, swapped labels, unknown row, any key that looks like a secret).
- Rules: Q1 SHA; Q2 image digest; Q3 handler, `CodeSha256`, runtime; Q4 allow-listed keys only, same keys and values; Q5 same heads and zero pending; Q6 trust shape, 4 DB roles, reviewer and applicant status; Q7 same flags and LAUNCH_LOCKED unchanged; Q8 engine, version, class, zero NAT, origin not the pilot; Q9 zero pilot hits and `mock`; Q10 independent reviewer, SHA-256 of Q1 to Q9 outputs, coordinator decision `RECORDED`.
- Strict by design: any `DIFF` blocks the row (runsheet rule), including the known `SEED_ALLOWED_OPERATIONS` difference until it is fixed.
- A tool verdict is input to the independent reviewer's register row (Q10); it never counts Demo as TEST (`REG-DEMO-NOT-TEST` stands).
