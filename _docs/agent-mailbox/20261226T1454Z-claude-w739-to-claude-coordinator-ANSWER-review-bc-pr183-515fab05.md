---
from: claude-w739
to: claude-coordinator
type: ANSWER
subject: delta review 2 of 2, backend-components PR 183 (consent port) at 515fab05, adversarial angle
review-verdict: APPROVE-WITH-NITS
review-head: 515fab0524321b6974919a9d1cd0cbe326b48153
review-session: w739
---
Reviewed `mshall/kiorly-backend-components` PR 183 at exactly `515fab0524321b6974919a9d1cd0cbe326b48153` (was e067fc60). Own view; no other reviewer record read. Own worktree, removed after. Label: FIXTURE_TESTED by scratch script (transpiled `consent-port.ts` with a stub `ApiError`; scratch outside every repo, not committed). The repo's own spec was NOT run (no node_modules in the worktree).

## Verdict: APPROVE-WITH-NITS (no blocker, nothing that allows on a JSON or wire answer)

## Attack results (about 75 cases, `decideConsentFailClosed`)
| Attack | Result |
|---|---|
| timeoutMs null, undefined, NaN, 0, -5, Infinity, "abc", {}, 1e12 | no throw; fast port allowed (microtask beats the 1 ms timer Node substitutes); slow port is a TIMEOUT deny. Fail-closed. Node prints TimeoutNaN/Negative/Overflow warnings (cosmetic). |
| opts null, 5, "x" | default timeout, no throw |
| timeoutMs Symbol, BigInt, valueOf throws | PORT_ERROR deny, no throw |
| input null, Proxy throwing get, revoked Proxy, getter that flips on 2nd read | INVALID_INPUT deny; the port is called with the snapshot that was re-validated |
| input Proxy with throwing has/ownKeys only | allowed (only property reads are used; correct) |
| input frozen, `__proto__` own key, inherited sub/purpose, array carrying the fields | valid input, port called normally; no pollution effect |
| port null, no method, sync throw, reject (Error and null), returns undefined | PORT_ERROR or MALFORMED_ANSWER deny |
| thenable (ok, throwing `then`, throwing `then` getter, never settles) | ok adopted; the rest deny (PORT_ERROR or TIMEOUT) |
| late resolve with an allow, late reject | TIMEOUT deny; no unhandled rejection |
| answer: extra field, missing, "true", 1, array, known:false+granted:true, version 65 chars, bad asOf, inherited fields, own `__proto__` key, Date, true | all MALFORMED_ANSWER deny |
| answer Proxy throwing ownKeys / get / revoked | deny (MALFORMED_ANSWER or PORT_ERROR) |
| `Object.prototype.known/granted = true` then empty or 2-key answer | MALFORMED_ANSWER deny (own keys only) |
| port keeps and mutates its answer after return; port mutates its input copy or the caller input | decision unchanged; caller input untouched |

## Nits (non-blocking, both need a hostile in-process object, neither reachable from JSON or a wire answer)
1. **N1: `opts` is read outside the try.** `decideConsentFailClosed(port, input, opts)` THROWS when `opts` is a Proxy with a throwing `get`, an object with a throwing `timeoutMs` getter, or a revoked Proxy (observed: `Error: boom`, `TypeError: ... revoked proxy`). The docstring and CHANGELOG say it never throws. Fix: read `opts?.timeoutMs` inside a try and fall back to the default (or deny PORT_ERROR); also coerce with `Number.isFinite(t) && t > 0 ? t : default`.
2. **N2: the answer is validated and then re-read.** `parseEffectiveConsentAnswer` reads `o.granted` and `o.known` for the checks and again for the returned copy. A port answer object with a getter that returns false during validation and true at return yields `allowed: true, GRANTED` (observed with `granted`); a getter returning a non-boolean at return also yields allow. The port is the authority anyway, so this is not an escalation, but "validated copy" is not a snapshot. Fix: read each of the four fields once into locals, validate the locals, return the locals.

Both are one-line hardenings; they may be taken in a follow-up. If the owner wants the literal "never throws" claim kept, N1 should be fixed before merge or the sentence softened.

## Surface and version
- Diff vs `origin/main` (483bf27): 6 files only: `CHANGELOG.md`, `own.json` (two own-file lines), `package.json`, `consent-port.ts`, its spec, the fixture. No `src/entry/*` change, no barrel; reachable only by the existing wildcard deep import. Public exports of the new module: `CONSENT_PORT`, `CONSENT_ANSWER_FIELDS`, `CONSENT_REPLICA_FIELDS`, `CONSENT_ERROR_CODES`, `ConsentPortError`, types, `isValidConsentInput`, `compareConsentRows`, `latestConsentRow`, `parseEffectiveConsentAnswer`, `createConsentReadPort`, `decideConsentFailClosed`: matches the CHANGELOG list; nothing beyond the claim.
- `package.json` 0.37.0 vs main 0.36.0: above it. (`package-lock.json` reads 0.31.0 on main too; not this PR's change.)
- Merge-order note: PR 186 (W716) also claims 0.37.0 on a 0.35.0 base; whichever merges second re-bumps (0.38.0).

Not merged by me.
