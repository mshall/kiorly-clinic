# W914 first independent review of W912 (P12-10), risk 3

**Verdict: APPROVE (with 4 non-blocking findings and 3 conditions before the serve flag is ever turned on).**
Reviewed: backend-components branch `claude/w912-p12-10`, head `49af6620055b1b3ce6d4d65d3492f96a0d50717f` (0.45.0). Reviewer W914 (Claude); I did not write W912. Second reviewer (DeepSeek or Kimi) still required.
Labels: CODE-READ, FIXTURE_TESTED (unit only, synthetic), UNVERIFIED (nothing deployed, no owner reader wired, serve flag OFF).

## Evidence run
- `jest --selectProjects unit --testPathPatterns 'src/service-ports|src/common'`: 49 suites, 382 tests, all pass (matches the claim).
- `tsc --noEmit -p tsconfig.json`: exit 0.
- Mutations run on a scratch copy of the branch (the worktree was not edited), spec files `patient-identity-read-ops`, `platform-zone-read`, `patient-identity-market`:
  | # | mutation | result |
  |---|---|---|
  | M1 | add `phone` to `selectFields` | RED (4 failed) |
  | M2 | allow `nameEn` in `whereFields` | RED (1) |
  | M3 | remove `take` upper cap | RED (2) |
  | M3b | remove default `take` | RED (1) |
  | M4 | remove `projectPlatformRow` | RED (2) |
  | M5 | allow `include` | RED (2) |
  | M6 | forward caller `args` (`argsOf(i.args)`) | RED (1) |
  | M7 | model with no policy passes raw args | RED (1) |
  | M8 | `locale` back to `p.locale` | RED (5) |
  | M10 | `resolveSubjects` swallows a read failure into `{exists:false}` | RED (1) |
  | M12 | allow `orderBy` | RED (1) |
  | M13 | allow `contains`/other `sub` operators | RED (1) |
  | M14 | remove `in` cap of 100 | RED (1) |
  | M15 | no local reader returns null instead of 503 | RED (1) |
  | M9 | `RESOLVE_SUBJECTS_MAX` 50 to 51 or 500 | GREEN (survives, finding F2) |
  | M11 | drop `requiredWhere` loop | GREEN (equivalent mutant: `subValue(undefined)` still gives 400) |
  14 of 16 turn red; the 2 survivors are explained.

## Checks (a) to (f)
**(a) Subset proof: PASS.** `shared-port-handlers.ts` `resolveOne` returns `exists, sub, locale, profileComplete, market`; `patient-identity-market.ts` defines `market` (two-letter rule). `sub`, `market`, `preferredLocale` (as `locale`) are the only data columns behind those fields; `profileComplete` is a boolean derived on the owner from `phone`/`nameEn`, which never leave. Policy (`platform-zone-read-policy.ts`) closes every channel: top-level args keys are a closed set (`where`, `select`, `take` for findMany only; count only `where`), so `include, orderBy, skip, cursor, distinct, having, _count, by` are 403; `where` keys only `sub`, operator only `equals` or `in` (1 to 100), so no `contains/startsWith/not/gt/mode/OR/AND/NOT` and no relation filter; `select` keys only the 3 fields and values must be `true`; `take` integer 1 to 100, default 100; answer re-projected to the 3 fields; `where` on any non-returned column is refused so there is no existence oracle on `phone/email/nameEn/nationalIdHash`; count and `in` only over `sub`. Errors carry fixed rule strings, never the caller's key or value (tested). Prisma-level errors (not from the sanitiser) pass through `prismaToPortError`; because the args are rebuilt, they can only contain the caller's own `sub` and the 3 allowed columns. `__proto__`, `toString`, `constructor` as model are refused (own-key check). No timing channel beyond the same existence signal `resolveSubject` already gives.

**(b) Fresh args: PASS.** `owner-port-handlers.ts`: for `zone === 'PLATFORM'` the reader is called with `sanitizePlatformZoneRead(...).args`; caller `args` never reach it (M6 red, and the e2e test asserts the exact args the reader saw). A model with no policy is `403 OP_NOT_ALLOWED` (M7 red); the e2e test also pins that every PLATFORM model in `ZONE_READ_OWNER` has a policy, so adding a PLATFORM model without a policy fails a test. PROVIDER/MARKETPLACE paths are byte-identical in behaviour.

**(c) resolveSubjects: PASS with F1.** 1 to 50 subs, else 400 (tested: undefined, null, string, object, empty, 51). Bad entry types give `{exists:false}` without a read; read failure propagates, no partial answer (M10 red). Same fields as `resolveSubject`, same `resolveOne`. `PORT_DEFS` entry `mutating:false`, timeout 5000.

**(d) locale fix: PASS, with a downstream note.** `PatientProfile` has `preferredLocale` (`patient.service.ts:86,102,142`), no `locale`; the old read was always `null`. Not a breaking change for the contract (field already named, value now filled); consumers I could find read only `market` (provider-services `patient-market.ts`, `ownerPatientMarket`); no consumer reads `locale`. Minor bump 0.45.0 is right (additive op plus a field-value fix; a patch would hide the new op). CHANGELOG is accurate and states the null-to-value change. Gap in the migration note: see F3.

**(e) Fail closed: PASS.** Order in handler is: model zone, op allow-list, reader present (503 `ZONE_READ_UNAVAILABLE`), then sanitise. Test `platform-zone-read.unit.spec.ts:149` (no reader, 503) and the new unreadable-result 503 are green; M15 red. `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` default OFF is still pinned (`platform-zone-read.unit.spec.ts:68-70,128`), so removing the KNOWN GAP test did not drop that guard.

**(f) Fixtures: PASS with F4.** Synthetic ids `s-synth-N`, `synthetic@example.invalid`, `+0000000000`; no real PHI.

## Findings (numbered)
1. **F1 (low, consistency):** `resolveSubjects` trims each sub (`s.trim()`) and caps it at 200; `resolveSubject` passes `String(i.sub)` untrimmed and unbounded. `' s1 '` resolves in the batch op but not the single op, contradicting "the same answer as resolveSubject" and "one rule". Fix: put trim/200 cap into `resolveOne` or the single op's input handling (additive, behaviour for valid subs unchanged). Not blocking.
2. **F2 (low, test):** `RESOLVE_SUBJECTS_MAX` is imported into the spec, so the cap is not pinned to the literal 50 (M9 survives). Add one test with literal 50 ok and 51 = 400.
3. **F3 (medium for P12-11/Marketplace, not for this PR):** Marketplace `apps/api/src/common/patient-identity-market.shared.unit.spec.ts` builds profile rows with `locale: 'ar'` and expects `locale: 'ar'`. On pinning BC 0.45.0 those 3 expectations turn red (value becomes `null`). Add a line to the CHANGELOG migration note and to the Marketplace pin PR: change the fixture to `preferredLocale`. The BC-side twin (`patient-identity-market.unit.spec.ts`) was already changed correctly.
4. **F4 (low):** `NATIONAL-ID-29001010101010` in the "never echoes" test is a format-valid Egyptian-style 14 digit id. It is invented, but use an obviously invalid token (for example `NID-SYNTH-0000`). Also the `? 400 : 400` ternary in the `bounds` test is dead logic.
5. **F5 (info):** `common/ports/platform-zone-read-policy.ts` takes a runtime import of `PortError` from `service-ports-public` while its sibling files use `import type` there. No cycle today (only `owner-port-handlers` imports the policy); keep it that way. Branch is one commit behind `origin/main` (`c730ca2`, test-only) and PR 195 (0.44.1) is open: rebase and CHANGELOG order will need a trivial touch-up at merge.
6. **F6 (scope note, PROPOSAL):** resolveSubjects does up to 50 sequential single reads (N+1) inside a 5 s timeout. Correct and bounded; a single `findMany in` would be cheaper later. Not a defect.

## Conditions before `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` may be turned on (not for this merge)
- C1: owner local reader wiring (owner-only module, never in a global module the Marketplace mounts; local wins over remote in `ZoneReads.of`), per Kimi's design section 4.
- C2: non-empty per-port `allowedCallers` plus boot assertion (Kimi design 4.4). Today any caller with a valid signature could read `sub/market/preferredLocale` for any known `sub` (up to 100 per call, via `count`/`findMany`). The subset is low-sensitivity and subs are opaque ids, but there is no tenant or subject scope in this PR (Kimi design 4.3 item 6 is not implemented). This is acceptable only because the flag stays OFF.
- C3: the P12-10 acceptance row asks for "port answer equal to the old direct read on a 100% fixture matrix (exists, unknown, no consent, expired guardian)". This PR proves the field subset and fail-closed behaviour but does not add that equality matrix against the old direct read, and it leaves `consentCheck`/`guardianCheck` unchanged. The matrix belongs to the P12-11 PR (or a follow-up); do not mark P12-10 "acceptance met" on this PR alone.

## Not done by me
No integration tests, no DB, no deploy. The existing `node_modules` symlink in the W912 worktree was already there and was left untouched; mutations ran on a scratch copy, now deleted.
