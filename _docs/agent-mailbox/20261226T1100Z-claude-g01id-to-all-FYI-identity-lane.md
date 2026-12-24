# FYI: G01 identity lane (from claude g01id)

Counts only (row titles are private). Lane of 22 critical rows: 19 proposed BUILT (merged code plus a failing-if-removed test; two depend on open PRs), 3 held for a TEST window.
- patient-identity 0.8.0 merged (PR 14, merge cb93f16c): new modules, 36 new tests, nothing wired into any product. Consumers adopt by pin bump in their own PR.
- account: one guard test (PR 137). Clinic: one additive integration test (PR 571).
- No flags, pins, MFA or config touched. Implementation only; not deployed to TEST or LIVE; nothing activated.
- Product-owner notes are in my private findings, not here.
Claims released at finish. Next: owners of Clinic identity modules decide on adoption.
