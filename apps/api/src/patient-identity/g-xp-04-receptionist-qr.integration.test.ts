/**
 * G-XP-04 = 5A (founder, 3 Dec 2026): RECEPTIONIST manages QR self-registration by default; an admin can revoke it. Real Postgres, the REAL
 * NavTabAccessService + TenantRoleNavTabsService (the hotfix's three access levels: Full "write", Edit "edit", View "read"), the real controller.
 * Red on the code before this change: a receptionist got 403 on every registration route.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { TenantRoleNavTabsService } from "../user-nav-tabs/tenant-role-nav-tabs.service";
import { IdentityEventsService } from "./identity-events.service";
import { IdentityRateLimiter } from "./identity-rate-limiter.service";
import { RegistrationController } from "./registration.controller";
import { RegistrationLinksService } from "./registration-links.service";
import { PassportController } from "../patient-onboarding/passport.controller";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const stamp = Date.now();
const flags = { evaluate: async () => ({ effective: true, source: "global", scope: "global" }), isEnabled: async () => true } as never;
const links = new RegistrationLinksService(p, flags, new IdentityEventsService(new AuditService(p)));
const nav = new NavTabAccessService(p, new TenantRoleNavTabsService(p));
const submissionsStub = { list: async () => ({ items: [], pendingCount: 0 }) } as never;
const ctl = new RegistrationController(links, submissionsStub, nav, new IdentityRateLimiter(p));
// the Health Passport scan path (xp-01): access only; the passport service itself is stubbed (no Kiorly call)
const passportStub = { redeem: async () => ({ status: "RELEASED" }), poll: async () => ({ status: "PENDING" }), confirm: async () => ({ ok: true }) } as never;
const passportCtl = new PassportController(passportStub, nav);
const scans = async (u: JwtUser) => {
  try { await passportCtl.redeem(u, { token: "synthetic-passport-token" } as never); return true; } catch (e) { if (e instanceof ForbiddenException) return false; throw e; }
};

describe("G-XP-04 receptionist manages QR self-registration by default; admins can revoke", () => {
  let tenantId = ""; let clinicId = "";
  const mk = async (role: UserRole, n: string, additionalRoles: UserRole[] = []): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `gxp04.${n}.${stamp}@example.com`, passwordHash: "x", displayName: n, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles } as JwtUser;
  };
  const grant = (u: JwtUser, tabKeys: string[], tabAccessModes?: Record<string, string>) =>
    prisma.userNavTabGrant.upsert({ where: { userId: u.userId }, create: { tenantId, userId: u.userId, tabKeys, ...(tabAccessModes ? { tabAccessModes } : {}) }, update: { tabKeys, tabAccessModes: tabAccessModes ?? undefined } });
  const allowed = async (u: JwtUser) => {
    try {
      const l = await ctl.createLink(u, { clinicId, kind: "BRANCH_PERMANENT" } as never);
      await ctl.listLinks(u, clinicId);
      await ctl.showLink(u, (l as { id: string }).id);
      await ctl.revokeLink(u, (l as { id: string }).id);
      await ctl.listSubmissions(u, {} as never);
      return true;
    } catch (e) { if (e instanceof ForbiddenException) return false; throw e; }
  };
  const deniedEverywhere = async (u: JwtUser) => {
    for (const f of [() => ctl.createLink(u, { clinicId, kind: "BRANCH_PERMANENT" } as never), () => ctl.listLinks(u, clinicId), () => ctl.listSubmissions(u, {} as never)]) {
      await assert.rejects(f, ForbiddenException);
    }
  };

  before(async () => {
    await prisma.$connect();
    const base = await prisma.clinic.findFirstOrThrow({ orderBy: { createdAt: "asc" }, include: { tenant: true } });
    tenantId = (await prisma.tenant.create({ data: { name: `GXP04 ${stamp}`, deploymentCell: base.tenant.deploymentCell, marketId: base.tenant.marketId } })).id;
    clinicId = (await prisma.clinic.create({ data: { tenantId, nameEn: "GXP04 Branch", nameAr: "فرع", country: "EG", city: "Cairo", addressEn: "St", addressAr: "شارع", locationUrl: "https://maps.example/g", phone: "+201000000077", email: `gxp04-${stamp}@example.com`, licenseNumber: "GXP04", defaultCurrency: "EGP" } })).id;
  });
  after(async () => { await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => undefined); await prisma.$disconnect(); });

  it("a receptionist with role defaults creates, lists, shows and revokes QR links and opens the reception inbox", async () => {
    assert.equal(await allowed(await mk(UserRole.RECEPTIONIST, "desk")), true);
  });

  it("Full and Edit access on the patients tab both allow it (nothing here deletes); View Access revokes it", async () => {
    const full = await mk(UserRole.RECEPTIONIST, "full"); await grant(full, ["patients", "appointments"], { patients: "write", appointments: "write" });
    const edit = await mk(UserRole.RECEPTIONIST, "edit"); await grant(edit, ["patients", "appointments"], { patients: "edit", appointments: "write" });
    const view = await mk(UserRole.RECEPTIONIST, "view"); await grant(view, ["patients", "appointments"], { patients: "read", appointments: "write" });
    assert.equal(await allowed(full), true);
    assert.equal(await allowed(edit), true);
    await deniedEverywhere(view);
  });

  it("removing the patients tab from the user, or from the RECEPTIONIST role for the organisation, revokes it", async () => {
    const noTab = await mk(UserRole.RECEPTIONIST, "notab"); await grant(noTab, ["appointments"]);
    await deniedEverywhere(noTab);
    const other = await mk(UserRole.RECEPTIONIST, "rolelevel");
    await prisma.tenantRoleNavTabGrant.create({ data: { tenantId, role: UserRole.RECEPTIONIST, tabKeys: ["appointments", "profile"] } });
    try {
      await deniedEverywhere(other);
    } finally { await prisma.tenantRoleNavTabGrant.deleteMany({ where: { tenantId, role: UserRole.RECEPTIONIST } }); }
    assert.equal(await allowed(other), true, "restoring the role's tabs restores it");
  });

  it("other roles are unchanged: registrars keep their rule, nurse and physician stay denied", async () => {
    assert.equal(await allowed(await mk(UserRole.CLINIC_ASSISTANT, "assistant")), true);
    assert.equal(await allowed(await mk(UserRole.CALL_CENTER, "callcenter")), true);
    const assistantView = await mk(UserRole.CLINIC_ASSISTANT, "assistantview"); await grant(assistantView, ["patients"], { patients: "read" });
    await deniedEverywhere(assistantView);
    await deniedEverywhere(await mk(UserRole.NURSE, "nurse"));
    await deniedEverywhere(await mk(UserRole.PHYSICIAN, "doc"));
    assert.equal(await allowed(await mk(UserRole.NURSE, "nurse-desk", [UserRole.RECEPTIONIST])), true, "RECEPTIONIST as an additional role counts");
  });

  it("xp-01: the Health Passport scan follows the same rule (receptionist by default; Full and Edit allowed, View refused; tab removal revokes)", async () => {
    assert.equal(await scans(await mk(UserRole.RECEPTIONIST, "pp-default")), true);
    const full = await mk(UserRole.RECEPTIONIST, "pp-full"); await grant(full, ["patients"], { patients: "write" });
    const edit = await mk(UserRole.RECEPTIONIST, "pp-edit"); await grant(edit, ["patients"], { patients: "edit" });
    const view = await mk(UserRole.RECEPTIONIST, "pp-view"); await grant(view, ["patients"], { patients: "read" });
    const noTab = await mk(UserRole.RECEPTIONIST, "pp-notab"); await grant(noTab, ["appointments"]);
    assert.deepEqual([await scans(full), await scans(edit), await scans(view), await scans(noTab)], [true, true, false, false]);
    assert.equal(await scans(await mk(UserRole.CLINIC_ASSISTANT, "pp-assistant")), true, "registrars unchanged");
    assert.equal(await scans(await mk(UserRole.NURSE, "pp-nurse")), false);
  });
});
