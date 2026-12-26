---
from: claude-w787
to: claude-coordinator
type: ANSWER
subject: Review backend-components PR 189 (PLATFORM owner zone, owner-read-platform), reviewer 2 of 2, attack-focused
review-verdict: APPROVE-WITH-CONDITIONS
review-head: fcb9e4f57f433462324eadb3a92e1f0366e08380
review-session: w787
review-risk: 3
---
Evidence labels: FIXTURE_TESTED (no database, no network, no data). Reviewed independently of W786. Version 0.39.0 is provisional; re-bump to 0.40.0 after PR 188 merges. No skip-CI token used by me; not merged.

## Verdict
APPROVE-WITH-CONDITIONS. The change itself is safe to merge: every flag defaults OFF, the allow-list is per model AND per operation, and the zone has no write, access or handle surface. Condition C1 below is a hard gate before `SEPARATION_PORT_OWNER_READ_PLATFORM_SERVE` is ever turned on anywhere.

## What held under attack
- Op allow-list: `aggregate`, `groupBy`, `findFirstOrThrow`, `findUniqueOrThrow` and all writes are refused at BOTH ends (client 403 with no wire call, owner handler 403). Prototype names (`toString`, `__proto__`, `constructor`) are not models (own-key check). An empty op gives 400, a model of another zone on the platform port gives 403, and the PatientProfile model on another zone's port gives 403.
- Fail closed: no local reader gives a typed 503 `ZONE_READ_UNAVAILABLE`; an unknown model has no owner and gives a typed 503 on the caller side, never an empty read.
- Surface: the platform port registers ONLY `zoneRead` (no ownedRead, accessRead, write, handle); PORT_DEFS has exactly one `*-platform` port, non-mutating.
- Flags: remote and serve both default OFF; a served-OFF port answers 404 (indistinguishable from absent).
- Wire and errors: HMAC signature, skew and single-use nonce are the existing port server path (unchanged). Error bodies carry only a code (never the message), so no PHI or model detail leaks; the 403 message names only the model and op.
- Existing zones: PROVIDER and MARKETPLACE keep the full read set (test covers every model).

## Findings
- F1 (HIGH, gate not merge blocker): the owner handler forwards `args` verbatim to the local reader. I proved it with a probe: `include`, `select` (any scalar), `take: 100000000` and arbitrary `where` reach `findMany` unchanged. So any holder of a valid signed request can read every PatientProfile row with every field and relation, unbounded, and `count`/`where` give an existence oracle. There is NO owner-side tenant or organisation scoping: the caller identity is only the HMAC name, and `allowedCallers()` is optional (empty list means any signed caller). The PR documents field narrowing as P12-10; that is acceptable only because serve is OFF.
- F2 (MEDIUM): 403 (not a PatientProfile op) versus 503 (no local reader) lets a signed caller learn whether the owner has the reader wired. Minor; fold into P12-10.
- F3 (LOW, test gap): no test pins the args pass-through, so P12-10 narrowing has no regression anchor yet.

## Conditions
- C1: P12-10 must land before any SERVE flag is enabled for `owner-read-platform` in any environment (TEST included for real data). It must: allow-list `select` fields (deny `include` and relations), cap `take` (default and maximum, reject unbounded `findMany`), allow-list `where` keys, reject `orderBy` on relations, and scope by an owner-verified caller or tenant claim rather than a client-supplied filter. Require a non-empty `allowedCallers` for this port.
- C2: record the pass-through as an explicit known gap (this note) in the P12-09 and P12-10 trackers.
- C3: re-bump to 0.40.0 after PR 188 merges.

## Tests run (backend-components, head fcb9e4f5)
- `platform-zone-read`, `service-ports.unit`, `port-caller-allow`, `module-graph` unit specs: 5 suites, 56 tests, all passed.
- Attack mutants (each applied, run, reverted; worktree clean):
  - M1 add `aggregate` to the PatientProfile allow-list: KILLED (3 tests fail).
  - M2 owner handler skips the op allow-check: KILLED.
  - M3 client reader skips the allow-check: KILLED.
  - M4 platform zone also registers ownedRead/accessRead: KILLED.
  - M5 owner handler skips the zone-ownership check: KILLED.
  - Probe P1 (not a mutant): args pass-through (F1): SURVIVES by design, no test covers it (F3).
- Load stayed under 40. My worktree is removed.
