import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Gender, Prisma, SupportAccessStatus, SupportProductModule, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { TenantRoleNavTabsService } from "../user-nav-tabs/tenant-role-nav-tabs.service";
import { SupportAccessSessionService } from "./support-access-session.service";
import { SupportController } from "./support.controller";
import { SupportService } from "./support.service";

/**
 * D-48 — support staff receive the minimum operational information by default.
 * Structured patient identifiers in the support ticket and audit-tracking views are
 * masked/withheld unless the caller holds an APPROVED, unexpired, owner-authorized
 * unmasking session for the same tenant. Every unmasked read is audited.
 */

const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const access = new SupportAccessSessionService(prismaSvc);
const support = new SupportService(prismaSvc);
const navTabAccess = new NavTabAccessService(prismaSvc, new TenantRoleNavTabsService(prismaSvc));
const controller = new SupportController(support, navTabAccess, access);

/** Awaits a rejected Nest exception, asserting its type and (optionally) a substring of its body. */
async function expectHttpError<T extends Error>(
  fn: () => Promise<unknown>,
  ctor: new (...args: never[]) => T,
  expected?: string,
): Promise<T> {
  let caught: unknown;
  try {
    await fn();
  } catch (error) {
    caught = error;
  }
  assert.ok(
    caught instanceof ctor,
    `expected ${ctor.name}, got ${caught instanceof Error ? `${caught.name}: ${caught.message}` : String(caught)}`,
  );
  const error = caught as T;
  if (expected) {
    const response = (error as { getResponse?: () => unknown }).getResponse?.();
    const text = typeof response === "string" ? response : JSON.stringify(response ?? error.message);
    assert.ok(text.includes(expected), `expected "${expected}" in "${text}"`);
  }
  return error;
}

describe("D-48 support ticket masking with justified, time-limited, audited unmasking", () => {
  const suffix = `d48-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  let tenantId: string;
  let otherTenantId: string;
  let owner: JwtUser;
  let tenantAdmin: JwtUser;
  let callCenter: JwtUser;
  let otherCallCenter: JwtUser;
  let receptionist: JwtUser;
  let otherOwner: JwtUser;
  let patientId: string;
  let patientMrn: string;
  let patientPhone: string;
  let patientNationalId: string;
  let patientEmail: string;
  let ticketId: string;

  const maskedMrn = () => `***${patientMrn.slice(-4)}`;
  const maskedPhone = () => `***${patientPhone.replace(/\D/g, "").slice(-4)}`;

  async function makeUser(
    tid: string,
    role: UserRole,
    label: string,
    isTenantOwner = false,
  ): Promise<JwtUser> {
    const row = await prisma.user.create({
      data: {
        tenantId: tid,
        email: `${label}-${suffix}@example.com`,
        passwordHash: "x",
        displayName: `${label} D48`,
        role,
        isTenantOwner,
      },
    });
    return {
      userId: row.id,
      tenantId: row.tenantId,
      email: row.email,
      role: row.role,
      additionalRoles: [],
      isTenantOwner: Boolean(row.isTenantOwner),
    };
  }

  before(async () => {
    await prisma.$connect();

    const tenant = await prisma.tenant.create({
      data: { name: `D48 Support ${suffix}`, nameAr: `D48 Support ${suffix}`, baseCurrency: "EGP", deploymentCell: "frankfurt" },
    });
    tenantId = tenant.id;
    const otherTenant = await prisma.tenant.create({
      data: { name: `D48 Other ${suffix}`, nameAr: `D48 Other ${suffix}`, baseCurrency: "EGP", deploymentCell: "frankfurt" },
    });
    otherTenantId = otherTenant.id;

    owner = await makeUser(tenantId, UserRole.GROUP_ADMIN, "owner", true);
    tenantAdmin = await makeUser(tenantId, UserRole.GROUP_ADMIN, "tenant-admin");
    callCenter = await makeUser(tenantId, UserRole.CALL_CENTER, "call-center");
    otherCallCenter = await makeUser(tenantId, UserRole.CALL_CENTER, "call-center-two");
    receptionist = await makeUser(tenantId, UserRole.RECEPTIONIST, "receptionist");
    otherOwner = await makeUser(otherTenantId, UserRole.GROUP_ADMIN, "other-owner", true);

    const patient = await prisma.patient.create({
      data: {
        tenantId,
        mrn: `MRN-D48-${suffix.slice(-10)}`,
        firstNameEn: "Sara",
        lastNameEn: "Hassan",
        firstNameAr: "سارة",
        lastNameAr: "حسن",
        phone: "+201001234567",
        nationalId: "29801011234567",
        email: `sara.${suffix}@example.com`,
        gender: Gender.F,
        dob: new Date("1998-01-01"),
      },
    });
    patientId = patient.id;
    patientMrn = patient.mrn;
    patientPhone = patient.phone ?? "";
    patientNationalId = patient.nationalId ?? "";
    patientEmail = patient.email ?? "";

    const created = await support.createTicket(tenantId, owner, {
      title: "Portal login fails for patient",
      description: "Reporter says the patient cannot sign in to the portal. Prose may carry free text.",
      module: SupportProductModule.PATIENTS,
      priority: "HIGH",
      patientId,
      resourceType: "Patient",
      resourceId: patientId,
    });
    assert.ok(created);
    ticketId = created.id;
    await prisma.supportTicket.update({ where: { id: ticketId }, data: { sourcePhone: patientPhone } });
    await prisma.supportTicketEvent.create({
      data: {
        ticketId,
        actorUserId: owner.userId,
        eventType: "WHATSAPP_INBOUND",
        message: "Opened from WhatsApp support line",
        metadata: {
          providerMessageId: `wamid-${suffix}`,
          fromPhone: patientPhone,
          patientId,
          patientMrn,
          alerts: ["Penicillin allergy"],
        } as Prisma.InputJsonValue,
      },
    });
    // A tenant audit row whose metadata carries patient identity and a clinical hint.
    await prisma.auditLog.create({
      data: {
        tenantId,
        actorId: owner.userId,
        action: "encounter.override",
        resource: "Encounter",
        resourceId: patientId,
        patientId,
        patientMrn,
        metadata: {
          patientId,
          phone: patientPhone,
          mrn: patientMrn,
          drugName: "Amoxicillin",
          count: 2,
        } as Prisma.InputJsonValue,
      },
    });
  });

  // Every test starts with no APPROVED/PENDING session so the next test sees the masked default.
  afterEach(async () => {
    await prisma.supportAccessSession.updateMany({
      where: {
        tenantId: { in: [tenantId, otherTenantId] },
        status: { in: [SupportAccessStatus.APPROVED, SupportAccessStatus.PENDING] },
      },
      data: { status: SupportAccessStatus.REVOKED },
    });
  });

  after(async () => {
    const tenantIds = [tenantId, otherTenantId];
    await prisma.auditLog.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await prisma.supportAccessReadLog.deleteMany({ where: { session: { tenantId: { in: tenantIds } } } });
    await prisma.supportAccessSession.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await prisma.supportTicketEvent.deleteMany({ where: { ticket: { tenantId: { in: tenantIds } } } });
    await prisma.supportTicket.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await prisma.patient.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await prisma.user.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
    await prisma.$disconnect();
  });

  it("masks structured patient identifiers on ticket list and detail by default (staff and owner)", async () => {
    const list = await controller.listTickets(callCenter, "1", "50");
    const item = (list.items as unknown as Array<Record<string, any>>).find((t) => t.id === ticketId);
    assert.ok(item);
    assert.equal(item.patientId, null);
    assert.equal(item.patientMrn, maskedMrn());
    assert.equal(item.sourcePhone, maskedPhone());
    assert.equal(item.resourceType, "Patient");
    assert.equal(item.resourceId, null);
    assert.ok(item.ticketNo);
    const renderedList = JSON.stringify(item);
    for (const raw of [patientId, patientMrn, patientPhone, patientNationalId, patientEmail]) {
      assert.equal(renderedList.includes(raw), false, `masked ticket list leaked "${raw}"`);
    }

    const detail = (await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>;
    assert.equal(detail.patientId, null);
    assert.equal(detail.patientMrn, maskedMrn());
    assert.equal(detail.sourcePhone, maskedPhone());
    assert.equal(detail.resourceId, null);
    const event = (detail.events as Array<Record<string, any>>).find((e) => e.eventType === "WHATSAPP_INBOUND");
    assert.ok(event);
    // Event metadata can carry the WhatsApp sender phone, patient references or clinical hints: withheld entirely.
    assert.equal(event.metadata, null);
    const renderedDetail = JSON.stringify(detail);
    for (const raw of [patientId, patientMrn, patientPhone, patientNationalId, patientEmail, "Penicillin allergy"]) {
      assert.equal(renderedDetail.includes(raw), false, `masked ticket detail leaked "${raw}"`);
    }
    // Free-text ticket prose stays as operational content (documented residual).
    assert.ok(detail.description.includes("portal"));

    // The tenant owner has no unmask session either, so their default view is masked too.
    const ownerView = (await controller.getTicket(owner, ticketId)) as unknown as Record<string, any>;
    assert.equal(ownerView.patientId, null);
    assert.equal(ownerView.patientMrn, maskedMrn());
    assert.equal(ownerView.sourcePhone, maskedPhone());
    assert.equal(await prisma.auditLog.count({ where: { tenantId, action: "support.ticket_phi_unmasked" } }), 0);
  });

  it("withholds audit metadata and resource ids in the support tracking view by default", async () => {
    const logs = await controller.trackingLogs(callCenter, "1", "50", undefined, "encounter.override");
    const row = (logs.items as unknown as Array<Record<string, any>>).find((r) => r.action === "encounter.override");
    assert.ok(row);
    assert.equal(row.resourceId, null);
    assert.equal(row.metadata, null);
    assert.ok(row.resolution?.summary);
    const rendered = JSON.stringify(row);
    for (const raw of [patientId, patientMrn, patientPhone, patientNationalId, "Amoxicillin"]) {
      assert.equal(rendered.includes(raw), false, `masked tracking view leaked "${raw}"`);
    }
  });

  it("requires a justified request from a support-role member and keeps masking while pending", async () => {
    await expectHttpError(
      () => controller.requestTicketUnmask(callCenter, { reason: "   " }),
      BadRequestException,
      "reason is required",
    );
    await expectHttpError(
      () => controller.requestTicketUnmask(receptionist, { reason: "Receptionist wants raw data" }),
      ForbiddenException,
      "You do not have access to customer support tools",
    );

    const req = await controller.requestTicketUnmask(callCenter, {
      reason: "Diagnose portal login ticket for the patient",
      durationMinutes: 30,
    });
    assert.equal(req.status, SupportAccessStatus.PENDING);
    assert.equal(req.tenantId, tenantId);
    assert.equal(req.requesterUserId, callCenter.userId);
    assert.equal(req.requestedUnmaskPhi, true);
    assert.equal(req.phiUnmasked, false);
    assert.equal(req.durationMinutes, 30);
    assert.equal(req.expiresAt, null);

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.ticket_unmask_requested", resourceId: req.id },
    });
    assert.ok(audit);
    assert.deepEqual(audit.metadata, {
      reason: "Diagnose portal login ticket for the patient",
      durationMinutes: 30,
      requestedUnmaskPhi: true,
      scope: "support_tickets",
    });

    // Pending is not approved: the ticket stays masked, and no unmasked-read audit row exists yet.
    const pendingView = (await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>;
    assert.equal(pendingView.patientId, null);
    assert.equal(pendingView.patientMrn, maskedMrn());
    assert.equal(pendingView.events.find((e: any) => e.eventType === "WHATSAPP_INBOUND").metadata, null);
    assert.equal(await prisma.auditLog.count({ where: { tenantId, action: "support.ticket_phi_unmasked" } }), 0);
  });

  it("only the owning tenant's owner/admin can decide, the requester can never self-approve, and denied or masked approvals stay masked", async () => {
    const req1 = await controller.requestTicketUnmask(callCenter, {
      reason: "Need raw patient MRN to debug portal login",
      durationMinutes: 20,
    });

    for (const intruder of [callCenter, otherCallCenter, receptionist, otherOwner]) {
      await expectHttpError(
        () => access.decide(intruder, req1.id, { approved: true, allowUnmaskPhi: true }),
        ForbiddenException,
        "Only the organization owner/admin",
      );
    }
    const pending = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req1.id } });
    assert.equal(pending.status, SupportAccessStatus.PENDING);
    assert.equal(pending.approverUserId, null);
    assert.equal(pending.expiresAt, null);

    // Approval without allowUnmaskPhi grants session access but never PHI unmasking.
    const maskedApproval = await access.decide(owner, req1.id, { approved: true, allowUnmaskPhi: false });
    assert.equal(maskedApproval.status, SupportAccessStatus.APPROVED);
    assert.equal(maskedApproval.phiUnmasked, false);
    const afterMaskedApproval = (await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>;
    assert.equal(afterMaskedApproval.patientId, null);
    assert.equal(afterMaskedApproval.patientMrn, maskedMrn());
    assert.equal(await prisma.auditLog.count({ where: { tenantId, action: "support.ticket_phi_unmasked" } }), 0);

    // Denial is audited and keeps the masked view.
    const req2 = await controller.requestTicketUnmask(callCenter, { reason: "Denied request" });
    const denied = await access.decide(owner, req2.id, { approved: false });
    assert.equal(denied.status, SupportAccessStatus.DENIED);
    assert.equal(denied.phiUnmasked, false);
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId, action: "support.access_denied", resourceId: req2.id } }));
    assert.equal(((await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>).patientId, null);

    // Separation of duties: a group admin who raised a request cannot approve it themselves.
    const selfReq = await controller.requestTicketUnmask(tenantAdmin, { reason: "Admin self request", durationMinutes: 15 });
    await expectHttpError(
      () => access.decide(tenantAdmin, selfReq.id, { approved: true, allowUnmaskPhi: true }),
      ForbiddenException,
      "cannot be decided by its requester",
    );
    assert.equal(
      (await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: selfReq.id } })).status,
      SupportAccessStatus.PENDING,
    );

    // Another authorized admin (the owner) can approve that request; it unmask only its requester.
    const approvedByOwner = await access.decide(owner, selfReq.id, { approved: true, allowUnmaskPhi: true });
    assert.equal(approvedByOwner.status, SupportAccessStatus.APPROVED);
    assert.equal(approvedByOwner.phiUnmasked, true);
    assert.equal(((await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>).patientId, null);
    assert.equal(((await controller.getTicket(tenantAdmin, ticketId)) as unknown as Record<string, any>).patientId, patientId);
  });

  it("returns raw ticket fields only to the approved requester until revoked, and audits every unmasked read", async () => {
    const req = await controller.requestTicketUnmask(callCenter, {
      reason: "Verify patient identity for portal fix",
      durationMinutes: 30,
    });
    const beforeMs = Date.now();
    const approved = await access.decide(owner, req.id, { approved: true, allowUnmaskPhi: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.equal(approved.phiUnmasked, true);
    assert.equal(approved.approverUserId, owner.userId);
    assert.ok(approved.expiresAt);
    const expiresMs = Date.parse(approved.expiresAt);
    assert.ok(expiresMs > beforeMs);
    assert.ok(expiresMs <= Date.now() + 30 * 60_000 + 5_000);
    const approvalAudit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.access_approved", resourceId: req.id },
    });
    assert.ok(approvalAudit);
    assert.equal((approvalAudit.metadata as Record<string, unknown>).phiUnmasked, true);

    // The approved requester sees raw structured fields on detail and list.
    const detail = (await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>;
    assert.equal(detail.patientId, patientId);
    assert.equal(detail.patientMrn, patientMrn);
    assert.equal(detail.sourcePhone, patientPhone);
    assert.equal(detail.resourceId, patientId);
    const event = (detail.events as Array<Record<string, any>>).find((e) => e.eventType === "WHATSAPP_INBOUND");
    assert.ok(event);
    assert.equal(event.metadata.fromPhone, patientPhone);
    assert.equal(event.metadata.patientId, patientId);
    assert.equal(event.metadata.alerts[0], "Penicillin allergy");

    const list = await controller.listTickets(callCenter, "1", "50");
    const item = (list.items as unknown as Array<Record<string, any>>).find((t) => t.id === ticketId);
    assert.ok(item);
    assert.equal(item.patientMrn, patientMrn);
    assert.equal(item.sourcePhone, patientPhone);
    assert.equal(item.patientId, patientId);

    // Other support staff and the owner remain masked: the grant is personal to the requester.
    assert.equal(((await controller.getTicket(otherCallCenter, ticketId)) as unknown as Record<string, any>).patientId, null);
    assert.equal(((await controller.getTicket(owner, ticketId)) as unknown as Record<string, any>).patientId, null);

    // Every unmasked ticket read is audited: one detail read + one list read above.
    const auditRows = await prisma.auditLog.findMany({
      where: { tenantId, action: "support.ticket_phi_unmasked", resourceId: ticketId },
    });
    const mine = auditRows.filter((a) => (a.metadata as Record<string, unknown> | null)?.sessionId === approved.id);
    assert.equal(mine.length, 2);
    assert.equal((mine[0].metadata as Record<string, unknown>).masked, false);
    assert.equal(mine[0].actorId, callCenter.userId);
    const readLogs = await prisma.supportAccessReadLog.findMany({ where: { sessionId: approved.id } });
    assert.equal(readLogs.length, 2);
    for (const r of readLogs) {
      assert.equal(r.masked, false);
      assert.equal(r.patientId, patientId);
      assert.equal(r.resource, "SupportTicket");
      assert.equal(r.resourceId, ticketId);
      assert.equal(r.action, "support.ticket.read");
    }

    // The same session unlocks raw tracking-log metadata, audited once per read.
    const logs = await controller.trackingLogs(callCenter, "1", "50", undefined, "encounter.override");
    const row = (logs.items as unknown as Array<Record<string, any>>).find((r) => r.action === "encounter.override");
    assert.ok(row);
    assert.equal(row.resourceId, patientId);
    assert.equal(row.metadata.phone, patientPhone);
    assert.equal(row.metadata.patientId, patientId);
    const trackingAudits = await prisma.auditLog.findMany({
      where: { tenantId, action: "support.tracking_logs_phi_viewed" },
    });
    assert.equal(
      trackingAudits.filter((a) => (a.metadata as Record<string, unknown> | null)?.sessionId === approved.id).length,
      1,
    );

    // Owner revoke ends the exceptional access immediately.
    const revoked = await access.revoke(owner, approved.id);
    assert.equal(revoked.status, SupportAccessStatus.REVOKED);
    const afterRevoke = (await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>;
    assert.equal(afterRevoke.patientId, null);
    assert.equal(afterRevoke.patientMrn, maskedMrn());
    assert.equal(afterRevoke.sourcePhone, maskedPhone());
    assert.equal(afterRevoke.events.find((e: any) => e.eventType === "WHATSAPP_INBOUND").metadata, null);
  });

  it("falls back to masked once the unmask session expires and marks it EXPIRED", async () => {
    const req = await controller.requestTicketUnmask(callCenter, { reason: "Short expiry check", durationMinutes: 15 });
    const approved = await access.decide(owner, req.id, { approved: true, allowUnmaskPhi: true });
    assert.equal(((await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>).patientId, patientId);

    await prisma.supportAccessSession.update({
      where: { id: approved.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const resolved = await access.resolveTicketPhiAccess(callCenter, tenantId);
    assert.equal(resolved.unmasked, false);
    assert.equal(resolved.sessionId, null);
    assert.equal(
      (await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: approved.id } })).status,
      SupportAccessStatus.EXPIRED,
    );

    const view = (await controller.getTicket(callCenter, ticketId)) as unknown as Record<string, any>;
    assert.equal(view.patientId, null);
    assert.equal(view.patientMrn, maskedMrn());
    assert.equal(view.sourcePhone, maskedPhone());
    assert.equal(view.events.find((e: any) => e.eventType === "WHATSAPP_INBOUND").metadata, null);
  });

  it("lists a user's own unmask requests, enforces tenant isolation, and lets the requester withdraw", async () => {
    const req = await controller.requestTicketUnmask(callCenter, { reason: "Mine only", durationMinutes: 15 });
    const mine = await controller.listMyTicketUnmaskRequests(callCenter);
    assert.ok(mine.some((r) => r.id === req.id));
    const others = await controller.listMyTicketUnmaskRequests(otherCallCenter);
    assert.equal(others.some((r) => r.id === req.id), false);
    await expectHttpError(
      () => controller.listMyTicketUnmaskRequests(receptionist),
      ForbiddenException,
      "You do not have access to customer support tools",
    );

    // Another tenant's staff cannot open this tenant's ticket at all.
    await expectHttpError(
      () => controller.getTicket(otherOwner, ticketId),
      NotFoundException,
      "Support ticket not found",
    );

    // The requester can withdraw their own pending request; it can then no longer be approved.
    const withdrawn = await access.revoke(callCenter, req.id);
    assert.equal(withdrawn.status, SupportAccessStatus.REVOKED);
    await expectHttpError(
      () => access.decide(owner, req.id, { approved: true, allowUnmaskPhi: true }),
      BadRequestException,
      "Request is no longer pending",
    );

    // A cross-tenant owner can neither decide nor gain an unmasked ticket view.
    const req2 = await controller.requestTicketUnmask(callCenter, { reason: "Cross tenant decide", durationMinutes: 15 });
    await expectHttpError(
      () => access.decide(otherOwner, req2.id, { approved: true, allowUnmaskPhi: true }),
      ForbiddenException,
      "Only the organization owner/admin",
    );
    const cross = await access.resolveTicketPhiAccess(otherOwner, tenantId);
    assert.equal(cross.unmasked, false);
    assert.equal(cross.sessionId, null);
  });
});
