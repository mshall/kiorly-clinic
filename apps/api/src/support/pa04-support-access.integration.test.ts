import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Gender, SupportAccessStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { SupportAccessSessionService } from "./support-access-session.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { assertSupportAccess, assertSupportMutate, canUseSupport } from "./support-access";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { TenantRoleNavTabsService } from "../user-nav-tabs/tenant-role-nav-tabs.service";

const prisma = createPrismaClient();
const prismaSvc = prisma as unknown as PrismaService;
const access = new SupportAccessSessionService(prismaSvc);
const navTabAccess = new NavTabAccessService(prismaSvc, new TenantRoleNavTabsService(prismaSvc));

function jwtUser(row: {
  id: string;
  tenantId: string | null;
  email: string;
  role: UserRole;
  additionalRoles?: UserRole[];
  isTenantOwner?: boolean;
}): JwtUser {
  return {
    userId: row.id,
    tenantId: row.tenantId,
    email: row.email,
    role: row.role,
    additionalRoles: row.additionalRoles ?? [],
    isTenantOwner: Boolean(row.isTenantOwner),
  };
}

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

describe("PA-04 support access with consent & audit", () => {
  const suffix = `pa04-${Date.now()}`;
  let platformUser: JwtUser;
  let otherPlatformUser: JwtUser;
  let owner: JwtUser;
  let tenantAdmin: JwtUser;
  let otherOwner: JwtUser;
  let staffReceptionist: JwtUser;
  let staffPhysician: JwtUser;
  let staffCallCenter: JwtUser;
  let tenantId: string;
  let otherTenantId: string;
  let patientId: string;
  let otherPatientId: string;

  before(async () => {
    await prisma.$connect();
    const platform = await prisma.user.findFirst({
      where: { role: UserRole.PLATFORM_SUPER_ADMIN },
      orderBy: { createdAt: "asc" },
    });
    assert.ok(platform);
    platformUser = jwtUser(platform);

    const otherPlatformRow = await prisma.user.create({
      data: {
        email: `platform2-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Platform Two PA04",
        role: UserRole.PLATFORM_SUPER_ADMIN,
      },
    });
    otherPlatformUser = jwtUser(otherPlatformRow);

    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const tenant = await prisma.tenant.create({
      data: {
        name: `Support ${suffix}`,
        nameAr: `Support ${suffix}`,
        baseCurrency: "EGP",
        marketId: market.id,
        deploymentCell: "frankfurt",
      },
    });
    tenantId = tenant.id;
    const ownerRow = await prisma.user.create({
      data: {
        tenantId,
        email: `owner-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Owner PA04",
        role: UserRole.GROUP_ADMIN,
        isTenantOwner: true,
      },
    });
    owner = jwtUser(ownerRow);

    const adminRow = await prisma.user.create({
      data: {
        tenantId,
        email: `admin-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Group Admin PA04",
        role: UserRole.GROUP_ADMIN,
        isTenantOwner: false,
      },
    });
    tenantAdmin = jwtUser(adminRow);

    const receptionistRow = await prisma.user.create({
      data: {
        tenantId,
        email: `receptionist-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Receptionist PA04",
        role: UserRole.RECEPTIONIST,
      },
    });
    staffReceptionist = jwtUser(receptionistRow);

    const physicianRow = await prisma.user.create({
      data: {
        tenantId,
        email: `physician-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Physician PA04",
        role: UserRole.PHYSICIAN,
      },
    });
    staffPhysician = jwtUser(physicianRow);

    const callCenterRow = await prisma.user.create({
      data: {
        tenantId,
        email: `callcenter-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Call Center PA04",
        role: UserRole.CALL_CENTER,
      },
    });
    staffCallCenter = jwtUser(callCenterRow);

    const otherTenant = await prisma.tenant.create({
      data: {
        name: `Support Other ${suffix}`,
        nameAr: `Support Other ${suffix}`,
        baseCurrency: "EGP",
        marketId: market.id,
        deploymentCell: "frankfurt",
      },
    });
    otherTenantId = otherTenant.id;
    const otherOwnerRow = await prisma.user.create({
      data: {
        tenantId: otherTenantId,
        email: `other-owner-${suffix}@example.com`,
        passwordHash: "x",
        displayName: "Other Owner PA04",
        role: UserRole.GROUP_ADMIN,
        isTenantOwner: true,
      },
    });
    otherOwner = jwtUser(otherOwnerRow);

    const patient = await prisma.patient.create({
      data: {
        tenantId,
        mrn: `MRN-PA04-${suffix.slice(-6)}`,
        firstNameEn: "Sara",
        lastNameEn: "Hassan",
        firstNameAr: "سارة",
        lastNameAr: "حسن",
        phone: "+201001234567",
        nationalId: "29801011234567",
        email: "sara@example.com",
        gender: Gender.F,
        dob: new Date("1998-01-01"),
      },
    });
    patientId = patient.id;

    const otherPatient = await prisma.patient.create({
      data: {
        tenantId: otherTenantId,
        mrn: `MRN-PA04O-${suffix.slice(-6)}`,
        firstNameEn: "Omar",
        lastNameEn: "Ali",
        phone: "+201009999999",
        nationalId: "29901011234567",
        email: "omar@example.com",
        gender: Gender.M,
        dob: new Date("1999-01-01"),
      },
    });
    otherPatientId = otherPatient.id;
  });

  // Every test leaves the tenant with no APPROVED/PENDING session, so the next test starts from a clean gate.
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
    await prisma.$disconnect();
  });

  it("blocks patient chart without an active approved session", async () => {
    await assert.rejects(async () => access.openPatientChart(platformUser, tenantId, patientId), (e) => {
      if (!(e instanceof ForbiddenException)) return false;
      const body = e.getResponse() as { code?: string } | string;
      if (typeof body === "string") return body.includes("SUPPORT_ACCESS_REQUIRED");
      return body.code === "SUPPORT_ACCESS_REQUIRED";
    });
  });

  it("allows masked chart only after owner approval and audits the read", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Investigate billing ticket",
      durationMinutes: 30,
      requestedUnmaskPhi: true,
    });
    assert.equal(req.status, SupportAccessStatus.PENDING);

    await assert.rejects(async () => access.openPatientChart(platformUser, tenantId, patientId));

    const approved = await access.decide(owner, req.id, { approved: true, allowUnmaskPhi: false });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.equal(approved.phiUnmasked, false);

    const chart = await access.openPatientChart(platformUser, tenantId, patientId);
    assert.equal(chart.phiMasked, true);
    // S22-R028: the default support view exposes no identifiable patient details.
    assert.equal(chart.id, null);
    assert.equal(chart.firstNameEn, "S***");
    assert.equal(chart.lastNameEn, "H***");
    assert.equal(chart.firstNameAr, "س***");
    assert.equal(chart.lastNameAr, "ح***");
    assert.equal(chart.gender, null);
    const storedPatient = await prisma.patient.findUniqueOrThrow({ where: { id: patientId } });
    assert.equal(chart.mrn, `***${storedPatient.mrn.slice(-4)}`);
    assert.ok(chart.phone?.startsWith("***"));
    assert.ok(chart.nationalId?.endsWith("4567"));
    assert.equal(chart.dateOfBirth, null);
    assert.equal(chart.email, null);

    // Scan the rendered support output: no raw synthetic-patient identifier may survive.
    const rendered = JSON.stringify(chart);
    const rawIdentifiers = [
      storedPatient.id,
      storedPatient.mrn,
      storedPatient.firstNameEn,
      storedPatient.lastNameEn,
      storedPatient.firstNameAr,
      storedPatient.lastNameAr,
      storedPatient.phone,
      storedPatient.nationalId,
      storedPatient.email,
      storedPatient.dob?.toISOString().slice(0, 10),
    ] as (string | null | undefined)[];
    for (const raw of rawIdentifiers) {
      if (!raw) continue;
      assert.equal(rendered.includes(raw), false, `masked support chart leaked "${raw}"`);
    }
    assert.equal(rendered.includes("Sara"), false);
    assert.equal(rendered.includes("Hassan"), false);
    assert.equal(rendered.includes("سارة"), false);
    assert.equal(rendered.includes("حسن"), false);
    assert.equal(rendered.includes("MRN-PA04-"), false);

    const readLog = await prisma.supportAccessReadLog.findFirst({
      where: { sessionId: approved.id, patientId, action: "patient.chart.read" },
    });
    assert.ok(readLog);
    assert.equal(readLog.masked, true);

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.patient_chart_read", resourceId: patientId },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(audit);
  });

  it("sets expiresAt from the approved duration and audits the approval", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Duration and expiry",
      durationMinutes: 30,
    });
    assert.equal(req.status, SupportAccessStatus.PENDING);
    assert.equal(req.durationMinutes, 30);
    assert.equal(req.expiresAt, null);

    const beforeMs = Date.now();
    const approved = await access.decide(owner, req.id, { approved: true });
    const afterMs = Date.now();

    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.equal(approved.durationMinutes, 30);
    assert.equal(approved.approverUserId, owner.userId);
    assert.ok(approved.decidedAt);
    assert.ok(approved.expiresAt);
    const decidedMs = Date.parse(approved.decidedAt);
    const expiresMs = Date.parse(approved.expiresAt);
    assert.equal(expiresMs - decidedMs, 30 * 60_000);
    assert.ok(expiresMs >= beforeMs + 30 * 60_000 && expiresMs <= afterMs + 30 * 60_000);

    const row = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } });
    assert.equal(row.status, SupportAccessStatus.APPROVED);
    assert.equal(row.expiresAt?.toISOString(), approved.expiresAt);

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.access_approved", resourceId: req.id },
    });
    assert.ok(audit);
    assert.equal(audit.actorId, owner.userId);
    assert.equal((audit.metadata as { expiresAt?: string } | null)?.expiresAt, approved.expiresAt);
  });

  it("clamps the requested duration between 15 and 480 minutes and defaults to 60", async () => {
    const short = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Short duration",
      durationMinutes: 5,
    });
    assert.equal(short.durationMinutes, 15);

    const long = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Long duration",
      durationMinutes: 9999,
    });
    assert.equal(long.durationMinutes, 480);

    const defaulted = await access.requestAccess(platformUser, { tenantId, reason: "Default duration" });
    assert.equal(defaulted.durationMinutes, 60);

    const approved = await access.decide(owner, short.id, { approved: true });
    assert.ok(approved.expiresAt);
    assert.equal(Date.parse(approved.expiresAt) - Date.parse(approved.decidedAt!), 15 * 60_000);
  });

  it("expires the session after its TTL: chart is refused with SUPPORT_ACCESS_REQUIRED and the status becomes EXPIRED", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Expiry check",
      durationMinutes: 15,
    });
    const approved = await access.decide(owner, req.id, { approved: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.ok(approved.expiresAt && Date.parse(approved.expiresAt) > Date.now());

    // While active the chart opens (masked, since unmasking was not requested).
    const chart = await access.openPatientChart(platformUser, tenantId, patientId);
    assert.equal(chart.phiMasked, true);
    const readsBefore = await prisma.supportAccessReadLog.count({ where: { sessionId: req.id, patientId } });
    assert.equal(readsBefore, 1);

    // Move the clock past the TTL without waiting 15 minutes.
    await prisma.supportAccessSession.update({
      where: { id: req.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );

    const row = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } });
    assert.equal(row.status, SupportAccessStatus.EXPIRED);
    assert.equal(
      await prisma.supportAccessReadLog.count({ where: { sessionId: req.id, patientId } }),
      readsBefore,
    );

    // A later read also stays refused.
    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );
  });

  it("owner revoke of an approved session ends access immediately", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Revoke approved",
      durationMinutes: 30,
    });
    const approved = await access.decide(owner, req.id, { approved: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.equal((await access.openPatientChart(platformUser, tenantId, patientId)).phiMasked, true);

    const revoked = await access.revoke(owner, req.id);
    assert.equal(revoked.status, SupportAccessStatus.REVOKED);
    assert.equal(revoked.approverUserId, owner.userId);
    assert.ok(revoked.decidedAt);

    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );
    assert.equal(
      (await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } })).status,
      SupportAccessStatus.REVOKED,
    );

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.access_revoked", resourceId: req.id },
    });
    assert.ok(audit);
    assert.equal(audit.actorId, owner.userId);

    // A revoked session cannot be revoked again.
    await expectHttpError(() => access.revoke(owner, req.id), BadRequestException, "cannot be revoked");
  });

  it("owner can revoke a pending request, which can then never be approved", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Revoke pending",
      durationMinutes: 30,
    });
    assert.equal(req.status, SupportAccessStatus.PENDING);

    const revoked = await access.revoke(owner, req.id);
    assert.equal(revoked.status, SupportAccessStatus.REVOKED);
    assert.equal(revoked.approverUserId, owner.userId);

    await expectHttpError(
      () => access.decide(owner, req.id, { approved: true }),
      BadRequestException,
      "no longer pending",
    );
    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );
    assert.equal(
      (await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } })).status,
      SupportAccessStatus.REVOKED,
    );
  });

  it("owner denial marks a pending request DENIED and refuses the chart", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Deny check",
      durationMinutes: 30,
      requestedUnmaskPhi: true,
    });

    const denied = await access.decide(owner, req.id, { approved: false });
    assert.equal(denied.status, SupportAccessStatus.DENIED);
    assert.equal(denied.phiUnmasked, false);
    assert.equal(denied.requestedUnmaskPhi, true);
    assert.equal(denied.approverUserId, owner.userId);
    assert.equal(denied.expiresAt, null);
    assert.ok(denied.decidedAt);

    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );

    const row = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } });
    assert.equal(row.status, SupportAccessStatus.DENIED);
    assert.equal(row.phiUnmasked, false);
    assert.equal(row.expiresAt, null);
    assert.equal(
      await prisma.supportAccessReadLog.count({ where: { sessionId: req.id, patientId } }),
      0,
    );

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.access_denied", resourceId: req.id },
    });
    assert.ok(audit);
    assert.equal(audit.actorId, owner.userId);
    assert.equal(
      await prisma.auditLog.count({
        where: { tenantId, action: "support.access_approved", resourceId: req.id },
      }),
      0,
    );

    // A denied request is final: it can be neither approved nor revoked.
    await expectHttpError(
      () => access.decide(owner, req.id, { approved: true }),
      BadRequestException,
      "no longer pending",
    );
    await expectHttpError(() => access.revoke(owner, req.id), BadRequestException, "cannot be revoked");
  });

  it("returns raw PHI only when the request asked to unmask and the owner allows it", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Unmask allowed",
      durationMinutes: 30,
      requestedUnmaskPhi: true,
    });
    const approved = await access.decide(owner, req.id, { approved: true, allowUnmaskPhi: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.equal(approved.requestedUnmaskPhi, true);
    assert.equal(approved.phiUnmasked, true);

    const chart = await access.openPatientChart(platformUser, tenantId, patientId);
    assert.equal(chart.phiMasked, false);
    assert.equal(chart.id, patientId);
    assert.equal(chart.mrn, `MRN-PA04-${suffix.slice(-6)}`);
    assert.equal(chart.firstNameEn, "Sara");
    assert.equal(chart.lastNameEn, "Hassan");
    assert.equal(chart.firstNameAr, "سارة");
    assert.equal(chart.lastNameAr, "حسن");
    assert.equal(chart.gender, Gender.F);
    assert.equal(chart.phone, "+201001234567");
    assert.equal(chart.nationalId, "29801011234567");
    assert.equal(chart.dateOfBirth, "1998-01-01");
    assert.equal(chart.email, "sara@example.com");
    assert.equal(chart.supportSessionId, approved.id);

    const readLog = await prisma.supportAccessReadLog.findFirst({
      where: { sessionId: approved.id, patientId, action: "patient.chart.read" },
    });
    assert.ok(readLog);
    assert.equal(readLog.masked, false);

    const audit = await prisma.auditLog.findFirst({
      where: { tenantId, action: "support.patient_chart_read", resourceId: patientId },
      orderBy: { createdAt: "desc" },
    });
    assert.ok(audit);
    assert.deepEqual(audit.metadata, { sessionId: approved.id, masked: false });
  });

  it("does not unmask when the platform request did not ask for PHI unmasking, even if the owner allows it", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Unmask not requested",
      durationMinutes: 30,
    });
    assert.equal(req.requestedUnmaskPhi, false);

    const approved = await access.decide(owner, req.id, { approved: true, allowUnmaskPhi: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    // The owner cannot grant more than the requester asked for.
    assert.equal(approved.phiUnmasked, false);

    const chart = await access.openPatientChart(platformUser, tenantId, patientId);
    assert.equal(chart.phiMasked, true);
    assert.equal(chart.phone, "***4567");
    assert.equal(chart.nationalId, `${"*".repeat(10)}4567`);
    assert.equal(chart.dateOfBirth, null);
    assert.equal(chart.email, null);

    const readLog = await prisma.supportAccessReadLog.findFirst({
      where: { sessionId: approved.id, patientId, action: "patient.chart.read" },
    });
    assert.ok(readLog);
    assert.equal(readLog.masked, true);
  });

  it("rejects support access requests from non-platform principals", async () => {
    await expectHttpError(
      () => access.requestAccess(owner, { tenantId, reason: "Owner trying to request access" }),
      ForbiddenException,
      "Only platform support",
    );
    await expectHttpError(
      () => access.requestAccess(staffReceptionist, { tenantId, reason: "Staff trying to request access" }),
      ForbiddenException,
      "Only platform support",
    );
    await expectHttpError(
      () => access.requestAccess(otherOwner, { tenantId, reason: "Other tenant trying to request access" }),
      ForbiddenException,
      "Only platform support",
    );
  });

  it("only permits the owning tenant's owner or group admin to decide and revoke", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Approval authorization",
      durationMinutes: 30,
    });

    // The platform requester, another platform operator, non-owner tenant staff and another tenant's owner cannot approve.
    for (const intruder of [
      platformUser,
      otherPlatformUser,
      staffReceptionist,
      staffPhysician,
      staffCallCenter,
      otherOwner,
    ]) {
      await expectHttpError(
        () => access.decide(intruder, req.id, { approved: true, allowUnmaskPhi: true }),
        ForbiddenException,
        "Only the organization owner/admin",
      );
    }
    const pending = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } });
    assert.equal(pending.status, SupportAccessStatus.PENDING);
    assert.equal(pending.approverUserId, null);
    assert.equal(pending.expiresAt, null);

    // A forged approve attempt did not grant a chart either.
    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );

    const approved = await access.decide(owner, req.id, { approved: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);

    // Non-owner same-tenant staff, another tenant's owner and a non-requester platform operator cannot revoke.
    await expectHttpError(
      () => access.revoke(staffReceptionist, req.id),
      ForbiddenException,
      "Only the organization owner/admin",
    );
    await expectHttpError(
      () => access.revoke(otherOwner, req.id),
      ForbiddenException,
      "Cannot revoke this session",
    );
    await expectHttpError(
      () => access.revoke(otherPlatformUser, req.id),
      ForbiddenException,
      "Cannot revoke this session",
    );
    const stillApproved = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } });
    assert.equal(stillApproved.status, SupportAccessStatus.APPROVED);

    // The owning owner can still revoke; the requester platform agent may also revoke its own session.
    const revoked = await access.revoke(owner, req.id);
    assert.equal(revoked.status, SupportAccessStatus.REVOKED);

    const second = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Requester self-revoke",
      durationMinutes: 30,
    });
    await access.decide(owner, second.id, { approved: true });
    const selfRevoked = await access.revoke(platformUser, second.id);
    assert.equal(selfRevoked.status, SupportAccessStatus.REVOKED);
    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );
  });

  it("allows a tenant group admin who is not flagged as owner to decide, as documented for the approval queue", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Group admin approval",
      durationMinutes: 15,
    });
    const approved = await access.decide(tenantAdmin, req.id, { approved: true });
    assert.equal(approved.status, SupportAccessStatus.APPROVED);
    assert.equal(approved.approverUserId, tenantAdmin.userId);
    assert.equal(approved.durationMinutes, 15);
  });

  it("refuses chart access for non-platform users and across tenant boundaries", async () => {
    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Tenant boundary check",
      durationMinutes: 30,
    });
    await access.decide(owner, req.id, { approved: true });

    // A tenant owner cannot use the platform support chart endpoint.
    await expectHttpError(
      () => access.openPatientChart(owner, tenantId, patientId),
      ForbiddenException,
      "Only platform support",
    );

    // The approved session for tenantId cannot be replayed against another tenant.
    await expectHttpError(
      () => access.openPatientChart(platformUser, otherTenantId, otherPatientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );
    await expectHttpError(
      () => access.openPatientChart(platformUser, otherTenantId, patientId),
      ForbiddenException,
      "SUPPORT_ACCESS_REQUIRED",
    );

    // A patient from another tenant is not found, even under the approved tenant's session.
    await expectHttpError(
      () => access.openPatientChart(platformUser, tenantId, otherPatientId),
      NotFoundException,
      "Patient not found",
    );

    // None of the refused calls wrote a read log for this session.
    assert.equal(
      await prisma.supportAccessReadLog.count({ where: { sessionId: req.id } }),
      0,
    );

    // The legitimate tenant/patient still opens under the same session (masked by default).
    const chart = await access.openPatientChart(platformUser, tenantId, patientId);
    assert.equal(chart.id, null);
    assert.equal(chart.phiMasked, true);
    assert.equal(chart.supportSessionId, req.id);
  });

  it("lists requests for the platform requester and the tenant approval queue, lazily marking expired sessions EXPIRED", async () => {
    await expectHttpError(() => access.listMine(owner), ForbiddenException, "Only platform support");
    await expectHttpError(() => access.listMine(staffCallCenter), ForbiddenException, "Only platform support");
    await expectHttpError(
      () => access.listForTenant(platformUser, tenantId),
      ForbiddenException,
      "Only the organization owner/admin",
    );
    await expectHttpError(
      () => access.listForTenant(otherOwner, tenantId),
      ForbiddenException,
      "Only the organization owner/admin",
    );
    await expectHttpError(
      () => access.listForTenant(staffReceptionist, tenantId),
      ForbiddenException,
      "Only the organization owner/admin",
    );
    await expectHttpError(
      () => access.listForTenant(owner, otherTenantId),
      ForbiddenException,
      "Only the organization owner/admin",
    );

    const req = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Queue views",
      durationMinutes: 20,
    });

    const minePending = (await access.listMine(platformUser)).find((s) => s.id === req.id);
    assert.ok(minePending);
    assert.equal(minePending.status, SupportAccessStatus.PENDING);
    assert.equal(minePending.expiresAt, null);

    const queuePending = (await access.listForTenant(owner, tenantId)).find((s) => s.id === req.id);
    assert.ok(queuePending);
    assert.equal(queuePending.status, SupportAccessStatus.PENDING);

    await access.decide(owner, req.id, { approved: true });
    const approvedRow = await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } });
    assert.equal(approvedRow.status, SupportAccessStatus.APPROVED);

    // Expire the row in the database; listMine (requester view) must lazily flip it to EXPIRED.
    await prisma.supportAccessSession.update({
      where: { id: req.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const mineExpired = (await access.listMine(platformUser)).find((s) => s.id === req.id);
    assert.ok(mineExpired);
    assert.equal(mineExpired.status, SupportAccessStatus.EXPIRED);
    assert.equal(
      (await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: req.id } })).status,
      SupportAccessStatus.EXPIRED,
    );

    // Same for the tenant approval queue (listForTenant).
    const queueReq = await access.requestAccess(platformUser, {
      tenantId,
      reason: "Queue expiry",
      durationMinutes: 20,
    });
    await access.decide(owner, queueReq.id, { approved: true });
    await prisma.supportAccessSession.update({
      where: { id: queueReq.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const queueExpired = (await access.listForTenant(owner, tenantId)).find((s) => s.id === queueReq.id);
    assert.ok(queueExpired);
    assert.equal(queueExpired.status, SupportAccessStatus.EXPIRED);
    assert.equal(
      (await prisma.supportAccessSession.findUniqueOrThrow({ where: { id: queueReq.id } })).status,
      SupportAccessStatus.EXPIRED,
    );
  });

  it("rejects unknown tenants/sessions and requests without a reason", async () => {
    await expectHttpError(
      () => access.requestAccess(platformUser, { tenantId: "no-such-tenant-pa04", reason: "x" }),
      NotFoundException,
      "Organization not found",
    );
    await expectHttpError(
      () => access.requestAccess(platformUser, { tenantId, reason: "   " }),
      BadRequestException,
      "reason is required",
    );
    await expectHttpError(
      () => access.decide(owner, "no-such-session-pa04", { approved: true }),
      NotFoundException,
      "Support access request not found",
    );
    await expectHttpError(
      () => access.revoke(owner, "no-such-session-pa04"),
      NotFoundException,
      "Support access request not found",
    );
  });
});

describe("PA-04 support view gating (customer support tabs)", () => {
  const suffix = `pa04-nav-${Date.now()}`;
  let owner: JwtUser;
  let groupAdmin: JwtUser;
  let callCenter: JwtUser;
  let physician: JwtUser;
  let receptionist: JwtUser;
  let platformUser: JwtUser;
  let tenantId: string;

  before(async () => {
    await prisma.$connect();
    const platform = await prisma.user.findFirstOrThrow({
      where: { role: UserRole.PLATFORM_SUPER_ADMIN },
      orderBy: { createdAt: "asc" },
    });
    platformUser = jwtUser(platform);
    const market = await prisma.market.findFirstOrThrow({ where: { code: "EG" } });
    const tenant = await prisma.tenant.create({
      data: {
        name: `Support Nav ${suffix}`,
        nameAr: `Support Nav ${suffix}`,
        baseCurrency: "EGP",
        marketId: market.id,
        deploymentCell: "frankfurt",
      },
    });
    tenantId = tenant.id;

    const make = async (role: UserRole, label: string, isTenantOwner = false) =>
      jwtUser(
        await prisma.user.create({
          data: {
            tenantId,
            email: `${label}-${suffix}@example.com`,
            passwordHash: "x",
            displayName: `${label} PA04`,
            role,
            isTenantOwner,
          },
        }),
      );

    owner = await make(UserRole.GROUP_ADMIN, "owner", true);
    groupAdmin = await make(UserRole.GROUP_ADMIN, "group-admin");
    callCenter = await make(UserRole.CALL_CENTER, "call-center");
    physician = await make(UserRole.PHYSICIAN, "physician");
    receptionist = await make(UserRole.RECEPTIONIST, "receptionist");
  });

  after(async () => {
    await prisma.$disconnect();
  });

  it("allows customer support views and mutations for support roles", async () => {
    for (const user of [owner, groupAdmin, callCenter]) {
      await assertSupportAccess(user, navTabAccess);
      await assertSupportMutate(user, navTabAccess);
      assert.equal(await canUseSupport(user, navTabAccess), true);
    }
  });

  it("denies customer support views and mutations to roles outside the support tabs", async () => {
    for (const user of [physician, receptionist]) {
      await expectHttpError(
        () => assertSupportAccess(user, navTabAccess),
        ForbiddenException,
        "You do not have access to customer support tools",
      );
      await expectHttpError(
        () => assertSupportMutate(user, navTabAccess),
        ForbiddenException,
        "You do not have permission to change support tickets",
      );
      assert.equal(await canUseSupport(user, navTabAccess), false);
    }
  });

  it("requires tenant membership for customer support views", async () => {
    await expectHttpError(
      () => assertSupportAccess(platformUser, navTabAccess),
      ForbiddenException,
      "Tenant membership required",
    );
    await expectHttpError(
      () => assertSupportMutate(platformUser, navTabAccess),
      ForbiddenException,
      "Tenant membership required",
    );
    assert.equal(await canUseSupport(platformUser, navTabAccess), false);
  });

  it("honours a per-user customer_support tab grant and its read-only access level", async () => {
    // Before any grant the physician has no support access.
    assert.equal(await canUseSupport(physician, navTabAccess), false);

    await prisma.userNavTabGrant.create({
      data: {
        tenantId,
        userId: physician.userId,
        tabKeys: ["patients", "encounters", "customer_support", "profile"],
        tabAccessModes: { customer_support: "write" },
      },
    });
    await assertSupportAccess(physician, navTabAccess);
    await assertSupportMutate(physician, navTabAccess);
    assert.equal(await canUseSupport(physician, navTabAccess), true);

    // View Access: the support tab stays visible but mutating tickets is refused.
    await prisma.userNavTabGrant.update({
      where: { tenantId_userId: { tenantId, userId: physician.userId } },
      data: { tabAccessModes: { customer_support: "read" } },
    });
    await assertSupportAccess(physician, navTabAccess);
    await expectHttpError(
      () => assertSupportMutate(physician, navTabAccess),
      ForbiddenException,
      "You do not have permission to change support tickets",
    );
    assert.equal(await canUseSupport(physician, navTabAccess), true);
  });
});
