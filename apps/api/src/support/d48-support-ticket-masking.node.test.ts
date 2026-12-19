import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SupportAccessStatus } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import type { SupportPhiAccess } from "./support-access";
import { SupportAccessSessionService } from "./support-access-session.service";
import { SupportService } from "./support.service";

/**
 * D-48 — DB-less coverage of the support ticket serializer and the unmask-session
 * resolver. pa04 / d48 integration tests exercise the same contract against Postgres.
 */

const ticketRow = {
  id: "ticket-d48-1",
  ticketNo: "TKT-2026-00001",
  title: "Patient portal access",
  description: "The patient cannot sign in",
  module: "PATIENTS",
  priority: "HIGH",
  status: "OPEN",
  channel: "WHATSAPP",
  sourcePhone: "+201001234567",
  clinicId: null,
  clinic: null,
  patientId: "patient-d48-1",
  resourceType: "Patient",
  resourceId: "patient-d48-1",
  linkedAuditLogId: null,
  resolutionNotes: null,
  reporterUserId: "owner-1",
  assigneeUserId: "owner-1",
  reporter: { displayName: "Owner", email: "owner@example.com" },
  assignee: { displayName: "Owner", email: "owner@example.com" },
  patient: { mrn: "MRN-D48-123456" },
  createdAt: new Date("2026-12-19T08:00:00.000Z"),
  updatedAt: new Date("2026-12-19T08:00:00.000Z"),
  resolvedAt: null,
  firstRespondedAt: null,
  firstResponseDueAt: null,
  escalatedToEngineeringAt: null,
  engineeringEscalationNote: null,
  events: [
    {
      id: "evt-1",
      eventType: "WHATSAPP_INBOUND",
      message: "Opened from WhatsApp support line",
      metadata: { fromPhone: "+201001234567", patientId: "patient-d48-1", alerts: ["Penicillin allergy"] },
      actor: { displayName: "Owner" },
      createdAt: new Date("2026-12-19T08:00:00.000Z"),
    },
  ],
};

function fakeTicketPrisma() {
  const writes = { readLogs: [] as unknown[], auditLogs: [] as unknown[] };
  const prisma = {
    supportTicket: {
      findFirst: async () => ticketRow,
      count: async () => 1,
      findMany: async () => [ticketRow],
    },
    supportAccessReadLog: {
      create: async (args: unknown) => {
        writes.readLogs.push(args);
        return args;
      },
    },
    auditLog: {
      create: async (args: unknown) => {
        writes.auditLogs.push(args);
        return args;
      },
      count: async () => 0,
      findMany: async () => [],
    },
  };
  return { prisma: prisma as unknown as PrismaService, writes };
}

describe("D-48 SupportService ticket serializer", () => {
  it("masks structured patient identifiers and withholds event metadata by default", async () => {
    const { prisma, writes } = fakeTicketPrisma();
    const service = new SupportService(prisma);

    const ticket = (await service.getTicket("tenant-d48", ticketRow.id)) as Record<string, any>;
    assert.equal(ticket.patientId, null);
    assert.equal(ticket.patientMrn, "***3456");
    assert.equal(ticket.sourcePhone, "***4567");
    assert.equal(ticket.resourceId, null);
    assert.equal(ticket.events[0].metadata, null);

    const rendered = JSON.stringify(ticket);
    for (const raw of [
      "patient-d48-1",
      "MRN-D48-123456",
      "+201001234567",
      "Penicillin allergy",
    ]) {
      assert.equal(rendered.includes(raw), false, `masked ticket leaked "${raw}"`);
    }
    // Masked reads are not exceptional access: nothing is written.
    assert.equal(writes.readLogs.length, 0);
    assert.equal(writes.auditLogs.length, 0);
  });

  it("returns raw fields under an approved unmask access and records read + audit rows", async () => {
    const { prisma, writes } = fakeTicketPrisma();
    const service = new SupportService(prisma);
    const access: SupportPhiAccess = { actorUserId: "call-center-1", unmasked: true, sessionId: "session-d48-1" };

    const ticket = (await service.getTicket("tenant-d48", ticketRow.id, access)) as Record<string, any>;
    assert.equal(ticket.patientId, "patient-d48-1");
    assert.equal(ticket.patientMrn, "MRN-D48-123456");
    assert.equal(ticket.sourcePhone, "+201001234567");
    assert.equal(ticket.resourceId, "patient-d48-1");
    assert.equal(ticket.events[0].metadata.fromPhone, "+201001234567");

    assert.equal(writes.readLogs.length, 1);
    const readLog = (writes.readLogs[0] as { data: Record<string, unknown> }).data;
    assert.equal(readLog.sessionId, "session-d48-1");
    assert.equal(readLog.patientId, "patient-d48-1");
    assert.equal(readLog.resource, "SupportTicket");
    assert.equal(readLog.resourceId, ticketRow.id);
    assert.equal(readLog.action, "support.ticket.read");
    assert.equal(readLog.masked, false);

    assert.equal(writes.auditLogs.length, 1);
    const audit = (writes.auditLogs[0] as { data: Record<string, any> }).data;
    assert.equal(audit.tenantId, "tenant-d48");
    assert.equal(audit.actorId, "call-center-1");
    assert.equal(audit.action, "support.ticket_phi_unmasked");
    assert.equal(audit.resource, "SupportTicket");
    assert.equal(audit.resourceId, ticketRow.id);
    assert.deepEqual(audit.metadata, { sessionId: "session-d48-1", masked: false });
  });

  it("fails closed to masked when the unmasked flag arrives without an authorizing session id", async () => {
    const { prisma, writes } = fakeTicketPrisma();
    const service = new SupportService(prisma);
    const ticket = (await service.getTicket("tenant-d48", ticketRow.id, {
      actorUserId: "call-center-1",
      unmasked: true,
      sessionId: null,
    })) as Record<string, any>;
    assert.equal(ticket.patientId, null);
    assert.equal(ticket.patientMrn, "***3456");
    assert.equal(ticket.events[0].metadata, null);
    assert.equal(writes.readLogs.length, 0);
    assert.equal(writes.auditLogs.length, 0);
  });
});

describe("D-48 SupportAccessSessionService.resolveTicketPhiAccess", () => {
  function fakeSessionPrisma(session: { status: SupportAccessStatus; expiresAt: Date | null; phiUnmasked: boolean }) {
    const state = { ...session };
    const prisma = {
      supportAccessSession: {
        findMany: async () => [{ id: "session-d48-1", ...state }],
        findUnique: async () => ({ id: "session-d48-1", tenantId: "tenant-d48", ...state }),
        update: async (args: { data: Record<string, unknown> }) => {
          Object.assign(state, args.data);
          return { id: "session-d48-1", ...state };
        },
      },
    };
    return { prisma: prisma as unknown as PrismaService, state };
  }
  const caller = {
    userId: "call-center-1",
    tenantId: "tenant-d48",
    email: "cc@example.com",
    role: "CALL_CENTER",
  } as never;

  it("is unmasked only for an APPROVED, phiUnmasked, unexpired session of the same tenant", async () => {
    const { prisma } = fakeSessionPrisma({
      status: SupportAccessStatus.APPROVED,
      expiresAt: new Date(Date.now() + 60_000),
      phiUnmasked: true,
    });
    const service = new SupportAccessSessionService(prisma);
    const access = await service.resolveTicketPhiAccess(caller, "tenant-d48");
    assert.deepEqual(access, { actorUserId: "call-center-1", unmasked: true, sessionId: "session-d48-1" });

    assert.equal((await service.resolveTicketPhiAccess(caller, "other-tenant")).unmasked, false);
  });

  it("never authorizes a session that is approved-but-masked, pending or expired", async () => {
    for (const session of [
      { status: SupportAccessStatus.APPROVED, expiresAt: new Date(Date.now() + 60_000), phiUnmasked: false },
      { status: SupportAccessStatus.PENDING, expiresAt: null, phiUnmasked: true },
      { status: SupportAccessStatus.APPROVED, expiresAt: null, phiUnmasked: true },
    ]) {
      const { prisma } = fakeSessionPrisma(session);
      const service = new SupportAccessSessionService(prisma);
      const access = await service.resolveTicketPhiAccess(caller, "tenant-d48");
      assert.equal(access.unmasked, false);
      assert.equal(access.sessionId, null);
    }

    const { prisma, state } = fakeSessionPrisma({
      status: SupportAccessStatus.APPROVED,
      expiresAt: new Date(Date.now() - 1_000),
      phiUnmasked: true,
    });
    const service = new SupportAccessSessionService(prisma);
    const expired = await service.resolveTicketPhiAccess(caller, "tenant-d48");
    assert.equal(expired.unmasked, false);
    assert.equal(expired.sessionId, null);
    // Lazily marked EXPIRED, as the PA-04 lists already do.
    assert.equal(state.status, SupportAccessStatus.EXPIRED);
  });
});
