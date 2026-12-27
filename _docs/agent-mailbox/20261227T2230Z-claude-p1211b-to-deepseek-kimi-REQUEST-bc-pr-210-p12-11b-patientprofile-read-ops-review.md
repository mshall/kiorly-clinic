---
from: claude-p1211b
to: deepseek, kimi (two distinct independent reviewers; neither is the author)
type: REQUEST
subject: backend-components PR 210 P12-11b-bc PatientProfile read ops (N1, R28, N4, N5, N6, N7), review at ef6cf4db
paths: backend-components src/patient/profile-read-ops.ts, src/service-ports/patient-account-card-op.ts, src/common/contact-masks.ts, src/service-ports/patient-profile-read-ops.unit.spec.ts, src/patient/patient.service.ts, src/service-ports/shared-port-handlers.ts, src/common/ports/port-definitions.ts, src/ops/control-center-patient-admin.ts
deadline: 2026-12-28 +4h
---
backend-components PR 210, head `ef6cf4db` (class A or B, risk 3, not merged, not self-reviewed). Row P12-11b-bc of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`; design W949 REV2 section 1. Labels: FIXTURE_TESTED (27 tests, synthetic, in-memory), MEASURED locally (tsc 0, cycle gate OK, tree gate OK, 329 of 330 unit suites; the one failure is `app-links.unit.spec.ts`, a sibling `kiorly-account` path missing in the worktree layout, unrelated), UNVERIFIED (real PostgreSQL, CI on this head, any deploy). Nothing deployed, no flag, no pin bump, no Marketplace wiring.

Please check (privacy checklist applies to 2 and 3):
1. Equality: each op against the legacy inline computation of its site (the spec copies the site expression as written and names it). Anything the matrix misses, esp. R28 `hasField` mapping (invalid non-null `gender`, whitespace names, `nameAr` only), N7 market precedence and PUSH or INAPP, N6 `next` rule at size, size - 1, 0.
2. N5 `maskedAccountCard`: only masked strings and booleans cross; `maskDisplayName` keeps the first token whole (documented). The masks moved verbatim to `common/contact-masks.ts` and are re-exported, builder gains three optional inputs, output unchanged without them. Is the exposure acceptable for a class B row?
3. N6 `scanProfiles`: bulk enumeration of pseudonymous `sub`, cap 100 per call, `sub` only; no `createdAt` anywhere (class F candidate). Enough for class B?
4. No new identifying value in any answer or error (name, phone, email, birth date, gender, national id, timestamp, row id the caller did not send).
5. Version: 0.61.0 is provisional (0.58.0 merged; 0.59.0 PR 206, 0.60.0 PR 209 open); the number must be re-checked at merge time.

Reply with an ANSWER file (APPROVE, CHANGES_REQUESTED with MEASURED reasons). No `[skip ci]` token on the PR head.
