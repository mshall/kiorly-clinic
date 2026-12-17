import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Gender, SupportAccessStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { SupportAccessSessionService } from "./support-access-session.service";

/**
 * S22-R028 — default support chart masking, exercised directly on the service with a
 * fake Prisma client so it runs in the DB-less unit suite. The integration test
 * (pa04-support-access.integration.test.ts) covers the same contract against Postgres.
 */

const platformUser: JwtUser = {
  userId: "platform-w171",
  tenantId: null,
  email: "support-w171@example.com",
  role: UserRole.PLATFORM_SUPER_ADMIN,
  additionalRoles: [],
};

const patient = {
  id: "patient-w171-0001",
  mrn: "MRN-PA04-123456",
  firstNameEn: "Sara",
  lastNameEn: "Hassan",
  firstNameAr: "سارة",
  lastNameAr: "حسن",
  phone: "+201001234567",
  nationalId: "29801011234567",
  dob: new Date("1998-01-01T00:00:00.000Z"),
  gender: Gender.F,
  email: "sara@example.com",
};

function makeSession(phiUnmasked: boolean) {
  const now = Date.now();
  return {
    id: "support-session-w171",
    tenantId: "tenant-w171",
    requesterUserId: platformUser.userId,
    reason: "S22-R028 masking check",
    status: SupportAccessStatus.APPROVED,
    durationMinutes: 30,
    requestedUnmaskPhi: true,
    phiUnmasked,
    approverUserId: "owner-w171",
    decidedAt: new Date(now - 60_000),
    expiresAt: new Date(now + 30 * 60_000),
    createdAt: new Date(now - 120_000),
  };
}

function fakePrisma(phiUnmasked: boolean) {
  const session = makeSession(phiUnmasked);
  const writes = { readLogs: [] as unknown[], auditLogs: [] as unknown[] };
  const prisma = {
    supportAccessSession: {
      findMany: async () => [session],
      findUnique: async () => session,
    },
    patient: {
      findFirst: async () => patient,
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
    },
  };
  return { prisma: prisma as unknown as PrismaService, session, writes };
}

describe("SupportAccessSessionService.openPatientChart default masking (S22-R028)", () => {
  it("default view exposes no identifiable patient details and records a masked read", async () => {
    const { prisma, session, writes } = fakePrisma(false);
    const service = new SupportAccessSessionService(prisma);

    const chart = await service.openPatientChart(platformUser, session.tenantId, patient.id);

    assert.equal(chart.phiMasked, true);
    assert.equal(chart.supportSessionId, session.id);
    // Internal patient record id is not echoed back in the masked view.
    assert.equal(chart.id, null);
    // Names (EN + AR) are masked to first character + asterisks.
    assert.equal(chart.firstNameEn, "S***");
    assert.equal(chart.lastNameEn, "H***");
    assert.equal(chart.firstNameAr, "س***");
    assert.equal(chart.lastNameAr, "ح***");
    // MRN keeps only the last 4 characters.
    assert.equal(chart.mrn, "***3456");
    // Gender, DOB and email are withheld; phone/national id keep existing masking.
    assert.equal(chart.gender, null);
    assert.equal(chart.dateOfBirth, null);
    assert.equal(chart.email, null);
    assert.equal(chart.phone, "***4567");
    assert.equal(chart.nationalId, `${"*".repeat(10)}4567`);

    // Scan the rendered support view for every raw identifier of the synthetic patient.
    const rendered = JSON.stringify(chart);
    const rawIdentifiers: (string | null | undefined)[] = [
      patient.id,
      patient.mrn,
      patient.firstNameEn,
      patient.lastNameEn,
      patient.firstNameAr,
      patient.lastNameAr,
      patient.phone,
      patient.nationalId,
      patient.email,
      patient.dob.toISOString().slice(0, 10),
    ];
    for (const raw of rawIdentifiers) {
      assert.ok(raw);
      assert.equal(rendered.includes(raw), false, `masked support chart leaked "${raw}"`);
    }

    assert.equal(writes.readLogs.length, 1);
    assert.deepEqual(
      (writes.readLogs[0] as { data: { masked: boolean } }).data.masked,
      true,
    );
    assert.equal(writes.auditLogs.length, 1);
    assert.deepEqual(
      (writes.auditLogs[0] as { data: { metadata: { masked: boolean } } }).data.metadata.masked,
      true,
    );
  });

  it("unmasked view returns raw values as before", async () => {
    const { prisma, session, writes } = fakePrisma(true);
    const service = new SupportAccessSessionService(prisma);

    const chart = await service.openPatientChart(platformUser, session.tenantId, patient.id);

    assert.equal(chart.phiMasked, false);
    assert.equal(chart.supportSessionId, session.id);
    assert.equal(chart.id, patient.id);
    assert.equal(chart.mrn, patient.mrn);
    assert.equal(chart.firstNameEn, "Sara");
    assert.equal(chart.lastNameEn, "Hassan");
    assert.equal(chart.firstNameAr, "سارة");
    assert.equal(chart.lastNameAr, "حسن");
    assert.equal(chart.gender, Gender.F);
    assert.equal(chart.phone, "+201001234567");
    assert.equal(chart.nationalId, "29801011234567");
    assert.equal(chart.dateOfBirth, "1998-01-01");
    assert.equal(chart.email, "sara@example.com");

    assert.equal(writes.readLogs.length, 1);
    assert.equal((writes.readLogs[0] as { data: { masked: boolean } }).data.masked, false);
  });
});
