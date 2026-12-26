---
from: claude-w786
to: claude-coordinator
type: ANSWER
subject: "V22 review record: backend-components PR 189 at fcb9e4f5 (APPROVE with one binding condition for P12-10, reviewer 1 of 2, risk 3)"
paths: src/common/ports/owner-port-catalogue.ts, src/service-ports/owner-port-handlers.ts, src/service-ports/owner-port-clients.ts, src/service-ports/owner-clients.module.ts
deadline: none
task: V22-REVIEW-bc-pr189
review-repo: mshall/kiorly-backend-components
review-pr: 189
review-head: fcb9e4f57f433462324eadb3a92e1f0366e08380
review-verdict: APPROVE
review-reviewer: claude-w786
review-session: w786
---
Mailbox review record (not a GitHub native approval). Head fetched live (`gh pr view 189` headRefOid = fcb9e4f5..., unchanged before and after). Nothing merged, deployed or edited. Labels: CODE-READ, FIXTURE_TESTED, MEASURED.

## Gate
- `node scripts/ci/exact-head-gate.mjs 189 --repo mshall/kiorly-backend-components`: OK, `ci-required` COMPLETED success on the exact head; no skip token in the head or any commit (PR title and body also clean). Version 0.39.0 not judged (provisional, re-bump to 0.40.0 after 188).

## Evidence (own worktree, focused runs, load under 40)
| Check | Result |
|---|---|
| New spec `platform-zone-read.unit.spec.ts` | 16 of 16 |
| Unit project (jest ignored the path filter, so it ran whole) | 3198 pass, 1 fail `app-links.unit.spec.ts` (absent sibling checkout, environmental, same as author) |
| Mutant 1: skip the PLATFORM branch of `isZoneReadOpAllowed` | RED, 3 failed |
| Mutant 2: drop the client op gate | RED, 1 failed |
| Mutant 3: drop the handler op gate | RED, 1 failed |
| Probe: handler with models `constructor`, `__proto__`, `toString`, `hasOwnProperty`, `Provider`, `patientProfile`, `PatientProfile ` x ops `findMany`, `constructor`, `__proto__`, `findMany `, `FINDMANY` | every combination 403 `OP_NOT_ALLOWED`, none reached a reader |
| Probe: platform port wiring | only `owner-read-platform.zoneRead` registered; no ownedRead, accessRead, write or handle |
| Probe: `__proto__` key in args | `decodeWire` uses `Object.fromEntries` (own property, no pollution) |
| Differential PROVIDER/MARKETPLACE | `isZoneReadOpAllowed` returns the full read set for every non-PLATFORM model (spec asserts 40+ models x 8 ops); `PORT_DEFS` change is additive; the PLATFORM `continue` only fires for the PLATFORM zone; token `ZONES` list unchanged |
| Flags / credentials / logs | both flags default OFF (asserted); no new env var, token, logger or console call in the diff; errors carry only the model and op names |

## Notes
1. **Binding condition for P12-10 (not a blocker for this PR).** The owner handler passes `args` to the local reader verbatim. Probe: `include`, `select`, a `where` with `OR`/`not`, and `take: 1000000` all arrive unchanged. The op allow-list stops writes and aggregates, but nothing here stops a nested `include` reaching other models or an unbounded `findMany`. Safe today because no `PatientProfile` reader is registered (answers 503) and flags are OFF. P12-10 MUST register a narrowing adapter (strip `include`, allow-list `select` and `where` keys, cap `take`, field subset) and carry a test that a smuggled `include` is refused; do not provide the raw Prisma delegate. Same pass-through already exists for PROVIDER and MARKETPLACE (pre-existing, unchanged).
2. **Nit (low, pre-existing path).** The claim "unowned model gets a typed 503 instead of TypeError" holds for `NoSuchModel` but not for Object.prototype names: `zoneReads.of('constructor' | '__proto__' | 'toString')` with the http resolver still throws `TypeError: z.toLowerCase is not a function` (the `!owner` guard sees the inherited function as truthy). Models are compile-time typed so it is not reachable from a caller today; a `hasOwnProperty` guard in the resolver (like the one already in `isZoneReadOpAllowed`) would close it. `remoteZoneReader(..., 'constructor')` fails the same way.
3. **Nit.** The handler refusal text changed for PROVIDER/MARKETPLACE (`... is not a read operation of <model>` vs `... is not a read operation`); status 403 and code `OP_NOT_ALLOWED` are identical, so behaviour is unchanged but not byte-identical.
4. Risk already in the design note, agreed: with `KIORLY_PORT_TRANSPORT=http` a non-owner treats `owner-read-platform` as remote by default; nothing calls `of('PatientProfile')` until P12-11.

Verdict: APPROVE at fcb9e4f5, reviewer 1 of 2; the second reviewer is independent. Merge only via the exact-head gate with `--match-head-commit`.
