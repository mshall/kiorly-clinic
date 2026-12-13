import { Prisma } from "@prisma/client";
import { commsClient } from "@kiorly/engines";

type Db = Pick<Prisma.TransactionClient, "commsOutbox" | "$queryRaw" | "$executeRaw">;
type Row = commsClient.CommsOutboxRow;

const toRow = (r: { id: string; tenantId: string; idempotencyKey: string; purpose: string; request: unknown; state: string; attempts: number; nextAttemptAt: Date; expiresAt: Date; leaseUntil: Date; communicationId: string | null; acceptStatus: string | null; lastError: string | null; createdAt: Date }): Row => ({
  id: r.id, orgId: r.tenantId, idempotencyKey: r.idempotencyKey, purpose: r.purpose, request: r.request as commsClient.CommsRequest,
  state: r.state as Row["state"], attempts: r.attempts, nextAttemptAt: r.nextAttemptAt.getTime(), expiresAt: r.expiresAt.getTime(), leaseUntil: r.leaseUntil.getTime(),
  ...(r.communicationId ? { communicationId: r.communicationId } : {}), ...(r.acceptStatus ? { acceptStatus: r.acceptStatus } : {}), ...(r.lastError ? { lastError: r.lastError } : {}), createdAt: r.createdAt.getTime(),
});

/**
 * ADR-101: the engine's CommsOutboxStore port over the Clinic's Prisma model `CommsOutbox` (tenantId = hub orgId).
 * enqueue is insert-unless-exists on (tenantId, idempotencyKey) and can run inside the caller's transaction; claimDue takes a lease with
 * FOR UPDATE SKIP LOCKED so several API instances never claim the same row.
 */
export class PrismaCommsOutboxStore implements commsClient.CommsOutboxStore {
  constructor(private readonly db: Db) {}

  async enqueue(row: Row): Promise<{ id: string; duplicate: boolean }> {
    const existing = await this.db.commsOutbox.findUnique({ where: { tenantId_idempotencyKey: { tenantId: row.orgId, idempotencyKey: row.idempotencyKey } }, select: { id: true } });
    if (existing) return { id: existing.id, duplicate: true };
    try {
      await this.db.commsOutbox.create({
        data: { id: row.id, tenantId: row.orgId, idempotencyKey: row.idempotencyKey, purpose: row.purpose, request: row.request as unknown as Prisma.InputJsonValue, state: row.state, attempts: row.attempts, nextAttemptAt: new Date(row.nextAttemptAt), expiresAt: new Date(row.expiresAt), leaseUntil: new Date(row.leaseUntil) },
      });
      return { id: row.id, duplicate: false };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const d = await this.db.commsOutbox.findUniqueOrThrow({ where: { tenantId_idempotencyKey: { tenantId: row.orgId, idempotencyKey: row.idempotencyKey } }, select: { id: true } });
        return { id: d.id, duplicate: true };
      }
      throw e;
    }
  }

  async claimDue(now: number, limit: number, leaseMs: number): Promise<Row[]> {
    const at = new Date(now);
    const until = new Date(now + leaseMs);
    const rows = await this.db.$queryRaw<Parameters<typeof toRow>[0][]>`
      UPDATE "CommsOutbox" SET "leaseUntil" = ${until}, "updatedAt" = now()
      WHERE "id" IN (
        SELECT "id" FROM "CommsOutbox"
        WHERE "state" = 'PENDING' AND "nextAttemptAt" <= ${at} AND "leaseUntil" <= ${at}
        ORDER BY "nextAttemptAt", "createdAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
      RETURNING "id", "tenantId", "idempotencyKey", "purpose", "request", "state", "attempts", "nextAttemptAt", "expiresAt", "leaseUntil", "communicationId", "acceptStatus", "lastError", "createdAt"`;
    return rows.map(toRow);
  }

  async update(id: string, patch: Partial<Pick<Row, "state" | "attempts" | "nextAttemptAt" | "leaseUntil" | "communicationId" | "acceptStatus" | "lastError">>): Promise<void> {
    await this.db.commsOutbox.update({
      where: { id },
      data: {
        ...(patch.state ? { state: patch.state } : {}),
        ...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
        ...(patch.nextAttemptAt !== undefined ? { nextAttemptAt: new Date(patch.nextAttemptAt) } : {}),
        ...(patch.leaseUntil !== undefined ? { leaseUntil: new Date(patch.leaseUntil) } : {}),
        ...(patch.communicationId !== undefined ? { communicationId: patch.communicationId } : {}),
        ...(patch.acceptStatus !== undefined ? { acceptStatus: patch.acceptStatus } : {}),
        ...(patch.lastError !== undefined ? { lastError: patch.lastError?.slice(0, 200) } : {}),
      },
    });
    // F4b: a final OTP row never keeps the code or the phone: only the opaque recipient ref and kind remain (other purposes: 7-day purge)
    if (patch.state && patch.state !== "PENDING") {
      await this.db.$executeRaw`UPDATE "CommsOutbox" SET "request" = ("request" - 'variables') || jsonb_build_object('recipient', jsonb_build_object('ref', "request"->'recipient'->'ref', 'kind', "request"->'recipient'->'kind')) WHERE "id" = ${id} AND "purpose" = 'OTP'`;
    }
  }

  async get(id: string): Promise<Row | null> {
    const r = await this.db.commsOutbox.findUnique({ where: { id } });
    return r ? toRow(r) : null;
  }
}
