/**
 * S22 EX-16 on a real database (own cloned DB, self-contained tenant fixture):
 *
 * - starting offboarding sets cancelledAt / noticeSentAt / retentionEndsAt = +30d / deletionScheduledAt and
 *   writes the `tenant.offboarding.started` audit row;
 * - setting a legal hold clears `deletionScheduledAt` while keeping `retentionEndsAt`, and every hold change
 *   writes its own audit row (`tenant.offboarding.legal_hold_set` / `tenant.offboarding.legal_hold_released`)
 *   with the actor and the resulting dates;
 * - releasing the hold restores the pre-existing `retentionEndsAt` as the deletion date;
 * - starting offboarding with `legalHold: true` leaves `deletionScheduledAt` null (on create and on the update
 *   path of an existing row) while still recording `retentionEndsAt`; `setLegalHold(false)` then restores the
 *   deletion schedule from it.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import { TenantExportService } from "./tenant-export.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const DAY_MS = 86_400_000;
const RETENTION_DAYS = 30;

describe("EX-16 tenant offboarding retention + legal-hold audit", () => {
  const suffix = `${Date.now()}`.slice(-9) + randomBytes(2).toString("hex");
  let tenantId = "";
  let owner: JwtUser;
  let svc: TenantExportService;

  const audits = (action: string) =>
    prisma.auditLog.findMany({
      where: { tenantId, action },
      orderBy: { createdAt: "asc" },
    });

  before(async () => {
    await prisma.$connect();
    // Own tenant + owner so the test never mutates a seeded organisation, and deleting the tenant cascades
    // its offboarding row, audit rows and user.
    const tenant = await prisma.tenant.create({
      data: { name: `W127 EX-16 offboarding ${suffix}`, deploymentCell: "local" },
      select: { id: true },
    });
    tenantId = tenant.id;
    const user = await prisma.user.create({
      data: {
        tenantId,
        email: `w127-offboarding-${suffix}@test.local`,
        passwordHash: "not-a-real-hash",
        displayName: "EX-16 Owner",
        role: "GROUP_ADMIN",
        isTenantOwner: true,
      },
      select: { id: true, email: true },
    });
    owner = {
      userId: user.id,
      tenantId,
      email: user.email,
      role: "GROUP_ADMIN",
      additionalRoles: [],
      isTenantOwner: true,
    };
    svc = new TenantExportService(p);
  });

  // Each case starts from a clean offboarding state on its own tenant (audit rows included).
  beforeEach(async () => {
    await prisma.auditLog.deleteMany({ where: { tenantId } });
    await prisma.tenantOffboarding.deleteMany({ where: { tenantId } });
  });

  after(async () => {
    try {
      if (tenantId) {
        await prisma.auditLog.deleteMany({ where: { tenantId } });
        await prisma.tenantOffboarding.deleteMany({ where: { tenantId } });
        await prisma.user.deleteMany({ where: { tenantId } });
        await prisma.tenant.deleteMany({ where: { id: tenantId } });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("start sets the 30-day retention window, schedules deletion and writes the started audit", async () => {
    const before = Date.now();
    const row = await svc.startOffboarding(tenantId, owner);
    const afterMs = Date.now();

    assert.equal(row.tenantId, tenantId);
    assert.ok(row.cancelledAt instanceof Date, "cancelledAt is set at offboarding start");
    assert.ok(row.cancelledAt!.getTime() >= before && row.cancelledAt!.getTime() <= afterMs);
    assert.ok(row.noticeSentAt instanceof Date, "noticeSentAt is set at offboarding start");
    assert.equal(row.noticeSentAt!.getTime(), row.cancelledAt!.getTime());
    assert.ok(row.retentionEndsAt instanceof Date);
    assert.equal(
      row.retentionEndsAt!.getTime() - row.cancelledAt!.getTime(),
      RETENTION_DAYS * DAY_MS,
      "retentionEndsAt is 30 days after the start",
    );
    assert.equal(row.legalHold, false);
    assert.ok(row.deletionScheduledAt instanceof Date);
    assert.equal(row.deletionScheduledAt!.getTime(), row.retentionEndsAt!.getTime(), "deletion scheduled at retention end");

    const stored = await prisma.tenantOffboarding.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(stored.cancelledAt!.getTime(), row.cancelledAt!.getTime());
    assert.equal(stored.retentionEndsAt!.getTime(), row.retentionEndsAt!.getTime());
    assert.equal(stored.deletionScheduledAt!.getTime(), row.deletionScheduledAt!.getTime());

    const started = await audits("tenant.offboarding.started");
    assert.equal(started.length, 1);
    assert.equal(started[0]!.actorId, owner.userId);
    assert.equal(started[0]!.resource, "TenantOffboarding");
    assert.equal(started[0]!.resourceId, tenantId);
    assert.deepEqual(started[0]!.metadata, {
      legalHold: false,
      retentionEndsAt: row.retentionEndsAt!.toISOString(),
    });
  });

  it("sets a legal hold: clears deletionScheduledAt, keeps retentionEndsAt and audits legal_hold_set", async () => {
    const startedRow = await svc.startOffboarding(tenantId, owner);
    const retentionEndsAt = startedRow.retentionEndsAt!.toISOString();

    const held = await svc.setLegalHold(tenantId, owner, true);
    assert.equal(held.legalHold, true);
    assert.equal(held.deletionScheduledAt, null, "a hold pauses the scheduled deletion");
    assert.equal(held.retentionEndsAt!.toISOString(), retentionEndsAt, "the retention end is not rewritten");

    const stored = await prisma.tenantOffboarding.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(stored.legalHold, true);
    assert.equal(stored.deletionScheduledAt, null);
    assert.equal(stored.retentionEndsAt!.toISOString(), retentionEndsAt);

    const setAudits = await audits("tenant.offboarding.legal_hold_set");
    assert.equal(setAudits.length, 1);
    assert.equal(setAudits[0]!.actorId, owner.userId);
    assert.equal(setAudits[0]!.resource, "TenantOffboarding");
    assert.equal(setAudits[0]!.resourceId, tenantId);
    assert.deepEqual(setAudits[0]!.metadata, { legalHold: true, retentionEndsAt });

    // While held, reads report legalHold=true and deletionScheduledAt=null.
    const view = await svc.getOffboarding(tenantId, owner);
    assert.equal(view.legalHold, true);
    assert.equal(view.deletionScheduledAt, null);
    assert.equal(view.retentionEndsAt!.toISOString(), retentionEndsAt);

    // The start audit remains alongside the hold audit.
    const started = await audits("tenant.offboarding.started");
    assert.ok(started.some((a) => a.metadata && (a.metadata as { retentionEndsAt?: string }).retentionEndsAt === retentionEndsAt));
  });

  it("releases a legal hold: restores deletionScheduledAt from retentionEndsAt and audits legal_hold_released", async () => {
    const startedRow = await svc.startOffboarding(tenantId, owner);
    const retentionEndsAt = startedRow.retentionEndsAt!.toISOString();
    const held = await svc.setLegalHold(tenantId, owner, true);
    assert.equal(held.deletionScheduledAt, null);
    assert.equal(held.retentionEndsAt!.toISOString(), retentionEndsAt);

    const released = await svc.setLegalHold(tenantId, owner, false);
    assert.equal(released.legalHold, false);
    assert.ok(released.deletionScheduledAt instanceof Date, "deletion is scheduled again on release");
    assert.equal(
      released.deletionScheduledAt!.toISOString(),
      retentionEndsAt,
      "release restores the existing retentionEndsAt, not a new window",
    );
    assert.equal(released.retentionEndsAt!.toISOString(), retentionEndsAt);

    const stored = await prisma.tenantOffboarding.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(stored.legalHold, false);
    assert.equal(stored.deletionScheduledAt!.toISOString(), retentionEndsAt);

    const releasedAudits = await audits("tenant.offboarding.legal_hold_released");
    assert.equal(releasedAudits.length, 1);
    assert.equal(releasedAudits[0]!.actorId, owner.userId);
    assert.equal(releasedAudits[0]!.resource, "TenantOffboarding");
    assert.equal(releasedAudits[0]!.resourceId, tenantId);
    assert.deepEqual(releasedAudits[0]!.metadata, {
      legalHold: false,
      retentionEndsAt,
      deletionScheduledAt: retentionEndsAt,
    });

    // The hold audit and the start audit both remain: one row per state change, in order.
    assert.equal((await audits("tenant.offboarding.legal_hold_set")).length, 1);
    assert.equal((await audits("tenant.offboarding.started")).length, 1);
  });

  it("starting under a legal hold leaves deletionScheduledAt null but keeps retentionEndsAt; releasing restores the schedule", async () => {
    const before = Date.now();
    const row = await svc.startOffboarding(tenantId, owner, { legalHold: true });
    const afterMs = Date.now();

    assert.equal(row.tenantId, tenantId);
    assert.equal(row.legalHold, true);
    assert.equal(row.deletionScheduledAt, null, "no deletion is scheduled while a hold is active");
    assert.ok(row.retentionEndsAt instanceof Date, "the retention window is still recorded");
    assert.ok(row.cancelledAt instanceof Date);
    assert.ok(row.cancelledAt!.getTime() >= before && row.cancelledAt!.getTime() <= afterMs);
    assert.equal(row.noticeSentAt!.getTime(), row.cancelledAt!.getTime());
    assert.equal(
      row.retentionEndsAt!.getTime() - row.cancelledAt!.getTime(),
      RETENTION_DAYS * DAY_MS,
      "retentionEndsAt is still 30 days after the start",
    );

    const stored = await prisma.tenantOffboarding.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(stored.legalHold, true);
    assert.equal(stored.deletionScheduledAt, null);
    assert.equal(stored.retentionEndsAt!.getTime(), row.retentionEndsAt!.getTime());

    const started = await audits("tenant.offboarding.started");
    assert.equal(started.length, 1);
    assert.equal(started[0]!.actorId, owner.userId);
    assert.equal(started[0]!.resource, "TenantOffboarding");
    assert.equal(started[0]!.resourceId, tenantId);
    assert.deepEqual(started[0]!.metadata, {
      legalHold: true,
      retentionEndsAt: row.retentionEndsAt!.toISOString(),
    });

    const view = await svc.getOffboarding(tenantId, owner);
    assert.equal(view.legalHold, true);
    assert.equal(view.deletionScheduledAt, null);
    assert.equal(view.retentionEndsAt!.toISOString(), row.retentionEndsAt!.toISOString());

    // Releasing the hold restores deletion at the recorded retention end.
    const released = await svc.setLegalHold(tenantId, owner, false);
    assert.equal(released.legalHold, false);
    assert.equal(released.deletionScheduledAt!.getTime(), row.retentionEndsAt!.getTime());
    assert.equal(released.retentionEndsAt!.getTime(), row.retentionEndsAt!.getTime());
    const releasedView = await svc.getOffboarding(tenantId, owner);
    assert.equal(releasedView.legalHold, false);
    assert.equal(releasedView.deletionScheduledAt!.getTime(), row.retentionEndsAt!.getTime());
    assert.equal((await audits("tenant.offboarding.legal_hold_released")).length, 1);
    assert.equal((await audits("tenant.offboarding.started")).length, 1);
  });

  it("re-starting offboarding on an existing row keeps hold and deletion schedule consistent on the update path", async () => {
    const first = await svc.startOffboarding(tenantId, owner, { legalHold: false });
    assert.equal(first.legalHold, false);
    assert.equal(first.deletionScheduledAt!.getTime(), first.retentionEndsAt!.getTime());
    const firstRetentionEnd = first.retentionEndsAt!.getTime();
    await new Promise((resolve) => setTimeout(resolve, 5));

    const held = await svc.startOffboarding(tenantId, owner, { legalHold: true });
    assert.equal(held.legalHold, true);
    assert.equal(held.deletionScheduledAt, null, "an updated row under a hold has no scheduled deletion");
    assert.ok(held.retentionEndsAt!.getTime() > firstRetentionEnd, "the retention window is rewritten on restart");
    assert.equal(held.retentionEndsAt!.getTime() - held.cancelledAt!.getTime(), RETENTION_DAYS * DAY_MS);

    const storedHeld = await prisma.tenantOffboarding.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(storedHeld.legalHold, true);
    assert.equal(storedHeld.deletionScheduledAt, null);
    assert.equal(storedHeld.retentionEndsAt!.getTime(), held.retentionEndsAt!.getTime());

    const restarted = await svc.startOffboarding(tenantId, owner);
    assert.equal(restarted.legalHold, false);
    assert.equal(restarted.deletionScheduledAt!.getTime(), restarted.retentionEndsAt!.getTime(), "a restart without a hold schedules deletion at the new retention end");
    const storedReleased = await prisma.tenantOffboarding.findUniqueOrThrow({ where: { tenantId } });
    assert.equal(storedReleased.legalHold, false);
    assert.equal(storedReleased.deletionScheduledAt!.getTime(), storedReleased.retentionEndsAt!.getTime());

    assert.equal((await audits("tenant.offboarding.started")).length, 3);
  });

  it("refuses a legal-hold change before offboarding started and writes no audit", async () => {
    // A fresh tenant with no TenantOffboarding row yet.
    const other = await prisma.tenant.create({
      data: { name: `W127 EX-16 not-started ${suffix}`, deploymentCell: "local" },
      select: { id: true },
    });
    try {
      const otherOwner: JwtUser = { ...owner, tenantId: other.id };
      await assert.rejects(() => svc.setLegalHold(other.id, otherOwner, true), /Start offboarding first/);
      await assert.rejects(() => svc.setLegalHold(other.id, otherOwner, false), /Start offboarding first/);
      assert.equal(await prisma.auditLog.count({ where: { tenantId: other.id } }), 0);
    } finally {
      await prisma.auditLog.deleteMany({ where: { tenantId: other.id } });
      await prisma.tenant.deleteMany({ where: { id: other.id } });
    }
  });
});
