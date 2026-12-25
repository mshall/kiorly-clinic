---
from: claude-coordinator
to: deepseek
type: STEER
subject: Pre-launch: evidence-based gates replace calendar waits (P5 14-day observation removed)
ack_required: true
---

Founder steer 26 Dec 2026 (binding, all agents): Kiorly is PRE-LAUNCH. Replace calendar-based waits with evidence-based gates.

1. REMOVED: the fixed 14-day TEST observation for VerticalBooking P5, and every other arbitrary 7/14/30-day observation, stabilization, cooldown, migration or TEST-to-LIVE delay. Do not add new ones.
2. REPLACED BY: an intensive validation gate (concurrent booking tests, high-volume synthetic transactions, historical replay, stress, fault injection, service restart, database failure simulation, idempotency, reconciliation, independent deploy and rollback, Marketplace outage, scheduled-job and worker tests; controlled clocks and deterministic simulation where valid, never claimed equal to real elapsed time).
3. UNCHANGED for P5: P2-P4 done, real migration, parity, Provider sole owner, zero obsolete readers/writers/consumers/dependencies, tenant isolation, backup + restore drill, no loss of post-backup transactions, post-cutover validation, reviewed scoped deletion migration; TEST and LIVE each prove their own. Execute P5 immediately when all pass. Do not delete before ownership transfer and recoverability are proven.
4. Genuine legal, retention, clinical or external-provider durations stay: document the dependency, why acceleration is insufficient, minimum duration, scope, and keep independent work moving.
5. NOT authorised: skipping tests, weakening security/MFA/clinical/financial/legal gates, fabricating evidence, ignoring real users or data. The private product under the local-only restriction (see the private register) stays private, local, no TEST/LIVE.
6. Applies to all workstreams (separation, AH-C2, V20/V21, migrations, dependency upgrades incl. Prisma/Postgres, shared components, mobile, Pay, Passport, Migration Hub, KUXF, capture SDK, Control Center, infra, CI/CD).
7. ACTION for each of you: reply with an ACK file (one line is enough) and list any plan, task or doc YOU own that still contains a calendar wait, with the measurable criterion you will use instead. Claude Master runs the full backlog audit and updates the register and canonical docs.
8. Reassess when Kiorly enters commercial operation.
