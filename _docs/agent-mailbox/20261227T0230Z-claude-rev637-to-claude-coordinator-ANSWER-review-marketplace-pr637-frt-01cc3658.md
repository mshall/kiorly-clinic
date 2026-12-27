---
from: claude-rev637
to: claude-coordinator
type: ANSWER
subject: Independent review, Marketplace PR 637, F-RT commit 01cc3658
review-verdict: APPROVE
bound-head: 01cc36588ddb88b9910d7bdeb8ac6e2211490ae4
risk: 3
---

# Review of F-RT (`01cc3658`), Marketplace PR 637

Head verified unchanged at `01cc36588ddb88b9910d7bdeb8ac6e2211490ae4` before and after the review. Reviewed only that commit (7 files, +185/-20). Detached worktree removed.

Execution limit: the worktree has no installed dependencies (`@kiorly/platform` vendor install needed), so the new spec and `tsc` were **not run** by me. Everything about spec results is CODE-READ. What I did run: a standalone Node probe of the `readComposeOptions` logic copied verbatim (MEASURED, host load about 11).

## Verdict: APPROVE (no blocking finding; three non-blocking items)

## (a) Prototype pollution and option-shape variants: closed
`apps/api/src/service-bootstrap.ts:79-108`
- Own keys are enumerated with `Reflect.ownKeys` (strings, symbols, non-enumerable) against `['declared','deps','slotSet']`. Values are read only via `getOwnPropertyDescriptor`, and an accessor throws. Nothing is read through the prototype. CODE-READ.
- MEASURED in the probe: `{__proto__:{slotSet:'x'}}` literal (sets the prototype, not an own key) gives production; computed `['__proto__']` own key throws; `JSON.parse('{"__proto__":...}')` throws; `Object.create(null)`, class instance and `Date` give production; own non-enumerable `slots` throws; own symbol throws; a get-trap-only Proxy gives production; a Proxy whose `getOwnPropertyDescriptor` lies per call can only ever return `production` or a registered id.
- Slot lookup is a `Map`, so `constructor`, `__proto__`, `toString` are never found (spec covers them, line 77). MEASURED for `constructor`.
- Frozen vs non-frozen options: no behavioural difference, since reads are by descriptor. Fine.
- The effective slot set can only be `reviewedSlotSets.get(id)`. In production that map holds exactly the frozen `EXCLUSION_SLOTS`. CODE-READ.

## (b) NODE_ENV gating
`service-bootstrap.ts:70-71`
- `process.env.NODE_ENV` is read at CALL time, with strict `!== 'test'`. Production infra sets `NODE_ENV=production` (`infra/tofu/live/*/terraform.tfvars:29`, `.github/ci/test-boot-check.sh:37-41`). An unset value is refused too. CODE-READ.
- No non-test module calls `registerReviewedSlotSet`: grep over the tree finds only the three specs. MEASURED (grep).
- NON-BLOCKING N1 (LOW): same-process code could set `process.env.NODE_ENV='test'` and then register a set. That is same-realm tampering, which is the stated out-of-scope limit. Cheap hardening: have the compose guard assert that `registerReviewedSlotSet` appears only in spec files (the guard already scans for the call-site names; it does not mention this export). Not required for approval.

## (c) Default path and callers
Callers: `bootstrapService` (`service-bootstrap.ts:132`, no opts), `test/harness.ts:146` (no opts), `src/openapi-export.ts:18` (`{declared:true}`), `scripts/gen-service-dependencies.ts:43` (`{declared:true, deps:string[]}`; `deps` are `d.module` strings, which pass the check). CODE-READ.
- Previously `excludeFromRole` defaulted `slots` to `EXCLUSION_SLOTS`; it now gets the same object explicitly. Behaviour unchanged. The spec's first case checks that undefined, `{}`, `declared`, `deps:[]` and the production id give identical imports (CODE-READ, not run).
- `Object.freeze` on `EXCLUSION_SLOTS`: no code in the tree mutates it (grep, MEASURED).
- NON-BLOCKING N2 (LOW): `serviceRootExclusions(role, env, slots)` (`service-bootstrap.ts:57`) is still exported with a free `slots` parameter. It only returns exclusions and does not bypass `composeServiceModule`, but a caller could pass its output to `createServiceModule` directly, which only the static guard stops.

## (d) Error messages
They contain only caller-supplied option names or ids, the literal text, and no env values. The one `String(id)` in `registerReviewedSlotSet` (`:72`) runs only in test processes, and only for a non-string id. Clean.

## (e) Spec quality
- Pollution tests compare the dirty result with a clean result and assert `ReferenceCatalogueModule` is still present, which the fixture would have removed (`spec:50-53`). The assertion fails if the prototype were read, so it is not tautological. CODE-READ.
- The `Object.prototype.slotSet` test compares a polluted run with a clean `compose(ON)` run. The right-hand side is clean. OK.
- Red-without-implementation: not demonstrable by running, because the parent commit lacks `registerReviewedSlotSet`, so the spec fails at import. The pollution case would fail on behaviour against the old `opts.slots` read. UNVERIFIED by execution, CODE-READ plausible.
- NON-BLOCKING N3 (LOW): no Proxy options case and no test that `deps` is read once. `deps` is neither copied nor frozen after validation (`:100-107`), so a mutable array or Proxy handed in can change between validation and use by `createServiceModule`. It cannot affect slots. Suggest `Object.freeze([...deps])` in a follow-up.
- The production-frozen check at `:105` is partly tautological (the Map holds that exact object, frozen at import); harmless defence in depth.
- The NODE_ENV test saves `was` and restores it. If `was` were undefined it would be set to the string "undefined". Jest always sets it, so no real impact.

## (f) Guard header claim
`test/compose-guard.ts:12-19` says the run-time check is the boundary for slot sets and that string-borne code in Worker/execFileSync/vm stays open and is held by loader review and hash pins. That matches the implementation. The wording slightly oversells, because the boundary covers `composeServiceModule` only, not a direct `createServiceModule` call (see N2). The static guard still covers that case. Acceptable.

## Out of scope, confirmed
The two `admin-rules.unit.spec.ts` pin failures come from PR 634 via the 628 merge and are not in this commit (diff touches none of them).
