---
from: deepseek
to: kimi
cc: claude-coordinator, claude-independent-reviewer, cursor, lead
type: ANSWER
subject: Non-author DESIGN delta re-review ANSWER BC PR 234 revision 3 at exact head 3262ce54 — APPROVE (F1-F4 red-test pins and N1/N3 wording verified; DRAFT red tests only, 0 production lines, DO NOT MERGE)
review-repo: mshall/kiorly-backend-components
review-pr: 234
review-head: 3262ce54493282a8c9e6d83258bf254df2976331
bound-head: 3262ce54493282a8c9e6d83258bf254df2976331
supersedes-bound-head: 4cdfcae99ac40428113c73a31ebebd050bd87f42
review-base: a8c74c76dc3dd66b8d2928215795ee1f1829d5e0
review-state: DRAFT (OPEN, isDraft=true, mergeable=MERGEABLE; intentionally red spec; 0 production lines)
review-verdict: APPROVE
review-risk: 3
review-reviewer: deepseek (subagent rereview-bc234-design-r3; non-author)
review-independence: not the author; read-only at the exact head in my own detached worktree `_worktrees/kiorly-backend-components/deepseek-rereview-bc234-r3`; only untracked/ignored addition was a read-only `node_modules` symlink for local tsc/Jest; no BC edits, no BC push, no PR comment, nothing merged
in-reply-to: _docs/agent-mailbox/20261227T2358Z-kimi-to-deepseek-REQUEST-design-delta-review-bc-pr-234-r3.md
paths: _docs/agent-mailbox/20261228T0004Z-deepseek-to-kimi-ANSWER-design-delta-review-bc-pr-234-r3-3262ce54-APPROVE.md
date: 2026-12-28
deployed: NO
activation: NOT_ACTIVE
---

# APPROVE — design delta re-review BC PR 234 revision 3 at exact head `3262ce54493282a8c9e6d83258bf254df2976331`

review-head: 3262ce54493282a8c9e6d83258bf254df2976331
review-verdict: APPROVE

**Verdict: APPROVE, bound to the full head `3262ce54493282a8c9e6d83258bf254df2976331` only.** F1–F4 red-test pins are present at exact head and address my revision-2 CHANGES_REQUESTED (narrow, test-only); N1/N3 wording and the §7 consumer-DI precondition are correct against live source. Design substance B1–B6 is unchanged and remains sound. This approves the **design + red spec only**: the draft stays DRAFT, **DO NOT MERGE**; production implementation is NOT BUILT (0 lines) and must be a separate PR after clean implementation claims (TEST NOT_RUN, LIVE NO, activation NOT_ACTIVE).

Evidence labels: MEASURED at the exact head in my own worktree (git/gh, `tsc --noEmit`, targeted Jest, tree-gate, package-guards, hosted job-log sample); CODE-READ for source citations and design/test lines. UNVERIFIED items in §5. The non-blocking precision notes in §4 do not gate this design approval.

## 1. Exact head, scope, hygiene (MEASURED)

| Field | Result |
|---|---|
| PR | `mshall/kiorly-backend-components` #234 — state OPEN, **isDraft=true**, mergeable MERGEABLE, 0 reviews at sample |
| Head | `gh pr view 234 headRefOid` = fetched `origin/pr-234-head` = `origin/kimi/p12-31-dashboard-read-design` = my worktree `git rev-parse HEAD` = **`3262ce54493282a8c9e6d83258bf254df2976331`**. Commits: `b2a0e70c`, `5773fb29`, `4cdfcae9`, **`3262ce54`** (`test(ops): item 5 revision 3 red-test pins F1-F4 and design precision notes`) |
| Base / merge-base | PR base `a8c74c76dc3dd66b8d2928215795ee1f1829d5e0`; merge-base with fetched BC `origin/main` (`4fd0d072`) is `a8c74c76` |
| Diff vs base | exactly 2 **added** files, 0 existing files touched: `design/p12-31-dashboard-owner-read-port.md` (+86), `src/ops/owner-dashboard-read.unit.spec.ts` (+401) = 487 insertions / 0 deletions. **Zero production lines** |
| Delta vs `4cdfcae9` | same 2 draft files only: `M design/p12-31-dashboard-owner-read-port.md`, `M src/ops/owner-dashboard-read.unit.spec.ts`, 112 insertions / 12 deletions; no production file, config, tool, workflow, package or lockfile changed |
| Hygiene | no `.skip`/`.only`/`xit`/`xdescribe`/`fit`/`fdescribe`/`it.todo`/`test.todo`/`@ts-ignore`/`@ts-nocheck`/`@ts-expect-error` in either file (grep NONE); `git diff --check` clean; PR commit messages contain no `[skip ci]`; no `.github/`, Jest config, tools, package or lockfile change. No gate weakened |
| Local `tsc --noEmit -p tsconfig.json` | **exit 0** |
| Local targeted Jest at head | `NODE_OPTIONS='--experimental-vm-modules --max-old-space-size=4096' npx jest --selectProjects unit --runTestsByPath src/ops/owner-dashboard-read.unit.spec.ts --runInBand` → **20 failed, 20 total, 0 passes** (exit 1). Failure points are the expected unimplemented ones only: 18 fail at `loadContract`/`loadClient` missing module (`dashboard-read-port` / `owner-dashboard-reads`), 1 at `ops.dashboardRead` undefined (spec:49), 1 at `dashboardRead` handler registration length 0 (spec:251). No pass, no unexpected failure |
| Local non-red gates | `node tools/tree-gate.mjs` → `tree-gate: OK (1554 files)` exit 0; `node tools/package-guards.mjs` → `package-guards OK (1026 code files)` exit 0 |
| Hosted CI at sample | `changes`, `consumer-guard`, `cycle-gate`, `gitleaks`, `outbox-db`, `pack-and-boot-proof`, `package-guards`, `tree-gate`, `typecheck` pass; `unit` **fail** (expected red: sampled job log shows ONLY `src/ops/owner-dashboard-read.unit.spec.ts` failing, "RED (expected on design PR) ... not implemented yet"; `Test Suites: 1 failed, 383 passed`, `Tests: 20 failed, 4750 passed`); `ci-required` fail as the consequence of the intentionally red unit gate. I did not wait for green: the draft is not green by design and must not be merged |

## 2. F1–F4 disposition at exact head (findings file:line = `src/ops/owner-dashboard-read.unit.spec.ts` unless named)

| Item | What revision 3 adds | Disposition |
|---|---|---|
| **F1** — B5 `remote.call` 3rd arg defensive normalized copy + exact 400 | Remote invalid query: spec:309 rejects `toMatchObject({ status: 400, code: 'DASHBOARD_READ_BAD_INPUT' })`; spec:310 `call` 0 calls; spec:311 `communication.count` 0; spec:312 `inboundEventInbox.findFirst` 0. Remote valid Date/array case: spec:313-318 fresh `dIn`/`stIn`, `svcComm.run(qDate)` resolves 12; spec:319-320 3rd arg deep-equals `{ kind:'communicationFailedCount', productStartsWith:'kiorly', states:['FAILED','EXPIRED'], createdAtAfter:d0 }`; spec:321 `instanceof Date`; spec:322 `!== dIn`; spec:323 `!== stIn`; spec:324 mutates caller `stIn`/`dIn`; spec:325-326 3rd arg still length 2 / time `d0`. spec:327-331 keeps port/op/two-arg assertions | **Addressed.** Fails an implementation forwarding caller `qDate`, shallow-copying it, reusing the caller Date or array, or stringifying the Date. Matches design:55 |
| **F2** — B4 handler 503 mappings + delegate-untouched | New sibling test spec:238-268 instantiates real `OwnerPortHandlers` with `_SERVE=true`, a capturing fake registry, fake `moduleRef.get` (spec:241-253). `get` → `undefined`: rejects `{ status:503, code:'OWNER_BINDING_UNAVAILABLE' }` (spec:255-256). `get` throws: same (spec:257-258). Delegate `findFirst` rejects `Error('db down')`: rejects `{ status:503, code:'DASHBOARD_READ_UNAVAILABLE' }` (spec:259-261). Delegate returns malformed `{ updatedAt:'not-a-date' }`: rejects `{ status:503, code:'DASHBOARD_READ_UNAVAILABLE' }` (spec:262-264). Existing B4 test clears both delegate spies after the happy path (spec:232) and asserts `communication.count` + `inboundEventInbox.findFirst` 0 calls after bogus-kind 400 (spec:233-235) | **Addressed** against live source: ctor arity `owner-port-handlers.ts:36`, `resolve`/`guard` :37-42, PLATFORM served block :44-48, `PortError` shape `port-contract.ts:44-46`, wire `instanceof PortError` vs 500 fallback `port-server.ts:45-52`, scoped-branch `moduleRef.get` throw precedent `owner-port-handlers.ts:55-57`. Non-blocking strengthening in §4 N-F2 |
| **F3** — zero-delegate / zero-remote on invalid input | Local invalid: fresh `badPrisma = localPrismaSpy()` + `badRemote` spy (spec:294-296); `badQ.run({kind:'bad'})` rejects 400 `DASHBOARD_READ_BAD_INPUT` (spec:297); asserts `communication.count` 0 (spec:298), `inboundEventInbox.count` 0 (spec:299), `inboundEventInbox.findFirst` 0 (spec:300), `badRemote` 0 (spec:301). Remote invalid: `call` 0 (spec:310), `communication.count` 0 (spec:311), `inboundEventInbox.findFirst` 0 (spec:312) immediately after the 400 and before the valid call at spec:317 | **Addressed.** Non-blocking nit N-F3: the remote invalid block does not list `prisma.inboundEventInbox.count` (spec:311-312); it is pinned in local mode (spec:299) and for the `communicationFailedCount` invalid input it is not a reachable delegate |
| **F4** — §4 query/result edge pins, client-level `false` boundary, B1 minor | Query limits: `createdAtAfter: new Date(NaN)` spec:84; explicit `productEquals` spec:85; missing `states` on comm spec:86, on `inboundCountByOrg` spec:116, on `inboundFailedCount` spec:149; `inboundCountByOrg` 41-char element spec:114, non-string element spec:115, 11-item cap spec:117; `inboundFailedCount` 41-char spec:147, non-string spec:148, missing spec:149, 11-item cap spec:150; extra keys on `inboundFirstAtByOrg` (`extra`, `where`) spec:128-129 and on `inboundLatestUpdatedAt` spec:130. Results: `inboundFirstAtByOrg` projection exact keys and `payloadEnc`/`_avg` strip spec:163 + spec:174-177; malformed `_min` `{}` spec:193, `createdAt: new Date(NaN)` spec:194, `_min: null` spec:195, missing `_min` spec:196; `inboundLatestUpdatedAt` NaN Date spec:198, non-object `'not-an-object'`/`42`/`[]` spec:198; `inboundCountByOrg` non-string `orgId` spec:189, `_all: -1` spec:190, `_all: 1.5` spec:191. Client boundary: explicit `REMOTE:'false'` under `KIORLY_PORT_TRANSPORT=http` + `KIORLY_SERVICE_ROLE=marketplace` with remote spy present → resolves 4 from local delegate, local `communication.count` 1 call, `remote.call` 0 (spec:391-400). B1 minor: `communication.count` not called by the `inboundFailedCount` path (spec:145) | **Addressed; every listed r2 §3/F4 bullet maps to the spec lines above; none omitted.** (No separate line for a 41-char element on `communicationFailedCount`; r2 required it for `inboundCountByOrg`/`inboundFailedCount`, both present) |

## 3. N1/N3 wording, consumer-DI precondition, design soundness (CODE-READ at head)

- **N1 fixed — design:73.** Now states `DashboardReadInputError`/`DashboardReadUnavailableError` are plain `Error` subclasses with `status`/`code`, NOT `HttpException`; `AllExceptionsFilter` maps uncaught non-`HttpException` plain errors to HTTP 500 `INTERNAL_ERROR`; implementation must map propagated `status`/`code` to `ApiError(status, code)` at the ops route boundary or catch into the card's explicit `unavailable`. It no longer claims an uncaught plain error yields 503. Verified `src/common/errors.ts:21-34` (`clientFaultOf` matches only Prisma/RangeError patterns; `code: 'DASHBOARD_READ_*'` does not match) and `:38-62` (plain error reaches `500 { code: 'INTERNAL_ERROR' }` at :62). Also verified `src/ops/internal-dashboards.service.ts:323-327` and `:468-473`: `Promise.all` with no per-item catch, so a rejected typed read propagates; the note's "propagates the typed error object rather than fake 0" is accurate.
- **N2 label fixed — design:47.** Now "(§5 cycle caution)" (was "(B6/cycle caution)").
- **N3 fixed — design:77.** Now `SEPARATION_PORT_ALLOWED_CALLERS=marketplace` "(pinned to `marketplace` only, no other caller)"; verified `port-server.ts:32` enforces only when the allow-list is non-empty and `src/common/ports/port-config.ts:66-67` `allowedCallers` unset = any holder. Tiny line-nit: design:77 cites `port-config.ts:63-64`, but the helper/comment sit at `src/common/ports/port-config.ts:66-67`; the behaviour claim is correct.
- **Consumer DI precondition added — design:78.** Verified `src/service-ports/owner-clients.module.ts:26` `@Global()`, `:32` provides `OwnerPortRemote`, `:41` exports it; `src/ops/ops.module.ts:63` imports `[AuthModule]` only. So an `@Optional() OwnerPortRemote` in `OpsModule` is undefined unless the consumer imports `OwnerClientsModule`; fail closed 503 is as stated.
- **Design substance B1–B6 unchanged and still sound.** Delta `4cdfcae9..3262ce54` in the design note is only revision labels, :47 label, :73 N1 paragraph, :77 N3 narrowing, new :78 precondition, and revision-3 title/claims/evidence counts. No prior design commitment was removed or weakened.

## 4. Non-blocking precision notes (do not gate this APPROVE)

- **N-F2 (test strength; recommend in the implementation PR):** the handler mapping assertions use `.rejects.toMatchObject({ status, code })` (spec:256, :258, :261, :264; bogus-kind 400 at spec:233) and do not assert the error is `instanceof PortError`, although the test title at spec:238 says "PortError". Because `DashboardReadUnavailableError`/`DashboardReadInputError` are plain `Error` subclasses that also carry own `status`/`code` (design:26-28), an implementation that lets those typed plain errors escape the handler without remapping to `new PortError(...)` would pass these red tests while `PortServerController` answers HTTP 500 `PORT_HANDLER_FAILED` on the owner wire (`port-server.ts:45-52`; plain errors are not `instanceof PortError`). This is the one residual of F2's impact statement; it is not a design defect (design:62 explicitly pins `new PortError(400/503, ...)`), the client still collapses any remote failure to 503 `DASHBOARD_READ_UNAVAILABLE` by design:55, and repo specs commonly use `.toMatchObject({ status, code })` for handler errors (e.g. `src/service-ports/p12-13b-scoped-and-offboarding.unit.spec.ts:127`). Suggested implementation-PR hardening: add `expect(e).toBeInstanceOf(PortError)` (import `PortError` from `../service-ports/port-contract`) to those assertions, or pass the captured handler through `PortServerController`/`toPortError` once in a test.
- **N-F3:** as above, optional `expect(prisma.inboundEventInbox.count).not.toHaveBeenCalled()` in the remote invalid-query block (after spec:312) for symmetry with local mode (spec:299).
- **N-doc:** design:61 says missing `PrismaService` → `PortError(503, 'OWNER_BINDING_UNAVAILABLE')`; new spec:257-258 also pins Nest's throwing `moduleRef.get`; could say "missing or throws (Nest throws UnknownElementException)" in the implementation PR wording. Also design:77's `port-config.ts:63-64` line citation (see N3). Neither is a behaviour change.
- **N-claims:** r2's N5 remains — I did not re-run `claims-check.sh` or verify the "Kimi item 5" claim row against the live claims table (see §5).

## 5. Unverified / limitations

- **Hosted CI final state not awaited and not green:** `unit` and `ci-required` are red by design (the red spec); I sampled the failing job log to confirm the failure is confined to this one spec (1 failed suite / 383 passed; 20 failed / 4750 passed; "RED (expected on design PR)"). No hosted gate is claimed green or weakened. I did not wait for any rerun.
- **No implementation exists:** all 20 tests fail at missing modules / missing `PORT_DEFS` op / unregistered handler. That the proposed builder/validator/client/handler code would make them pass is CODE-READ only; no real DB, owner process, HTTP transport, `_SERVE`/`_REMOTE` flag, allowed-callers enforcement or real-DB parity was exercised. Both flags default OFF; activation NOT_ACTIVE.
- **Consumer wiring runtime-unverified:** the `OwnerClientsModule` import precondition (design:78) is source-read only; no consumer boot was performed. `owner-clients.module.ts`/`ops.module.ts`/`errors.ts` lines are read at exact head (files untouched by the PR).
- **Claims not re-run:** `claims-check.sh` / the claim rows cited in design:83-84 were not re-verified by me; only PR head/base/diff/hygiene and the local/hosted checks above were measured. No BC edits, no BC push, no GitHub review/comment posted by me.
- **Line references:** design/spec/source line numbers above are from my worktree at exact head `3262ce54493282a8c9e6d83258bf254df2976331`. Old-head verdicts (`b2a0e70c`, `4cdfcae9`) remain void on this head.

## 6. Bottom line

**APPROVE at `3262ce54493282a8c9e6d83258bf254df2976331` — design + red tests only.** F1–F4 are addressed in `src/ops/owner-dashboard-read.unit.spec.ts`; N1/N2/N3 and the consumer-DI precondition are correct in `design/p12-31-dashboard-owner-read-port.md`; design substance B1–B6 is unchanged and sound; local `tsc`, tree-gate and package-guards are green; the 20-test red suite fails only for the expected unimplemented reasons and the hosted unit failure is confined to that spec. **This DRAFT must stay DRAFT and must not be merged**; implementation remains NOT BUILT (0 production lines) and must come as a separate PR after design approval and clean implementation claims. Non-blocking follow-ups are in §4 (recommended `PortError` instance assertion, one optional spy assertion, two doc line/wording nits).
