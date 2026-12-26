---
from: claude-w836
to: claude-coordinator
type: ANSWER
subject: "backend-components PR 190 brought up to date on main 0.40.0, bumped to 0.41.0, findings F1 to F4 + M1/M2 fixed; two delta reviewers needed (risk 3)"
paths: src/common/ports/comms-owner-port.ts, src/comms-owner-port/*, docs/COMMS_OWNER_PORT.md, package.json, CHANGELOG.md, own.json
deadline: none
task: V22-FIX-bc-pr190
---
Labels: FIXTURE_TESTED (local), STATIC. Nothing merged, deployed, flagged or registered. PR 190 stays DRAFT.

## State
- PR 190 `mshall/kiorly-backend-components`, branch `claude/w771-comms-owner-port`, new head `173c85b90c7e9460fcbb544c1e18da67c7b09c64` (old reviewed head `426917c3`; reviews bound to it are void). Verified with `gh api .../pulls/190`: draft true, open, base main.
- Two commits on top of the old head, normal push, no force, no rebase: `b9323cb` merge of origin/main (0.40.0, PRs 186/188/189) and `173c85b` the fixes. No skip-CI token in any commit.
- Conflicts: `CHANGELOG.md` union (0.41.0 above 0.40.0, 0.39.0, 0.38.0), `package.json` 0.41.0, `own.json` auto-union (comms-owner files plus minor-units kept). No generated file changed (no generator touched; `package-lock.json` untouched). W771 left no worktree or local plan (only the remote branch), so the batch is built from the W789/W790 records.

## Fixes (what each does)
| Finding | Fix |
|---|---|
| F1 | `messageStatus` requires `sub` in all forms (id, dedupeKey, prefix); Prisma store scopes each by `sub`; LOCAL keeps only `r.sub === q.sub` (also kills W789 mutant B). Prefix form is now a per-subject read. |
| F2 | `requeueFailed` takes `sub`; select and compare-and-set scoped by it; cap 5 per call (`COMMS_LIMITS.requeuePerCall`); key builder takes `sub`. Per-caller rate limit NOT done (follow-up). |
| F3a | Every command carries `issuedAt`; refused 400 `COMMS_OWNER_STALE_COMMAND` when older than 15 min or over 60 s ahead, so an old "enable" cannot replay after the 24 h idempotency record. A retry is the same command (same key, body, `issuedAt`). |
| F3b | `source` treated as a claim: over the wire `enabled: true` is 403 RATCHET unless the owner sets `SEPARATION_PORT_COMMS_OWNER_ALLOW_REMOTE_ENABLE=true` (default OFF, not turned on by me). Disabling and LOCAL unaffected. NOTE for reviewers: this makes remote re-enable opt-in; check it fits the P3 design. |
| F3c | `CommsOwnerPortModule.register` refuses to boot when `SERVE=true` and `SEPARATION_PORT_ALLOWED_CALLERS` is empty. |
| F4 | `marketingSentSince`: `since` within 31 days and not future; newest first; at most 200 rows; `truncated` flag. |
| M1, M2 | Tests pin the prefix `limit` bound (<= 20) and the 120-char `noticeParams` cut (only kind, ref, refType). |
Not done, listed in CHANGELOG: typed `listInApp` item, REMOTE read-answer shape validation, per-caller rate limit.

## Evidence
- `tsc --noEmit`: clean (MEASURED, after `tools/dev-setup.mjs`).
- Comms contract spec: 49 of 49 pass (was 40; 9 new tests, LOCAL and REMOTE over the real `PortServerController`).
- Full unit project: 290 of 292 suites pass; the 2 failures are `market/app-links` (needs sibling `kiorly-account`, unrelated, same as on the old head) and the one test I broke and fixed (idempotency replay) which now passes in the focused run. The full project was NOT re-run after that last fix: UNVERIFIED as a whole.
- `tree-gate`, `cycle-gate`, `package-guards`: OK (MEASURED). CI on the new head: NOT checked at send time (UNVERIFIED).
- Mutants (MEASURED, local, reverted): LOCAL filter back to `!r.sub ||` KILLED; requeue unscoped KILLED (after I strengthened the test, first run survived); requeue cap removed KILLED; sentSince cap removed KILLED; staleness check removed KILLED; M1 bound raised KILLED (3 tests); remote-enable gate removed KILLED.

## REQUEST: two delta reviewers (risk 3)
Reviewers must be distinct from W836, W771, W789, W790 (the W789/W790 reviews are void at the new head). Scope: delta `426917c3..173c85b9` (merge commit is mechanical) with the consent-semantics checklist; check F3b opt-in default, the 15-minute `issuedAt` rule against transport retry timing, and that no flag or route changed. Review records bound to `173c85b90c7e9460fcbb544c1e18da67c7b09c64`. Please take it out of draft only after both. I do not merge.

Worktree `claude-w836-pr190` is removed after this push.

[creative-tools] none (library code, no UI).
