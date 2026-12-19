import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { IntegrationScope, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import type { JwtUser } from "../auth/jwt-user";
import type { IntegrationPrincipal } from "./integration.types";
import { IntegrationClientService } from "./integration-client.service";
import { IntegrationsAppointmentsService } from "./integrations-appointments.service";
import { IntegrationsOperationsService } from "./integrations-operations.service";

function principal(overrides: Partial<IntegrationPrincipal> = {}): IntegrationPrincipal {
  return {
    id: "ic_1",
    clientKey: "ic_test_client",
    tenantId: "t1",
    name: "Test integration",
    scopes: [
      IntegrationScope.APPOINTMENTS_READ,
      IntegrationScope.APPOINTMENTS_WRITE,
      IntegrationScope.OPERATIONS_READ,
      IntegrationScope.OPERATIONS_WRITE,
    ],
    allowedClinicIds: ["clinic-a"],
    ...overrides,
  };
}

function actor(role: UserRole, extra: Partial<JwtUser> = {}): JwtUser {
  return { userId: "u1", tenantId: "t1", email: "admin@example.test", role, ...extra };
}

/** Minimal Prisma stub for IntegrationClientService.createClient — no database, no network. */
function fakeCreatePrisma(activeClinics: string[]) {
  const created: Array<Record<string, unknown>> = [];
  let clinicLookups = 0;
  const prisma = {
    clinic: {
      findMany: async (args: { where?: { id?: { in?: string[] } } }) => {
        clinicLookups += 1;
        const wanted = args?.where?.id?.in ?? [];
        return wanted.filter((id) => activeClinics.includes(id)).map((id) => ({ id }));
      },
    },
    integrationClient: {
      create: async (args: { data: Record<string, unknown> }) => {
        created.push(args.data);
        return { id: "ic_new", ...args.data, createdAt: new Date("2026-12-19T00:00:00.000Z") };
      },
    },
  };
  return { prisma: prisma as never, created, lookups: () => clinicLookups };
}

function fakeClinicListPrisma(rows: Array<{ id: string; nameEn: string }>) {
  const calls: Array<{ where?: { id?: { in?: string[] } } }> = [];
  const prisma = {
    clinic: {
      findMany: async (args: { where?: { id?: { in?: string[] } } }) => {
        calls.push(args);
        const ids = args?.where?.id?.in;
        return rows.filter((r) => !ids || ids.includes(r.id));
      },
    },
  };
  return { prisma: prisma as never, calls };
}

describe("D-50 IntegrationClientService clinic scope (fail closed)", () => {
  const clientService = new IntegrationClientService(null as never);

  it("denies a principal with an empty allowedClinicIds list", () => {
    assert.equal(clientService.clinicAllowed(principal({ allowedClinicIds: [] }), "clinic-a"), false);
    assert.equal(clientService.clinicAllowed(principal({ allowedClinicIds: [] }), "clinic-b"), false);
  });

  it("denies a principal with a missing/undefined allowedClinicIds scope", () => {
    const missing = principal();
    delete (missing as Partial<IntegrationPrincipal>).allowedClinicIds;
    assert.equal(clientService.clinicAllowed(missing, "clinic-a"), false);
    assert.equal(
      clientService.clinicAllowed({ ...principal(), allowedClinicIds: undefined as unknown as string[] }, "clinic-a"),
      false,
    );
  });

  it("authenticateBearer maps a missing/blank stored allowlist to [] and denies clinic access", async () => {
    const prisma = {
      integrationClient: {
        findFirst: async () => ({
          id: "ic_1",
          clientKey: "ic_missing_scope",
          tenantId: "t1",
          name: "Legacy row",
          scopes: [IntegrationScope.APPOINTMENTS_READ],
          allowedClinicIds: undefined,
          secretHash: await bcrypt.hash("secret", 4),
        }),
        update: async () => ({}),
      },
    };
    const svc = new IntegrationClientService(prisma as never);
    const authenticated = await svc.authenticateBearer("ic_missing_scope", "secret");
    assert.deepEqual(authenticated.allowedClinicIds, []);
    assert.equal(svc.clinicAllowed(authenticated, "clinic-a"), false);
  });

  it("allows all-branch only through the explicit wildcard scope", () => {
    assert.equal(clientService.clinicAllowed(principal({ allowedClinicIds: ["*"] }), "clinic-a"), true);
    assert.equal(clientService.clinicAllowed(principal({ allowedClinicIds: ["*"] }), "clinic-z"), true);
    assert.equal(clientService.clinicAllowed(principal({ allowedClinicIds: ["*"] }), ""), false);
  });

  it("allows only the listed clinics for a valid scoped list", () => {
    const scoped = principal({ allowedClinicIds: ["clinic-a", "clinic-b"] });
    assert.equal(clientService.clinicAllowed(scoped, "clinic-a"), true);
    assert.equal(clientService.clinicAllowed(scoped, "clinic-b"), true);
    assert.equal(clientService.clinicAllowed(scoped, "clinic-c"), false);
    assert.equal(clientService.clinicAllowed(principal({ allowedClinicIds: [" clinic-a "] }), "clinic-a"), true);
  });

  it("keeps the legitimate admin path: GROUP_ADMIN and CLINIC_ADMIN can manage integration clients, others cannot", () => {
    assert.doesNotThrow(() => clientService.assertAdminManage(actor(UserRole.GROUP_ADMIN)));
    assert.doesNotThrow(() => clientService.assertAdminManage(actor(UserRole.CLINIC_ADMIN)));
    assert.doesNotThrow(() =>
      clientService.assertAdminManage(actor(UserRole.PHYSICIAN, { additionalRoles: [UserRole.GROUP_ADMIN] })),
    );
    assert.throws(() => clientService.assertAdminManage(actor(UserRole.PHYSICIAN)), UnauthorizedException);
    assert.throws(() => clientService.assertAdminManage(actor(UserRole.GROUP_ADMIN, { tenantId: null })), UnauthorizedException);
  });

  it("admin create stores an omitted or empty allowlist as [] (no access), never as a wildcard", async () => {
    const fake = fakeCreatePrisma(["clinic-a"]);
    const svc = new IntegrationClientService(fake.prisma);
    const admin = actor(UserRole.GROUP_ADMIN);

    const omitted = await svc.createClient("t1", admin, { name: "no scope" });
    const empty = await svc.createClient("t1", admin, { name: "empty scope", allowedClinicIds: [] });

    assert.deepEqual(omitted.allowedClinicIds, []);
    assert.deepEqual(empty.allowedClinicIds, []);
    assert.deepEqual(fake.created.map((row) => row.allowedClinicIds), [[], []]);
    assert.equal(fake.lookups(), 0);
  });

  it("admin create accepts the explicit wildcard from a tenant owner or GROUP_ADMIN only, never mixed with clinic ids", async () => {
    const fake = fakeCreatePrisma(["clinic-a"]);
    const svc = new IntegrationClientService(fake.prisma);
    const groupAdmin = actor(UserRole.GROUP_ADMIN);
    const tenantOwner = actor(UserRole.CLINIC_ADMIN, { userId: "u2", email: "owner@example.test", isTenantOwner: true });

    const byGroupAdmin = await svc.createClient("t1", groupAdmin, { name: "all clinics", allowedClinicIds: ["*"] });
    const byOwner = await svc.createClient("t1", tenantOwner, { name: "owner all clinics", allowedClinicIds: ["*"] });
    assert.deepEqual(byGroupAdmin.allowedClinicIds, ["*"]);
    assert.deepEqual(byOwner.allowedClinicIds, ["*"]);
    assert.ok(byGroupAdmin.bearerToken.startsWith("kio_live."));

    await assert.rejects(
      () => svc.createClient("t1", { ...tenantOwner, isTenantOwner: false }, { name: "clinic admin wildcard", allowedClinicIds: ["*"] }),
      ForbiddenException,
    );
    await assert.rejects(
      () => svc.createClient("t1", groupAdmin, { name: "mixed wildcard", allowedClinicIds: ["*", "clinic-a"] }),
      BadRequestException,
    );
    assert.equal(fake.lookups(), 0);
  });

  it("admin create validates a scoped list against active tenant clinics and keeps it", async () => {
    const fake = fakeCreatePrisma(["clinic-a", "clinic-b"]);
    const svc = new IntegrationClientService(fake.prisma);
    const clinicAdmin = actor(UserRole.CLINIC_ADMIN);

    const scoped = await svc.createClient("t1", clinicAdmin, {
      name: "scoped",
      allowedClinicIds: ["clinic-a", "clinic-b"],
    });
    assert.deepEqual(scoped.allowedClinicIds, ["clinic-a", "clinic-b"]);
    assert.ok(fake.lookups() >= 1);

    await assert.rejects(
      () => svc.createClient("t1", clinicAdmin, { name: "bad clinic", allowedClinicIds: ["clinic-a", "clinic-unknown"] }),
      BadRequestException,
    );
    assert.deepEqual(fake.created.at(-1)?.allowedClinicIds, ["clinic-a", "clinic-b"]);
  });
});

describe("D-50 integration clinic listing and cancel paths", () => {
  const clientService = new IntegrationClientService(null as never);
  const rows = [
    { id: "clinic-a", nameEn: "Clinic A" },
    { id: "clinic-b", nameEn: "Clinic B" },
  ];

  function appointmentsService(prisma: never) {
    return new IntegrationsAppointmentsService(prisma, {} as never, {} as never, clientService, {} as never, {} as never, {} as never);
  }

  it("listClinics returns no clinics for an empty or missing allowlist without querying", async () => {
    const fake = fakeClinicListPrisma(rows);
    const svc = appointmentsService(fake.prisma);

    const empty = await svc.listClinics(principal({ allowedClinicIds: [] }));
    assert.deepEqual(empty, { items: [] });

    const missing = principal();
    delete (missing as Partial<IntegrationPrincipal>).allowedClinicIds;
    const none = await svc.listClinics(missing);
    assert.deepEqual(none, { items: [] });
    assert.equal(fake.calls.length, 0);
  });

  it("listClinics returns the whole tenant only for the explicit wildcard, and only listed clinics for a scoped list", async () => {
    const fake = fakeClinicListPrisma(rows);
    const svc = appointmentsService(fake.prisma);

    const all = await svc.listClinics(principal({ allowedClinicIds: ["*"] }));
    assert.deepEqual(all.items.map((c) => c.id), ["clinic-a", "clinic-b"]);
    assert.equal(fake.calls[0]?.where?.id, undefined);

    const scoped = await svc.listClinics(principal({ allowedClinicIds: ["clinic-b"] }));
    assert.deepEqual(scoped.items.map((c) => c.id), ["clinic-b"]);
    assert.deepEqual(fake.calls[1]?.where?.id, { in: ["clinic-b"] });
  });

  it("appointment cancel is refused outside the clinic scope before any mutation", async () => {
    let cancels = 0;
    const appointments = {
      getByIdForIntegration: async () => ({ id: "a1", clinicId: "clinic-b", patientId: "p1", status: "BOOKED" }),
      cancelForIntegration: async () => {
        cancels += 1;
        return { id: "a1", clinicId: "clinic-b", patientId: "p1", status: "CANCELLED" };
      },
    };
    const audit = { recordIntegration: async () => undefined };
    const webhooks = { emit: () => undefined };
    const svc = new IntegrationsAppointmentsService(
      null as never,
      appointments as never,
      {} as never,
      clientService,
      audit as never,
      webhooks as never,
      {} as never,
    );

    await assert.rejects(() => svc.cancel(principal({ allowedClinicIds: ["clinic-a"] }), "a1"), ForbiddenException);
    await assert.rejects(() => svc.cancel(principal({ allowedClinicIds: [] }), "a1"), ForbiddenException);
    assert.equal(cancels, 0);

    const updated = await svc.cancel(principal({ allowedClinicIds: ["*"] }), "a1");
    assert.equal(updated.clinicId, "clinic-b");
    assert.equal(cancels, 1);
  });

  it("operation cancel is refused outside the clinic scope before any mutation", async () => {
    let cancels = 0;
    const operations = {
      getByIdForIntegration: async () => ({ id: "op1", clinicId: "clinic-b", patientId: "p1", status: "SCHEDULED" }),
      cancelForIntegration: async () => {
        cancels += 1;
        return { id: "op1", clinicId: "clinic-b", patientId: "p1", status: "CANCELLED" };
      },
    };
    const audit = { recordIntegration: async () => undefined };
    const webhooks = { emit: () => undefined };
    const svc = new IntegrationsOperationsService(
      null as never,
      operations as never,
      clientService,
      audit as never,
      webhooks as never,
    );

    await assert.rejects(() => svc.cancel(principal({ allowedClinicIds: ["clinic-a"] }), "op1"), ForbiddenException);
    await assert.rejects(() => svc.cancel(principal({ allowedClinicIds: [] }), "op1"), ForbiddenException);
    assert.equal(cancels, 0);

    const updated = await svc.cancel(principal({ allowedClinicIds: ["clinic-b"] }), "op1");
    assert.equal(updated.clinicId, "clinic-b");
    assert.equal(cancels, 1);
  });
});
