/**
 * S05-R003 check-in state machine, real Postgres, real FrontDeskService.checkIn and FrontDeskFlowService (synthetic organisation).
 * Valid predecessor (SCHEDULED) checks in, issues one ticket and stores actor + time in an audit row; CANCELLED, COMPLETED and NO_SHOW are refused
 * with CHECK_IN_TERMINAL_STATE and change nothing; a repeat check-in is an idempotent replay that adds no second audit row or ticket.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { buildThWorld, type ThWorld } from "../telehealth/th-test-kit";
import { FrontDeskFlowService } from "./front-desk-flow.service";
import { FrontDeskService } from "./front-desk.service";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = Object.assign(Object.create(FrontDeskService.prototype), {
  prisma,
  flow: new FrontDeskFlowService(prisma as unknown as PrismaService),
  featureFlags: { isEnabled: async () => false },
  commissionCharges: { onCheckIn: async () => undefined },
  deposits: { settleAppointmentDepositsTx: async () => undefined },
  trialEngine: { onQualifyingVisit: async () => undefined },
}) as FrontDeskService;
const suffix = `${Date.now()}`.slice(-8);

describe("S05-R003 check-in only from a valid predecessor, with actor and time", () => {
  let w: ThWorld;
  let desk: JwtUser;
  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, suffix);
    desk = { userId: w.doctor.row.id, tenantId: w.tenantId, email: "desk@example.com", role: "RECEPTIONIST", additionalRoles: [] } as unknown as JwtUser;
  });
  after(async () => {
    if (w) { await prisma.auditLog.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: w.tenantId } }).catch(() => undefined); await prisma.market.delete({ where: { id: w.marketId } }).catch(() => undefined); }
    await prisma.$disconnect();
  });
  const apt = (status: AppointmentStatus, i: number) =>
    prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: w.patient.id, clinicianId: w.doctor.row.id, startsAt: new Date(Date.now() + (i + 1) * 3_600_000), endsAt: new Date(Date.now() + (i + 1) * 3_600_000 + 1_800_000), feeAmount: 100, status } });
  const audits = (id: string) => prisma.auditLog.count({ where: { tenantId: w.tenantId, resourceId: id, action: "APPOINTMENT_CHECKED_IN" } });

  it("a scheduled appointment checks in once: one ticket, actor and time recorded, replay adds nothing", async () => {
    const a = await apt(AppointmentStatus.SCHEDULED, 0);
    const r = await svc.checkIn(w.tenantId, desk, a.id, {});
    assert.equal(r.status, "CHECKED_IN");
    assert.equal(r.queueTicketNumber, 1);
    const row = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: w.tenantId, resourceId: a.id, action: "APPOINTMENT_CHECKED_IN" } });
    assert.equal(row.actorId, desk.userId);
    assert.equal((row.metadata as { previousStatus: string }).previousStatus, "SCHEDULED");
    assert.equal((row.metadata as { checkedInAt: string }).checkedInAt, r.checkedInAt);
    const again = await svc.checkIn(w.tenantId, desk, a.id, {});
    assert.equal(again.queueTicketNumber, 1);
    assert.equal(await audits(a.id), 1);
  });

  for (const status of [AppointmentStatus.CANCELLED, AppointmentStatus.COMPLETED, AppointmentStatus.NO_SHOW] as const) {
    it(`${status} is terminal: check-in is refused and nothing changes`, async () => {
      const a = await apt(status, 3);
      await assert.rejects(() => svc.checkIn(w.tenantId, desk, a.id, {}), (e: { response?: { code?: string; status?: string } }) => e.response?.code === "CHECK_IN_TERMINAL_STATE" && e.response?.status === status);
      const after = await prisma.appointment.findUniqueOrThrow({ where: { id: a.id } });
      assert.equal(after.status, status);
      assert.equal(after.queueTicketNumber, null);
      assert.equal(await audits(a.id), 0);
    });
  }
});
