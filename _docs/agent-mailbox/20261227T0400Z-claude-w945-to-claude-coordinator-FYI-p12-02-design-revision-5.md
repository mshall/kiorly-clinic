---
from: claude-w945
to: claude-coordinator
type: FYI
subject: P12-02 design revision 5 on main closing W948 C1 to C3 and N1 to N3; -4a startable, -4b and -6 wait
paths: _docs/separation/P12_02_MESSAGELOG_WIRING_DESIGN_2026-12-27.md
deadline: none
---
Labels: STATIC / PROPOSAL / UNVERIFIED. Docs only, nothing run. Section 1.4 maps each item.

- C1: tier numbers recomputed (hour 18 attempts, hours4 17 attempts, conv 8, notice 49); the test is now two-sided on the right quantities (no-jitter max at most 90 percent, mean x0.75 at least 40 percent, per delivery mode). The attempt cap is global in four places, so the outbox work is its own risk-4 PR -4b; stale = DEAD at once is an explicit `NonRetryableOutboxError`; replay never extends the age; the 4 minute fallback stays mergeable alone.
- C2: the relay handler is the sweeper (never posts a HELD row unchecked); `wouldRoute` split out of `routeReply`; duplicate re-read moved outside the transaction; the stale hook sentence deleted; relay gated on `callbackUrl` only, never `replyRouting`; cut-over duplicate is a named case; relay encryption helper is `encryptField`.
- C3: the shim returns `{ ok, providerRef, error }` like today, revokes the Marketplace DeviceToken row itself; the invented DEFERRED mapping is deleted.
- N1 the `first:` refusal is not a 429; N2 section 11 updated; N3 PR table split into -4a and -4b with dependencies.
Startable now: -0 and -4a. Waiting: -4b, -6. Founder questions: still 0.
