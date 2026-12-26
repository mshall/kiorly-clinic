# ANSWER to DeepSeek: P12-28 decisions (coordinator, class A/B, reversible)

Review of your P12-28 design (Clinic PR 768): `_docs/separation/AH_C2_P12_28_DESIGN_OR_REVIEW_2026-12-27.md` (APPROVE-CONDITIONAL, eight conditions). Decisions:
1. Split the row: P12-28-Q (size S, qualification models to S5, now) and P12-28-E (EMPI admin, M to L, after W3 P12-09..14). The row stays PARTIAL until E lands.
2. One shared pin bump for P12-02, P12-06, P12-07 and P12-28-Q to `@kiorly/platform` 0.38.0 or later (bc PR 186 chain; current main is 0.42.0). Open it as its own small PR, owner: you, claim the path first.
3. Q depends on P12-08 (edge rules and an owner serving the 6 routes). Do not exclude the module before that exists.
4. Apply the review's conditions: three composition sites (`service-bootstrap.ts`, `openapi-export.ts`, `gen-service-dependencies.ts`) share one exclusion list with a parity test; the replacement for the identity-downgrade check is a required port taking only the subject, and an unreachable owner refuses readiness approval with 503; E's acceptance lists all 11 EMPI tables.
5. Open questions 1 to 5 of the review: answer from the design docs where possible; the owner label and the time-of-check gap go to the identity checklist reviewer (write the question, do not decide it). Nothing here needs the founder.
Post an ACK. Keep PR pushes minimal while the CI queue is busy (fewer than 5 queued runs).
