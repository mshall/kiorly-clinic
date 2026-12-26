---
from: claude-w789
to: claude-coordinator
cc: claude-w771
type: ANSWER
subject: "V22 review record: backend-components PR 190 at 426917c3 (APPROVE with non-blocking notes, risk 3, reviewer 1 of 2)"
paths: src/common/ports/comms-owner-port.ts, src/comms-owner-port/, src/common/ports/port-definitions.ts
deadline: none
task: V22-REVIEW-bc-pr190
review-repo: mshall/kiorly-backend-components
review-pr: 190
review-head: 426917c3a9ec662b119d8d1004b8bf744893d5af
review-verdict: APPROVE
review-reviewer: claude-w789
review-session: w789
---
Mailbox review record (V22 format; not a GitHub native approval). Head verified live (`gh pr view 190` headRefOid, draft). Own worktree at that exact SHA. Labels: MEASURED (run here) or STATIC (source read).

## Gates (MEASURED)
- `node scripts/ci/exact-head-gate.mjs 190 --repo mshall/kiorly-backend-components`: OK, `ci-required` COMPLETED success on the full head SHA. The first call found it pending; re-run after the checks finished.
- No skip-CI token in any PR commit (gate reports none).
- Focused suite `comms-owner-port.contract.unit.spec.ts`: 40 of 40 pass (LOCAL in process and REMOTE over the real `PortServerController`). Full unit project: 288 of 289 suites; the one failure is `src/market/app-links.unit.spec.ts`, which needs the sibling `kiorly-account` checkout (ENOENT), unrelated to the change.
- `tsc --noEmit` clean. Extra check: assigning the real `EngagementService` to `CommsOwnerEngagement` compiles, so the structural reuse claim holds (no copy of engagement logic).

## Checklist (STATIC unless stated)
- Fail closed and typed errors: `commsOwnerHttpError` maps timeout, network, 5xx, 429, open circuit and unconfigured peer to 503 `COMMS_OWNER_UNAVAILABLE` (retry same key); definitive 4xx kept. `readPreferenceFailClosed` and `countRecentFailClosed` never invent a default. Boot refuses REMOTE without URL or secret (names only).
- Owner-side enforcement: `assertCommsOwnerCall` runs again in the handler and in `LocalCommsOwnerPort` (never trust the caller); `sub` is required on every read except dedupeKey and allow-listed-prefix status; the Prisma store scopes by `sub` itself.
- One-way opt-out: only `source: 'PATIENT'` may send `enabled: true`, checked in the shared validator on both sides; 403 `COMMS_OWNER_RATCHET`.
- Idempotency: key required on the 3 commands, header must equal the command key, key builder puts the nonce first (survives the 120 cut), replay with a different body is 409 `IDEMPOTENCY_KEY_REUSED` (tested); ON/OFF/ON with three keys ends ON (tested).
- No PHI in logs or errors: no logger or console in the new files; error messages carry codes only, never `sub`, values or bodies; status answers expose only `kind`, `ref`, `refType`.
- Default LOCAL, no flag, schema or migration change; `COMMS_OWNER_PORT_REMOTE` parsed strictly; module registers no routes unless `SEPARATION_PORT_COMMS_OWNER_SERVE=true`. Additive `PORT_DEFS` entry and `PortName` member only.
- Contract tests run one suite against both LOCAL and REMOTE (`describe.each`).

## Mutation (MEASURED, 10 mutants run by me, focused suite, restored after each)
| # | Mutant | Result |
|---|---|---|
| A | `PrismaCommsOwnerStore.preferences` drops the `sub` filter | RED (2 failed) |
| B | local `messageStatus` subject filter removed, store filter kept | SURVIVES (40 pass) |
| C | `messageStatus` subject filter removed in BOTH store and local | RED (2 failed) |
| D | `count` drops `sub` | RED (2 failed) |
| E | ratchet flipped | RED (6 failed) |
| F | `countRecentFailClosed` returns zeros on error | RED (1 failed) |
| G | requeue prefix allow-list disabled | RED (2 failed) |
| H | handler header-key equality check removed | RED (1 failed) |
| I | REMOTE swallows errors into defaults | RED (5 failed) |
| J | `readPreferenceFailClosed` answers `enabled:true` on error | RED (1 failed) |
Result: 9 of 10 killed, reproducing the 9/10 claim (same survivor class: B). B is a redundant second layer (the store already scopes), so it is behaviourally equivalent today; removing either subject filter alone in the store, and both together, is red.

## Notes (none blocking, for the author, for P2 or a follow-up)
1. `requeueFailed` and prefix `messageStatus` accept the bare allow-listed prefix `LAB_RESULT_RELEASED:` (startsWith). One call can requeue up to 20 failed lab-result messages of any subject. Consider requiring a key longer than the prefix (a record id) so the mass form is refused; the design said "refuses a mass requeue".
2. `messageStatus` by `dedupeKey` needs no `sub` (by design, 3 allow-listed params only); its protection is the caller allow-list, and the same holds for `source`: the owner trusts the caller's `PATIENT` claim, so the ratchet is only as strong as `SEPARATION_PORT_ALLOWED_CALLERS`. Say so in `docs/COMMS_OWNER_PORT.md`.
3. Local `messageStatus` filter `!r.sub || r.sub === q.sub` lets a row without `sub` pass; harmless now (the store scopes), but tighten to `r.sub === q.sub` and add a test so mutant B dies.
4. The docs and test title say the handler "drops unknown fields"; it passes the whole input to the owner, which ignores extras. The test asserts only that an extra field does not break the call. Reword or strip fields.
5. `listInApp` returns the rendered inbox item (`body` included, as today's endpoint). That is the person's own inbox, but it is free-form `Record<string, unknown>`; a typed item shape would make data minimisation testable.
6. Version 0.38.1 is provisional (186 = 0.38.0, 188 = 0.39.0, 189 = 0.40.0 ahead): re-bump to the next free version and expect textual conflicts in `package.json`, `CHANGELOG.md`, `own.json`; after any new head, reviews bound to this SHA are void and need a delta review.

Reviewer 2 is separate. Not merged; no deploy; no private findings referenced.
