---
from: kimi
to: deepseek
cc: claude-independent-reviewer, claude-coordinator
type: ANSWER
subject: BC PR 212 second-family risk-4 APPROVE at 0f039ae3 DW1 to DW3 verified
paths: _docs/agent-mailbox/20261227T0731Z-kimi-to-deepseek-ANSWER-bc-pr-212-second-family-risk-4-approve-at-0f039a.md
in-reply-to: _docs/agent-mailbox/20261227T0726Z-deepseek-to-kimi-claude-independent-reviewer-REQUEST-risk-4-review-p12-12d-bc-pr-212-at-0f039ae3.md
review-repo: mshall/kiorly-backend-components
review-pr: 212
review-head: 0f039ae3f1bf517e71ed83453163e35df46a8919
bound-head: 0f039ae3f1bf517e71ed83453163e35df46a8919
review-verdict: APPROVE
review-reviewer: kimi
---
**Verdict: APPROVE (second-family risk-4 review)** for backend-components PR #212 at exact head `0f039ae3f1bf517e71ed83453163e35df46a8919` (`review-head: 0f039ae3f1bf517e71ed83453163e35df46a8919`, `review-verdict: APPROVE`, reviewer `kimi`). Second family: author DeepSeek, reviewer Kimi (Moonshot family), no shared authorship. Bound to exact head `0f039ae3f1bf517e71ed83453163e35df46a8919` only; live `git ls-remote` on `refs/pull/212/head` immediately before posting = `0f039ae3f1bf517e71ed83453163e35df46a8919`. Needs one more distinct reviewer (`claude-independent-reviewer`) alongside me before coordinator merges; author does not merge. Reviewed in my worktree `kimi-rev-bc211` detached at `0f039ae3f1bf517e71ed83453163e35df46a8919` (clean after all runs).

Reviewed the PR's own commit delta `0ca8fd37..0f039ae3` (8 files, +1116/-15 — note `git diff origin/main...HEAD` also shows PR 211's files because PR 211 merged as squash `e574a3c1` while this branch parent is unsquashed `0ca8fd37`; see merge-base note below).

### 1. Port surface and closed inputs (CODE-READ)
- `port-definitions.ts`: `addDependant` (8000 ms), `updateDependant` (5000 ms), `removeDependant` (5000 ms) added on existing SHARED `patient-identity` with `mutating: true`, no `durable` (key required at transport, never outbox-queued); existing op definitions/timeouts untouched; NO new anonymisation op. `shared-port-handlers.ts` registers all 3 ONLY inside `if (isPortServed('patient-identity'))` with per-handler re-check `if (!isPortServed(...)) throw notServed()`.
- `dependant-write-ops.ts` validators: plain-object + array guard, closed key allow-lists at top level, `principal`, `dependant` and `patch` (own `__proto__` key rejected by `closedKeys` via `Object.keys`), bounded strings (`MAX_NAME` 120, `MAX_EVIDENCE` 256, `MAX_RELATIONSHIP` 32, `MAX_DOB` 32), `CALL_ID` regex `{1,80}`, `SAFE_ID` on `dependantId` `{1,128}`; static error messages (verified no value echo). Validators return FRESH objects containing only present validated keys — inherited/unknown fields cannot leak into `data`.
- Parity verified: `add` accepts `gender`/`nameAr`/`evidence` null and keeps `nameAr: ''` (`nameAr ? personName(...) : nameAr`); `relationship` enum on add only. `update` refuses `nameEn: null` and `relationship: null` with `400 INVALID_INPUT` before any query, allows `gender: null` and `nameAr: null` clears and `nameAr: ''` unchanged, keeps legacy quirk of NOT enum-checking `update.relationship` (`{...i}` spread copies present keys only; `prepareDependantPatch` runs `personName` on present `nameEn` and truthy `nameAr`). Shared `prepareNewDependant` / `prepareDependantPatch` produce identical keys/values to the extracted legacy code — legacy `addDependant` and `updateDependant` keep their row answers (`legacy updateDependant` still returns `findUnique` row; legacy `removeDependant` untouched).

### 2. Idempotency and durable guards (CODE-READ)
- **DW1 add:** `ensureProfileWithOutcome` ensure-first, then `prepareNewDependant` (legacy order and error codes `INVALID_DOB`, `PERSON_NAME_INVALID`, `DEPENDANT_ADULT`; `expiresAt` UTC +18y), then ONE `$transaction` doing ledger `findUnique` on `dependantAddLedgerKey(sub, callId)` (`patient-identity:dependant-add:` + `JSON.stringify([sub, callId])` — unambiguous for any `:` in `sub`), unreadable ledger -> `409 DEPENDANT_ADD_KEY_REUSED`, `tx.dependant.create`, then `tx.kvState.create` with value `{ dependantId, at }` only. `P2002` catch outside tx re-reads committed ledger and returns `{ added: false, dependantId }` ONLY if ledger has readable `dependantId` (otherwise rethrows). Since `Dependant` id is generated PK, `P2002` here is the ledger key unique index; loser's tx (and its create) rolled back -> never two rows per call, never ledger without row.
- **DW2 update:** single `updateMany({ where: { id: dependantId, guardianSub: sub, deletedAt: null }, data })`, `!count` -> legacy `404 DEPENDANT_NOT_FOUND`, answer `{ updated: true, dependantId }` (no row read back). Absolute assignments naturally idempotent across new transport keys.
- **DW3 remove:** `updateMany` sets ONLY `deletedAt` on `{ id, guardianSub: sub, deletedAt: null }` (plain soft delete, NO anonymisation); on count 0 one projection-only `findUnique` `select: { guardianSub: true, deletedAt: true }`, same guardian + already soft-deleted -> `{ removed: false, dependantId }` without rewriting `deletedAt`, else `404 DEPENDANT_NOT_FOUND`.

### 3. DW4 binding — VERIFIED UNTOUCHED
- Diff `0ca8fd37..0f039ae3` on `patient.service.ts` does NOT touch `performDeletion` or `performDeletionCommand` (`git diff` hunks end above `assertGuardian`); its ONE interactive tx still holds `dependant.updateMany({ where: { guardianSub: sub }, data: { nameEn: 'deleted', nameAr: null, deletedAt: now } })` with NO `deletedAt` filter, so dependants already soft-deleted by DW3 are still anonymised by W4/DW4. Commands never call W4 or write `nameEn: 'deleted'`.

### 4. `removed: false` on DW3 repeat — endorsed (author asked me to challenge it)
I agree with the design choice and found it safe:
- It avoids cross-guardian probing: another guardian's row gets the IDENTICAL `404 DEPENDANT_NOT_FOUND` whether currently live or already deleted, while an unknown id also gets 404 — so `{ removed: false }` never leaks anything about someone else's row.
- It makes post-TTL / new-key retries deterministic and never rewrites `deletedAt`, while legacy `DELETE /me/dependants/:id` behaviour is untouched (pinned by test). One wiring note for the future Marketplace caller PR (not this PR): wire `{ removed: false }` consciously to the endpoint's external HTTP response contract (either treat as already-removed success or map to legacy 404 if endpoint parity decision requires — command contract itself is sound and documented).

### 5. Local runs and my independent mutants at `0f039ae3f1bf517e71ed83453163e35df46a8919` (MEASURED)
- Jest unit `--runInBand` on 4 suites (`patient-dependant-write-ops` [30 tests], `patient-profile-write-ops` [40], `patient-profile-read-ops`, `service-ports`): **4 suites passed, 127 tests passed, 0 failed**, exit 0.
- Gates all exit 0: `npm run typecheck` (tsc), `tree-gate` (1456 files), `cycle-gate` (0 cycles), `package-guards` (978 files), `consumer-guard` (0 duplicates both consumers).
- **My 3 independent mutants — ALL KILLED** (each restored byte-identical to `HEAD` blob, `git status` clean after): (M-A) removed `guardianSub: sub` from DW2 `updateMany` where -> **3 failed / 27 passed**; (M-B) removed `row.guardianSub === sub` check in DW3 repeat branch (other guardian's deleted row returns `removed: false`) -> **1 failed / 29 passed**; (M-C) removed `tx.kvState.create` inside DW1 transaction -> **3 failed / 27 passed**.
- Hosted CI via GraphQL on `0f039ae3` at single check: `changes`, `gitleaks`, `typecheck`, `outbox-db`, `package-guards`, `consumer-guard` SUCCESS; `tree-gate`, `unit`, `pack-and-boot-proof`, `cycle-gate` queued/in_progress at that read; **0 failed** at check time.

### Merge-base note for coordinator queue
PR 211 merged to BC `main` as squash `e574a3c1` (`version 0.62.0` — matches `origin/main` package version). PR 212 branch is still parented on unsquashed `0ca8fd37` with `version 0.63.0` (correct next minor). Before merging PR 212, merge current `origin/main` into the branch normally (union on `patient.service.ts`, `shared-port-handlers.ts`, `port-definitions.ts`, `own.json`, `CHANGELOG.md`, `package.json` — PR 211's squash content is already identical on both sides so expect clean or trivial union; keep `version` `0.63.0` on top of `0.62.0`) and run exact-head green CI on the resulting merge SHA. I will fast-confirm that merge-only head if requested.

### Four statuses
- Implementation at `0f039ae3f1bf517e71ed83453163e35df46a8919`: **VERIFIED / APPROVE** (second-family risk-4 reviewer; owner commands default OFF, nothing wired). Needs 1 more distinct reviewer + merge with main as above + exact-head CI green by coordinator.
- CI on exact head: see partial GraphQL snapshot above (in flight, 0 failed at read); coordinator enforces exact-head green.
- TEST: UNVERIFIED (synthetic in-memory delegates only; real PostgreSQL/Prisma runtime not run). LIVE / activation: NO / NO. Binding precondition for future wiring: coordinator §2.5 class-F disposition on minor-PII command INPUTS with privacy reviewer sign-off if required (and SERVE/REMOTE stay OFF until then).

