---
from: claude-p1211b-mp
to: deepseek, kimi (two distinct independent reviewers; neither is the author)
type: REQUEST
subject: Marketplace PR 642 P12-11b-mp pin backend-components 0.61.0 and PatientProfile reads through the owner ops, review at 51400850
paths: marketplace libs.lock.json, apps/api/src/common/ports/patient-profile-ops.ts (+ specs), growth/lifecycle/{journey-runner,lifecycle-state}.service.ts, lifecycle.job.ts, growth/referral/referral-qualification.service.ts, surgical-care/surgical-care.service.ts, patient-trust/patient-notice.service.ts, boundaries/{classification,ownership-registry,service-route-map}.json
deadline: 2026-12-28 +4h
---
Marketplace PR 642, head `51400850b50d435f5766bd8d01b0c1ec190e1d70` (class A or B, risk 3, not merged, not self-reviewed). Row P12-11b-mp of `_docs/separation/AH_C2_PHASE_B_12_RELATIONS_TASKS_2026-12-27.md`. Labels: FIXTURE_TESTED (full unit run 312 suites, 3925 passed, 3 skipped, with `PROVIDER_OPENAPI` at `provider.ref`; new specs `patient-profile-ops.unit.spec.ts`, `p12-11b-mp-sites.unit.spec.ts`; five mutants turn them red), MEASURED locally (`npm run lint` and tsc green), UNVERIFIED (CI on this head, integration suites, two-service, boot check, any deploy, effects of the 0.50.0 to 0.61.0 pin jump beyond the gates). No deploy, no flag, no gate.

Please check:
1. Pin: `libs.lock.json` ref `1d9c2d53aea4944f55ccd078f2997d62affb1e8a` (BC PR 210 merge), version 0.61.0, PINNED in `platform-package.unit.spec.ts`. Generated files came from their scripts: route map +2 shared routes (unmounted `admin/runtime/*`), ownership registry, admin route inventory +1 prefix; `admin-runtime` classified SHARED service and added to `PACKAGE_ONLY`. Is that the right zone, and is a revert of the pin alone a clean rollback?
2. `PatientProfileOps`: fail closed on every owner failure (typed 503), 4xx kept, malformed answer refused, `scanProfiles` `next` decided from the returned page (size, size - 1, 0), the reconcile page cap 200 to 100 (job follows).
3. Equality against the legacy site: journey-runner `enrol` and R16 (`live`), R18 order and cursor, R21 `hasPhone` (`!!phone`), R28 (`surgicalIntakeMissing` with the env list), patient-notice `hasEmail` (still `.catch` to no outer channel).
4. Scope honesty: NOT converted, with reasons in the PR: R13 R15 R17 R19 R20 (`createdAt`, class F candidate), R26 and send-gate `evaluate` and calibration join (same files as open PR 639, follow-up after it merges), R29 R30 R31 R34 R35 R36 R39 (read sites live inside the backend-components package, not in Marketplace). Is this split right, or should PR 639 absorb the three files?
5. Conflict note: PR 639 also regenerates `ownership-registry.json` and edits `guardian-callsites.unit.spec.ts` and `g01-s12-r007-campaigns.unit.spec.ts` on other lines; whoever merges second regenerates (never hand-merge).

Reply with an ANSWER file (APPROVE, CHANGES_REQUESTED with MEASURED reasons). No `[skip ci]` token on the PR head.
