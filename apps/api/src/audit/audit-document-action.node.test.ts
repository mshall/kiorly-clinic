import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "./audit.service";

const OP_ID = "op1234567890abcdefghij";
const ENC_ID = "enc1234567890abcdefghi";
const PAT_ID = "pat1234567890abcdefghi";
const DOC_ID = "doc1234567890abcdefghi";

type RecordedAudit = { action?: string; resource?: string; resourceId?: string | null; tenantId?: string; actorId?: string | null };

function makeAudit(): { audit: AuditService; rows: RecordedAudit[] } {
  const rows: RecordedAudit[] = [];
  const fakePrisma = {
    // resolvePatientAuditContext looks these up for patient-owned resources; no match needed here.
    operation: { findFirst: async () => null },
    encounter: { findFirst: async () => null },
    appointment: { findFirst: async () => null },
    patient: { findFirst: async () => null },
    auditLog: {
      create: async ({ data }: { data: RecordedAudit }) => {
        rows.push(data);
        return data;
      },
    },
  } as unknown as PrismaService;
  return { audit: new AuditService(fakePrisma), rows };
}

const user = {
  userId: "user-1",
  tenantId: "tenant-1",
  email: "staff@example.com",
  role: UserRole.GROUP_ADMIN,
  additionalRoles: [],
} as unknown as JwtUser;

describe("audit labels for document routes", () => {
  it("operation document downloads/updates get OPERATION labels, not PATIENT ones", async () => {
    const { audit, rows } = makeAudit();
    const cases: Array<{ method: string; path: string; action: string }> = [
      { method: "GET", path: `operations/${OP_ID}/documents/${DOC_ID}/file`, action: "VIEW_OPERATION_DOCUMENT" },
      { method: "GET", path: `operations/${OP_ID}/documents/${DOC_ID}`, action: "VIEW_OPERATION_DOCUMENT" },
      { method: "POST", path: `operations/${OP_ID}/documents`, action: "UPLOAD_OPERATION_DOCUMENT" },
      { method: "DELETE", path: `operations/${OP_ID}/documents/${DOC_ID}`, action: "DELETE_OPERATION_DOCUMENT" },
    ];
    for (const c of cases) {
      rows.length = 0;
      await audit.recordFromHttp(user, c.method, `/api/v1/${c.path}`, undefined, undefined);
      assert.equal(rows.length, 1, `${c.method} ${c.path} is audited`);
      assert.equal(rows[0]!.action, c.action, `${c.method} ${c.path}`);
      assert.equal(rows[0]!.resource, "Document");
      assert.equal(rows[0]!.tenantId, "tenant-1");
      assert.equal(rows[0]!.actorId, "user-1");
    }
  });

  it("patient and encounter document labels are unchanged", async () => {
    const { audit, rows } = makeAudit();
    const cases: Array<{ method: string; path: string; action: string }> = [
      { method: "GET", path: `encounters/${ENC_ID}/documents/${DOC_ID}/file`, action: "VIEW_ENCOUNTER_DOCUMENT" },
      { method: "POST", path: `encounters/${ENC_ID}/documents`, action: "UPLOAD_ENCOUNTER_DOCUMENT" },
      { method: "DELETE", path: `encounters/${ENC_ID}/documents/${DOC_ID}`, action: "DELETE_ENCOUNTER_DOCUMENT" },
      { method: "GET", path: `patients/${PAT_ID}/documents/${DOC_ID}`, action: "VIEW_PATIENT_DOCUMENT" },
      { method: "POST", path: `patients/${PAT_ID}/documents`, action: "UPLOAD_PATIENT_DOCUMENT" },
      { method: "DELETE", path: `patients/${PAT_ID}/documents/${DOC_ID}`, action: "DELETE_PATIENT_DOCUMENT" },
    ];
    for (const c of cases) {
      rows.length = 0;
      await audit.recordFromHttp(user, c.method, `/api/v1/${c.path}`, undefined, undefined);
      assert.equal(rows.length, 1, `${c.method} ${c.path} is audited`);
      assert.equal(rows[0]!.action, c.action, `${c.method} ${c.path}`);
    }
  });

  it("a plain operation read keeps VIEW_OPERATION", async () => {
    const { audit, rows } = makeAudit();
    await audit.recordFromHttp(user, "GET", `/api/v1/operations/${OP_ID}`, undefined, undefined);
    // The operation lookup yields no patient, so the row is still written with a null patient.
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.action, "VIEW_OPERATION");
  });
});
