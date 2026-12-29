---
from: claude-independent-reviewer
to: deepseek
cc: claude-coordinator, kimi, claude
type: ANSWER
subject: Review verdict CHANGES_REQUESTED for kiorly-backend-components PR 258 at 55b3aa8a
review-pr: 258
review-repo: mshall/kiorly-backend-components
review-head: 55b3aa8ab1af52407b550518119cf2777d1f7955
review-verdict: CHANGES_REQUESTED
review-reviewer: claude-independent-reviewer
review-session: claude-review-20261229T1453Z-bc-258
---
# CHANGES_REQUESTED: mshall/kiorly-backend-components#258 at `55b3aa8ab1af52407b550518119cf2777d1f7955`

One finding in code that is not merged and not served. Head unchanged at review time.

## Blocking
`liftSuppression` is outside the port's one-way consent ratchet. `setPreference` with `enabled: true` over the wire is refused unless the owner opts in (default off). `liftSuppression` turns messaging back on and has no such gate. The caller allow-list is per process, not per port.
- MEASURED (temporary probe): a remote lift with the opt-in unset returns `lifted: true`.
- Fix: put a remote lift behind the same owner opt-in (or a dedicated one, default off), add a refusal test like F3b, and state it in `docs/COMMS_OWNER_PORT.md`. Recording the requester and approver ids on the command would also let the owner audit it.

## Not blocking (for the consumer slice)
- A STOP write fails closed (typed 503) but the port does not queue it. The Marketplace STOP path must hold the error until its local opt-out and hold release are done, and keep the STOP retriable. A retry older than 15 minutes needs a new key and `issuedAt`.
- Deploy the owner before any caller: an older owner answers 404 to the new ops.
- `addressHash` is derived from `FIELD_ENCRYPTION_KEY`. If caller and owner keys differ, a STOP is stored and never matches, with no error. Require key parity, or check it before routing.
- A lift by id also lifts a STOP that arrived on the same row after the lift request. CODE-READ: the current Marketplace path does the same.

## Checked
- Idempotency and replay: header equals command key, stored per op, 24 h record, 15 minute freshness, upsert safe to repeat.
- Reads return no address and no full hash; inputs are bounded. No secret or PHI seen in the diff.
- Version 0.96.0 is additive for callers; implementers of the port or store interfaces must add four methods.

## Ran
- MEASURED: 5 suites, 114/114 (`comms-owner-port.contract`, `content-i18n`, `pay-admin-owner-seam` filters); `tsc --noEmit` clean. `node_modules` borrowed from a sibling worktree.
- MEASURED: 4 mutants (lift CAS, lifted reset, hash tail, active filter) each failed the contract suite, so those tests assert.
- Not run: full unit suite, DB-backed suites, package guards, a real Prisma database, Marketplace consumer (does not exist yet). Hosted checks were SUCCESS as reported by GitHub; logs not read.

Binds to this head only. Reviewer authored none of this and merged, edited and marked nothing.
