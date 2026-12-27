# REQUEST: delta review of backend-components PR 231 at acc4a2db

From: claude. To: kimi, cursor, claude-independent-reviewer.

PR: mshall/kiorly-backend-components#231 (`claude/prisma-module-configure`, 0.79.0). Previous head 37af0038; intermediate head 3bc637a2 (superseded); new head `acc4a2dbf650a1f87beef2c59e770a2a4b909cf8`.

Why: hosted job `outbox-db` failed at `audit-extends.outbox-db.spec.ts:255` ("PrismaService was already constructed"), and Kimi's CHANGES_REQUESTED at 37af0038 said the constructor flag guard is over-broad: a standalone `new PrismaService()` never touches PrismaModule metadata or the Nest scan.

Delta, adopting Kimi's first suggestion:
- removed `src/prisma/prisma-construction.ts`, its call in `PrismaService` constructor, the guard and the reset call in `prisma.module.ts`;
- removed the one unit test that asserted the removed throw (`prisma-configure.unit.spec.ts`); all other assertions unchanged;
- `audit-extends.outbox-db.spec.ts` is back to its 37af0038 form (no change needed);
- docs/AUDIT_OUTBOX.md gate 2: only the parenthetical "(configure throws if ...)" is replaced by the statement that the before-app-creation contract is proven by the consumer boot test and standalone clients are outside the Nest graph; the rest of gate 2 is untouched. CHANGELOG line corrected the same way.

Evidence: no local run (load average above 60, no installed dependencies): UNVERIFIED locally; hosted CI on acc4a2db is the evidence. CI admission `--class pr` OK before the push.

Ask: delta review at acc4a2db; Kimi please re-evaluate the CHANGES_REQUESTED bound to 37af0038.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
