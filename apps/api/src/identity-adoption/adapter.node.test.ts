import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PrismaClient } from "@prisma/client";
import { dryRunMapping } from "@kiorly/contracts";
import { clinicIdentityRecords } from "./adapter";

// Synthetic rows. The fake has only findMany, so any write would throw.
const rows = {
  tenant: [{ id: "t1", name: "Synthetic Org", nameAr: "", defaultTaxRegistrationNumber: null, market: null }],
  clinic: [
    { id: "c1", parentClinicId: null, nameEn: "Main", nameAr: "الرئيسي", licenseNumber: "L-1", clinicalSpecialty: "POLYCLINIC" },
    { id: "c2", parentClinicId: "c1", nameEn: "Branch", nameAr: "فرع", licenseNumber: "", clinicalSpecialty: "POLYCLINIC" },
  ],
  user: [
    { id: "u1", displayName: "Doctor", role: "PHYSICIAN", profession: "DENTIST", clinicianVerification: { syndicateNumber: "S-9", verifiedName: null }, kiorexIdentityLink: { issuer: "kx", subject: "sub1" } },
    { id: "u2", displayName: "Nurse", role: "NURSE", profession: null, clinicianVerification: null, kiorexIdentityLink: null },
  ],
};
const prisma = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, { findMany: async () => v }])) as unknown as PrismaClient;

describe("clinic identity adoption", () => {
  it("maps organization, facility, branch and practitioners without blank registrations", async () => {
    const r = await clinicIdentityRecords(prisma);
    assert.deepEqual(r.map((x) => [x.kind, x.localId, x.licences.length]), [["ORGANIZATION", "t1", 0], ["FACILITY", "c1", 1], ["BRANCH", "c2", 0], ["PRACTITIONER", "u1", 1], ["PRACTITIONER", "u2", 0]]);
    assert.equal(r[2]!.parentLocalId, "c1");
    assert.deepEqual(r[3]!.licences[0], { authority: "EG_DENTIST_SYNDICATE", number: "S-9" });
    assert.deepEqual(r[3]!.account, { issuer: "kx", subject: "sub1" });
  });

  it("stands alone with no registry", async () => {
    const report = await dryRunMapping(await clinicIdentityRecords(prisma));
    assert.deepEqual(report.counts, { NO_MATCH_KEY: 3, REGISTRY_UNCONFIGURED: 2 });
    assert.ok(report.proposals.every((p) => p.state === "UNMAPPED"));
  });
});
