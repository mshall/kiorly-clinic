import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { PatientCrmService } from "./patient-crm.service";

const emptyPrisma = {
  patient: { findMany: async () => [] },
  appointment: { groupBy: async () => [] },
} as never;

const user = (role: UserRole, isTenantOwner = false) => ({ sub: "u1", tenantId: "t1", role, roles: [role], isTenantOwner }) as unknown as JwtUser;

describe("PatientCrmService role gate", () => {
  const svc = new PatientCrmService(emptyPrisma);
  it("rejects roles outside the CRM reader set", async () => {
    await assert.rejects(() => svc.segmentSummary("t1", user(UserRole.RECEPTIONIST)), /Not allowed/);
  });
  it("allows group admin and returns an empty summary", async () => {
    const out = await svc.segmentSummary("t1", user(UserRole.GROUP_ADMIN));
    assert.equal(out.total, 0);
  });
});
