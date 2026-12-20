/**
 * Canonical identity adoption (Universal Identity Framework). Describes Clinic and Nurse-edition records in the shared
 * contract shape. Read only: Clinic ids stay authoritative and nothing is linked or written.
 */
import type { PrismaClient } from "@prisma/client";
import { assumedAuthority, licences, type LocalIdentityRecord } from "@kiorly/contracts";

const rec = (r: Omit<LocalIdentityRecord, "contractVersion" | "product">): LocalIdentityRecord => ({ contractVersion: "1", product: "CLINIC", ...r });

export async function clinicIdentityRecords(prisma: PrismaClient, tenantId?: string): Promise<LocalIdentityRecord[]> {
  const tenants = await prisma.tenant.findMany({
    where: tenantId ? { id: tenantId } : {},
    select: { id: true, name: true, nameAr: true, defaultTaxRegistrationNumber: true, market: { select: { code: true } } },
    orderBy: { id: "asc" },
  });
  const out: LocalIdentityRecord[] = [];
  for (const t of tenants) {
    const market = t.market?.code ?? "EG";
    out.push(rec({ kind: "ORGANIZATION", localOrgId: t.id, localId: t.id, market, nameEn: t.name, nameAr: t.nameAr || undefined, licences: licences(assumedAuthority.tax(market), t.defaultTaxRegistrationNumber) }));
    const clinics = await prisma.clinic.findMany({
      where: { tenantId: t.id },
      select: { id: true, parentClinicId: true, nameEn: true, nameAr: true, licenseNumber: true, clinicalSpecialty: true },
      orderBy: { id: "asc" },
    });
    for (const c of clinics) {
      out.push(rec({
        kind: c.parentClinicId ? "BRANCH" : "FACILITY", localOrgId: t.id, localId: c.id, market, nameEn: c.nameEn, nameAr: c.nameAr, classification: c.clinicalSpecialty,
        ...(c.parentClinicId ? { parentLocalId: c.parentClinicId } : {}), licences: licences(assumedAuthority.facility(market), c.licenseNumber),
      }));
    }
    const users = await prisma.user.findMany({
      where: { tenantId: t.id, deletedAt: null, OR: [{ role: { in: ["PHYSICIAN", "NURSE"] } }, { profession: { not: null } }] },
      select: {
        id: true, displayName: true, role: true, profession: true,
        clinicianVerification: { select: { syndicateNumber: true, verifiedName: true } },
        kiorlyIdentityLink: { select: { issuer: true, subject: true } },
      },
      orderBy: { id: "asc" },
    });
    for (const u of users) {
      const profession = u.profession ?? u.role;
      const link = u.kiorlyIdentityLink;
      out.push(rec({
        kind: "PRACTITIONER", localOrgId: t.id, localId: u.id, market, nameEn: u.clinicianVerification?.verifiedName ?? u.displayName, classification: profession,
        licences: licences(assumedAuthority.syndicate(market, profession), u.clinicianVerification?.syndicateNumber),
        ...(link ? { account: { issuer: link.issuer, subject: link.subject } } : {}),
      }));
    }
  }
  return out;
}
