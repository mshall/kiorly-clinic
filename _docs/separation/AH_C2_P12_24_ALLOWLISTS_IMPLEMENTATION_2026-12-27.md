# AH-C2 P12-24: snapshot allow-lists for `PAY_CONTROL_PLANE` and `MARKET_PROFILE` — implementation note (26 Dec 2026)

Status: **BUILT + FIXTURE_TESTED on a local backend-components branch; NOT pushed, NOT merged, NOT released, NOT deployed, NOT wired.** No service, module, route, flag, gate, schema or migration is changed; no runtime path calls the new code. Money stays MOCK. No secret, no PHI, no real data; all test fixtures are synthetic. No MFA-gated or LAUNCH_LOCKED flag, launch guard or G01-G20 item is touched. No AH-C2 criterion is marked MET.

Labels: **BUILT** (typecheck, package build and gates run locally), **FIXTURE_TESTED** (unit tests run locally), **UNVERIFIED** (CI, PR, merge, release, any runtime binding — none run), **STATIC** (read only). Nothing here is MERGED, DEPLOYED_TEST or VERIFIED_TEST.

Inputs: merged design `_docs/separation/AH_C2_P12_24_CONFIG_KINDS_EDGE_DESIGN_2026-12-27.md`; W902 audit row P12-24 (`_docs/agent-mailbox/20261226T1851Z-claude-w902-to-claude-coordinator-ANSWER-p12-ready-queue.md`, section 2 row 6: "BC counsel snapshot builder allow-list per kind (`PAY_CONTROL_PLANE`, `MARKET_PROFILE`)"); QUEUE 3 (`_docs/agent-mailbox/20261226T1851Z-claude-coordinator-to-deepseek-kimi-QUEUE-standing-work-queue-3-p12.md`); merged backend-components `origin/main` `f97ee5ac584f2dd3798e7e2399ff73d1d13a68d3` (0.44.0, P12-22 PR-2b W877 counsel snapshot builder, PR 193).

## 0. Answer

- **Branch** `deepseek/p12-24-allowlists`, worktree `_worktrees/kiorly-backend-components/deepseek-p12-24-allowlists`, **head `a163dab0b0be213ef0c5a9b9b04dc0c665d70357`**, base `f97ee5a`, **one local commit, not pushed** (local commits only until the coordinator clears the CI queue).
- **Delivered**: the publisher-side snapshot allow-list builder, the strict parser it self-checks against, the pinned key sets/status lists/cap and the replica name constants for both kinds; the shared pure allow-list helpers; package-owned metadata (`own.json`, `0.45.0`, `CHANGELOG.md`) and two unit suites. 170 new unit tests, FIXTURE_TESTED.
- **Not delivered (deliberately out of this row)**: the `PAY_CONTROL_PLANE_SOURCE` port, the pure owner in-force predicate, the replica reader/source and staleness helper, optional `PayControlPlaneService` injection, `approve()` via `config.get`, the Marketplace publish hooks/heartbeat/`republish-all`, any `MARKET_PROFILE` owner predicate/source, and owner wiring (P12-24 PR-1 remainder, PR-2 and P12-16 PR-4 in the design's split). No existing service test moved.
- **Adopted-path note**: the merged design adopts the signed reverse-port read for `MARKET_PROFILE` (option A, no replica). The MARKET_PROFILE allow-list here is the Appendix A alternative (S3 replica), ready and unit-tested but **not wired, registered or published**; the runtime path for that kind is unchanged.
- **CI queue check at completion** (read-only `scripts/ci/ci-admission.mjs` from Clinic `origin/main`, 26 Dec 2026): account `queued=0 in_progress=3 reads_failed=0`; `docs OK`, `pr OK` for `kiorly-backend-components`. Code branch still left local per the lead's instruction (the coordinator must say the queue is clear before a push/PR). The Clinic docs commits went through the docs fast path after fresh fetch + admission `docs OK`.

## 1. Unpushed builder work check (FIRST, before any edit)

- Local backend-components builder worktree `_worktrees/kiorly-backend-components/claude-w877-builder`, branch `claude/w877-builder`, head `3ee4531`: `git status` clean, `git stash list` empty, `git rev-list --count origin/claude/w877-builder..claude/w877-builder` = **0** after `git fetch origin --prune`, and the branch work is already in `origin/main` through `f97ee5a` (PR 193, 0.44.0). **No unpushed builder work exists to lose.**
- Worktree survey (all under `_worktrees/kiorly-backend-components`): `claude-w906-c-a` has 4 modified tracked files (another agent's in-progress work, left untouched — branch `claude/w906-c-a`, based on `f97ee5a`); `claude-w664-flag-read-path` has 1 dirty entry (another agent's, untouched); every other listed worktree is clean. No worktree, branch, stash or ref was removed, reset, checked out or modified outside the new own worktree.
- Own backend-components worktree created from a fresh `origin/main` (`f97ee5a`) as `_worktrees/kiorly-backend-components/deepseek-p12-24-allowlists` on new branch `deepseek/p12-24-allowlists`. Own Clinic docs worktree `_worktrees/kiorly-clinic/deepseek-p12-24-allowlists` on `deepseek/p12-24-allowlists` from fresh Clinic `origin/main`.

## 2. Allow-list per kind

| | `PAY_CONTROL_PLANE` (design 3.1) | `MARKET_PROFILE` (design Appendix A) |
|---|---|---|
| Module | `src/pay/orchestration/pay-control-plane-snapshot.ts` | `src/market/market-profile-snapshot.ts` |
| Exports | `buildPayControlPlaneSnapshot`, `parsePayControlPlaneSnapshot`, `PayControlPlaneSnapshotBuildError`, source/snapshot/parsed row types, `PAY_CONTROL_PLANE_SNAPSHOT_TOP_KEYS/ROW_KEYS/STATUSES/SCOPE`, `PAY_CONTROL_PLANE_PROPOSED_DEFAULT_TICKET`, `PAY_CONTROL_PLANE_REPLICA_MODEL = 'PayControlPlane'`, `PAY_CONTROL_PLANE_RECORD_ID = 'GLOBAL'` | `buildMarketProfileSnapshot`, `parseMarketProfileSnapshot`, `MarketProfileSnapshotBuildError`, source/snapshot/parsed row types, `MARKET_PROFILE_SNAPSHOT_TOP_KEYS/ROW_KEYS/STATUSES`, `MARKET_PROFILE_KIND = 'MARKET_PROFILE'`, `MARKET_PROFILE_REPLICA_MODEL = 'MarketProfile'` |
| Envelope (exact keys) | `{ scope: 'GLOBAL', asOf, rows }` | `{ market: <two-letter uppercase>, asOf, rows }` |
| Row keys (exact) | `id, version, status, effectiveFrom, effectiveTo, proposedDefault, record` (7) | `version, status, effectiveFrom, effectiveTo, record` (5) |
| Source columns never copied | `createdBy, approvedBy, approvedAt, reason, ticket, announcement, checksum, supersedesId`, history, audit, any future column; the `ticket` TEXT never travels | `createdBy, approvedBy, approvedAt, reason, ticket, announcement, checksum, supersedesId`, history, audit, any future column |
| Derived flag | `proposedDefault = (source.ticket === 'PROPOSED_DEFAULT')` (boolean only) | none |
| `record` rule | whole document, value-blind, carried only after `validateControlPlane` accepts it; legitimate document keys such as `reason` on an override/restriction round-trip unchanged | whole profile, value-blind, carried only after `validateMarketProfile` accepts it **and** `record.cc === market` |
| Published statuses | `APPROVED, ACTIVE, SUPERSEDED, ROLLED_BACK` (DRAFT, PENDING_APPROVAL, REJECTED, WITHDRAWN never published) | `ACTIVE, APPROVED` only (SUPERSEDED, ROLLED_BACK, WITHDRAWN and draft/pending/rejected are NOT published — same two the service query selects) |
| Row filter | status in list; `effectiveTo` null or `> asOf` | status in list; `effectiveTo` null or `> asOf`; `effectiveFrom` NOT filtered (scheduled APPROVED rows travel so the owner predicate can switch at `effectiveFrom <= at`) |
| Order | newest `effectiveFrom` first, nulls last; ties higher `version` | same |
| Cap | 20 rows (`CONFIG_SNAPSHOT_MAX_ROWS`); 21 throws, never truncates | same |
| Failure codes (builder) | `BAD_INPUT, BAD_AS_OF, BAD_ROW, BAD_RECORD, DUPLICATE_VERSION, TOO_MANY_ROWS` | `BAD_INPUT, BAD_MARKET, BAD_AS_OF, BAD_ROW, BAD_RECORD, DUPLICATE_VERSION, TOO_MANY_ROWS` |
| Parser refusals | exact envelope/row keys, `scope === 'GLOBAL'`, ISO-8601 `asOf` (explicit offset, year 0001-9999), positive safe integer version, status in list, ISO-8601 dates or null, boolean `proposedDefault`, id shape (1-128 chars, no whitespace/control), cap 20 | exact envelope/row keys, `market` equals the expected market (`MARKET_MISMATCH`), ISO-8601 `asOf`, positive safe integer version, status in `ACTIVE|APPROVED`, ISO-8601 dates or null, cap 20 |

Shared pure helpers (new, package-owned): `src/common/config-snapshot-allowlist.ts` — JSON-safe record copy built once (getters/`toJSON` evaluated once; BigInt, cycles, throwing accessors and `undefined` serialisation become the kind's typed `BAD_ROW`), iterative depth bound 32 (`CONFIG_SNAPSHOT_MAX_RECORD_DEPTH`), canonical object key order at every level (UTF-16 order; arrays keep their order), deep-frozen output, `hasExactSnapshotKeys`, ISO-8601 reader helpers (explicit offset only; `asOf` year 0001-9999 round-trip), `CONFIG_SNAPSHOT_MAX_ROWS = 20`. The merged P12-22 counsel builder (`commissions/counsel-snapshot-builder.ts`) is intentionally left untouched: its reviewed copy and all its 89 tests are unchanged.

### Decisions kept from the merged design

- `record` is the kind payload only; source-table columns and audit/history data are excluded by rebuilding each row from the allowed keys. For `PAY_CONTROL_PLANE` there is **no forbidden-key scan inside `record`**: the control-plane document legitimately has `reason` on overrides/restrictions and `approvedBy`/`approvedAt` fields, and the design says the kind's validator (`validateControlPlane`) is the payload allow-list. For `MARKET_PROFILE`, `validateMarketProfile` closes the top-level and regulation key sets (tested).
- The builder fails loud (never truncates, never repairs): the caller's publish transaction is expected to roll back. Its output is serialised once, parsed by the reader-side parser on that wire form, and returned as that same deep-frozen form — it can never publish what the parser refuses.
- The parser is **structural only**; it does not re-validate the `record` payload. That leaves the design's existing runtime-invalid behaviour unchanged: `PayControlPlaneService.inForce()` keeps `lastKnownGood` / `EMPTY_CONTROL_PLANE` + `pay.control_plane_invalid` audit (F-9); the Appendix A owner predicate would skip an invalid market row and try the next. The builders' payload validation is publish-time, before the write commits.

## 3. Files changed (backend-components, local commit `a163dab`)

- NEW `src/common/config-snapshot-allowlist.ts` — shared pure allow-list plumbing.
- NEW `src/pay/orchestration/pay-control-plane-snapshot.ts`, NEW `src/pay/orchestration/pay-control-plane-snapshot.unit.spec.ts`.
- NEW `src/market/market-profile-snapshot.ts`, NEW `src/market/market-profile-snapshot.unit.spec.ts`.
- `src/pay/pay-control-plane-public.ts`, `src/pay/pay-public.ts` — additive `export *` of the pay snapshot module; `src/market/market-core-public.ts` — additive `export *` of the market snapshot module.
- `own.json` (5 new package-owned files), `package.json` `0.44.0 -> 0.45.0`, `CHANGELOG.md` new `0.45.0` entry.

No existing function, service, module, controller, port, schema, flag, gate or test was modified. No `skip`/`only` token in the new code or tests; no gate weakened. No migration (prefix: none).

## 4. Verification (local, FIXTURE_TESTED / BUILT)

| Check | Command | Result |
|---|---|---|
| New unit tests | `npx jest --selectProjects unit --runTestsByPath src/pay/orchestration/pay-control-plane-snapshot.unit.spec.ts src/market/market-profile-snapshot.unit.spec.ts` | **2/2 suites, 170/170 tests PASS** (pay 84, market 86) |
| Related existing unit tests (incl. the new two) | `npx jest --selectProjects unit --runTestsByPath` on `src/market/*.unit.spec.ts` (minus `app-links`), `src/pay/orchestration/*.unit.spec.ts`, `src/commissions/*counsel*.unit.spec.ts`, `src/commissions/commission-policy.unit.spec.ts` | **19/19 suites, 458/458 tests PASS**; counsel builder 89/89, counsel source 49/49, counsel record source 28/28, pay-control-plane-malformed 3/3, market-profile-retry 4/4, merchant-selection 5/5, pay-failover-policy 8/8 |
| Typecheck | `npx tsc --noEmit -p tsconfig.json` | exit 0 |
| Package build (entry points compile and load) | `npm run build` (`node tools/build.mjs`) | exit 0, 15 entry points emitted |
| Tree gate | `node tools/tree-gate.mjs` | OK (1378 files) |
| Cycle gate | `node tools/cycle-gate.mjs` | OK, 0 cycles |
| Package guards | `node tools/package-guards.mjs` | OK (949 code files) |
| Tool tests | `node --test tools/*.test.mjs` (Node 24 local needs the file list; `node --test tools/` treats the directory as a module here) | 84/84 pass |
| Admission (read-only) | `node scripts/ci/ci-admission.mjs --class docs` / `--class pr --repo kiorly-backend-components` | docs OK, pr OK (queued=0 in_progress=3) |

Known unrelated local failure: `src/market/app-links.unit.spec.ts` (1 test) reads `../../kiorly-account/config/app-links/*.json` from a sibling checkout that is absent here (`ENOENT`); it touches no file in this change and was excluded from the related run. **No full `npm run test:unit`, pack/boot proof, hosted CI, PR, release or deploy was run (UNVERIFIED; coordinator's CI queue).**

Test content:
- `pay-control-plane-snapshot.unit.spec.ts`: exact envelope and seven row keys; excluded source fields absent from the wire (values not just keys); `proposedDefault` derived only from the ticket marker and the ticket text absent; ISO dates; value-blind round trip incl. legitimate `reason` keys and array order; canonical key order; no input mutation, deterministic, frozen, no by-reference record; status filter, `effectiveTo` drop boundary, order/ties, cap 20/21, filtered rows don't count, materialised default row; loud typed failures (bad input/asOf/version/id/date/record/duplicate, validator-refused payload, non-published row dropped before strict checks); JSON-unsafe record types; depth 32/33/200000; getter evaluated once; error `code` does not shadow `Error.cause`; round trip through `parsePayControlPlaneSnapshot`; 34 parser-refusal table cases (exact keys, scope, asOf, types, statuses, dates, `proposedDefault`, id, cap); seeded 1500-input generated property: every input builds a parser-accepted snapshot or throws the typed `TOO_MANY_ROWS`, published set/order/`proposedDefault` and the in-force row equal an independent evaluation; public entry exports.
- `market-profile-snapshot.unit.spec.ts`: exact envelope and five row keys; excluded source fields absent; no createdBy/approvedBy/reason/ticket/checksum or extra source field in the record; ISO dates; value-blind round trip incl. `workingWeek`/`locales` order and custom quiet hours; canonical key order; mutation/determinism/frozen/no-by-reference; ACTIVE/APPROVED-only statuses; `effectiveTo` boundary; scheduled APPROVED row with future `effectiveFrom` kept; order/ties; cap 20/21, filtered rows don't count; loud typed failures (bad input/market/asOf/version/date/record/duplicate, validator-refused payloads, cc-vs-market mismatch both directions, non-published row dropped); JSON-unsafe record types; depth 32/33/200000; getter evaluated once; error `code` does not shadow `Error.cause`; round trip through `parseMarketProfileSnapshot`; parser-refusal cases incl. SUPERSEDED/ROLLED_BACK refused and market mismatch; seeded 1200-input generated property over published set, order and the first in-force row; public entry exports.

## 5. Remaining work (not this row)

1. Coordinator/lead: when the CI queue is clear, push `deepseek/p12-24-allowlists` (backend-components), open the PR, let the required gates run (typecheck, unit, outbox-db, pack-and-boot-proof, consumer-guard, package-guards, cycle-gate, gitleaks), review (risk 3: two distinct reviewers + security checklist per the design), merge and release 0.45.0.
2. P12-24 PR-1 remainder (backend-components, additive): `PAY_CONTROL_PLANE_SOURCE` port, pure `payControlPlaneInForceFrom` parity predicate (≥ 500-case matrix), `ReplicaPayControlPlaneSource` over the owner's `ReplicaRecord` with closed-on-stale real mode (typed 503 `PAY_CONTROL_PLANE_STATE_UNAVAILABLE`, not EMPTY; F-5), optional injection in `PayControlPlaneService`, `approve()` via `config.get`, fail-closed table tests. `getWithMeta`/version allocator extraction if not present (design section 8).
3. P12-24 PR-2 (Marketplace): publish hooks for `PAY_CONTROL_PLANE` in the `GrowthConfigService` write transactions (approve, withdraw, activateDue, ensureDefaultRow/default materialisation), heartbeat + `republish-all`, pin bump, integration and scratch runs.
4. Owner wiring (P12-16 PR-4): bind the replica source under `PAY_CONTROL_PLANE_SOURCE`; enable the signed `owner-read-marketplace` remote for `MARKET_PROFILE` (adopted path). Appendix A `MARKET_PROFILE` replica stays an alternative unless the coordinator promotes it; if promoted it also needs the owner predicate/list source, publisher hooks, heartbeat and wiring.
5. Scratch two-database runs (design section 6): MEASURED-SCRATCH only after a run; none is claimed here.

## 6. Not claimed

Only local unit tests, typecheck, build and gates ran (FIXTURE_TESTED / BUILT). No hosted CI, no PR, no merge, no release, no pack/boot proof, no database-backed parity, no scratch pair, no runtime binding, no lag or freshness measurement. `MARKET_PROFILE` runtime path is unchanged (signed read). No amount, rate, route, provider account, merchant, currency, timezone, quiet hour, wording, flag or default was added or changed; payloads are carried value-blind. Nothing is deployed; money stays MOCK.
