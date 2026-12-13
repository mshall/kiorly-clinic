import { BadRequestException, ConflictException, Injectable, Optional } from "@nestjs/common";
import { matchRecords } from "@kiorly/patient-identity";
import { Gender, PatientAcquisitionChannel, Prisma } from "@prisma/client";
import { normalizePhoneToE164 } from "../common/phone-e164";
import { PrismaService } from "../prisma/prisma.service";
import { MIN_PHONE_DIGITS, normalizePhoneDigits } from "../patients/patient-phone";
import { AuditService } from "../audit/audit.service";
import {
  canonicalPhone,
  isSamePersonOnSharedPhone,
  MARKETPLACE_INTAKE_SHARED_PHONE,
  PATIENT_IDENTITY_CONFLICT,
  toIdentityRecord,
} from "../patient-identity/identity-core.contract";
import { registrationProvenance } from "../patient-identity/registration-provenance.contract";

/** Never let an unrecognised gender string reach Prisma (it threw a 500, which Kiorly reads as "clinic busy"). */
export function normalizeMarketplaceGender(raw: unknown): Gender {
  switch (String(raw ?? "").trim().toUpperCase()) {
    case "M":
    case "MALE":
      return Gender.M;
    case "F":
    case "FEMALE":
      return Gender.F;
    case "OTHER":
      return Gender.OTHER;
    default:
      return Gender.UNKNOWN;
  }
}

export type MarketplacePatientInput = {
  phone: string;
  nationalId?: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAr?: string;
  lastNameAr?: string;
  /** Kiorly sends MALE | FEMALE | UNSPECIFIED; Kiorly's own enum is M | F | OTHER | UNKNOWN. Both are accepted. */
  gender?: Gender | string;
  email?: string;
};

@Injectable()
export class MarketplacePatientIntakeService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /**
   * Resolve or create the chart for a Kiorly-sourced booking.
   *  - National ID path: the same national id reuses that chart unless the sex or the name clearly conflicts (409 PATIENT_IDENTITY_CONFLICT).
   *  - Phone-only path: a phone is NOT an identity (households share phones). The existing chart on that phone is reused ONLY when the given
   *    AND family name agree (Arabic normalisation / transliteration keys) and the sexes do not conflict. Otherwise a NEW chart is created on the
   *    same phone (a child booked from a parent's phone) and flagged for duplicate review (audit reason KIOREX_INTAKE_SHARED_PHONE).
   * A national id on the incoming booking that differs from the one on a name-agreeing chart also means a different person.
   */
  async resolveOrCreate(tenantId: string, clinicId: string, input: MarketplacePatientInput): Promise<string> {
    const phone = input.phone?.trim();
    if (!phone || normalizePhoneDigits(phone).length < MIN_PHONE_DIGITS) {
      throw new BadRequestException("Valid phone is required");
    }
    const e164 = normalizePhoneToE164(phone) ?? phone;
    const nationalId = input.nationalId?.trim() || null;
    const incoming = {
      firstNameEn: input.firstNameEn,
      lastNameEn: input.lastNameEn,
      firstNameAr: input.firstNameAr ?? null,
      lastNameAr: input.lastNameAr ?? null,
      gender: normalizeMarketplaceGender(input.gender),
    };

    const result = await this.prisma.$transaction(async (tx) => {
      // Same lock key as patient registration, so two bookings of the same person cannot both create a chart.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`patient-phone:${tenantId}:${normalizePhoneDigits(e164)}`}))`;
      const select = {
        id: true, nationalId: true, phone: true, gender: true, dob: true, mrn: true,
        firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true,
      } as const;

      if (nationalId) {
        const byNationalId = await tx.patient.findFirst({ where: { tenantId, nationalId, deletedAt: null }, select });
        if (byNationalId) {
          const verdict = matchRecords(
            { ...toIdentityRecord({ id: "incoming", ...incoming, phone: e164, nationalId }), dob: undefined },
            toIdentityRecord(byNationalId),
          );
          if (verdict.outcome === "CONFLICT") {
            throw new ConflictException({
              code: PATIENT_IDENTITY_CONFLICT,
              message: "National ID matches a patient whose name or sex does not agree; cannot reuse automatically",
            });
          }
          return { id: byNationalId.id, flaggedAgainst: [] as string[], reused: true, outcome: "VERIFIED_EXISTING" };
        }
      }

      const onPhone = await this.findAllByPhone(tx, tenantId, e164, select);
      const sameChart = onPhone.find((p) => {
        if (!isSamePersonOnSharedPhone(p, incoming)) return false;
        const stored = p.nationalId?.trim();
        return !(nationalId && stored && stored !== nationalId); // a different national id is a different person
      });
      if (sameChart) {
        if (nationalId && !sameChart.nationalId?.trim()) {
          await tx.patient.update({ where: { id: sameChart.id }, data: { nationalId } });
        }
        return { id: sameChart.id, flaggedAgainst: [] as string[], reused: true, outcome: "POSSIBLE_MATCH" };
      }

      const mrn = await this.nextMrn(tx, tenantId);
      const created = await tx.patient.create({
        data: { ...registrationProvenance("MARKETPLACE"),
          tenantId,
          mrn,
          firstNameEn: input.firstNameEn.trim(),
          lastNameEn: input.lastNameEn.trim(),
          firstNameAr: (input.firstNameAr ?? input.firstNameEn).trim(),
          lastNameAr: (input.lastNameAr ?? input.lastNameEn).trim(),
          gender: incoming.gender,
          phone: e164,
          email: input.email?.trim() || null,
          nationalId,
          homeBranchId: clinicId,
          acquisitionChannel: PatientAcquisitionChannel.KIOREX,
        },
        select: { id: true },
      });
      return { id: created.id, flaggedAgainst: onPhone.map((p) => p.id), reused: false, outcome: onPhone.length ? "POSSIBLE_MATCH" : "NO_MATCH" };
    });

    if (result.flaggedAgainst.length) {
      await this.audit?.recordEvent({
        tenantId,
        actorId: null,
        clinicId,
        action: "PATIENT_DUPLICATE_REVIEW_FLAGGED",
        resource: "Patient",
        resourceId: result.id,
        metadata: { reasonCode: MARKETPLACE_INTAKE_SHARED_PHONE, existingPatientIds: result.flaggedAgainst.slice(0, 10), channel: "KIOREX" },
      });
    }
    // Onboarding analytics (no personal data): a Kiorly booking either reused a chart (a confirmed match) or created one.
    try {
      await this.prisma.onboardingEvent.create({
        data: { tenantId, clinicId, channel: "MARKETPLACE", stage: "COMPLETED", created: !result.reused, origin: "KIOREX", matchOutcome: result.outcome, duplicateConfirmed: result.outcome === "NO_MATCH" ? null : result.reused },
      });
    } catch { /* analytics never blocks a booking */ }
    return result.id;
  }

  private async findAllByPhone<S extends Prisma.PatientSelect>(
    tx: Prisma.TransactionClient,
    tenantId: string,
    phone: string,
    select: S,
  ) {
    // Compare in one canonical form: a stored "+2010..." and an incoming "010..." are the same line.
    const canon = (v: string) => normalizePhoneDigits(canonicalPhone(v) ?? v);
    const digits = canon(phone);
    const tail = digits.length >= 9 ? digits.slice(-9) : digits;
    const rows = await tx.patient.findMany({
      where: { tenantId, deletedAt: null, phone: { contains: tail } },
      select,
      orderBy: { createdAt: "asc" },
      take: 40,
    });
    return rows.filter((p) => canon((p as { phone: string }).phone) === digits) as unknown as Array<{
      id: string; nationalId: string | null; phone: string; gender: Gender; dob: Date | null; mrn: string;
      firstNameEn: string; lastNameEn: string; firstNameAr: string | null; lastNameAr: string | null;
    }>;
  }

  private async nextMrn(tx: Prisma.TransactionClient, tenantId: string): Promise<string> {
    for (let i = 0; i < 8; i++) {
      const mrn = `MRN-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
      const exists = await tx.patient.findFirst({ where: { tenantId, mrn } });
      if (!exists) return mrn;
    }
    throw new BadRequestException("Could not allocate MRN");
  }
}
