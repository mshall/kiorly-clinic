import { BadRequestException } from "@nestjs/common";
import { decodeEgyptianNationalId } from "@kiorly/patient-identity";
import { toSexValue } from "./identity-core";

/**
 * Egyptian National ID guard for patient create/update (market EG only).
 * FORMAT CHECK ONLY: structure, century digit, a real birth date not in the future and a known governorate code. The 14th (check) digit is NOT
 * verified and nothing here says the number was issued, belongs to the person or is still valid. Never government verification.
 */
export const NATIONAL_ID_INVALID = "NATIONAL_ID_INVALID";
export const NATIONAL_ID_DOB_MISMATCH = "NATIONAL_ID_DOB_MISMATCH";
export const NATIONAL_ID_SEX_MISMATCH = "NATIONAL_ID_SEX_MISMATCH";

export interface NationalIdDecoded {
  /** YYYY-MM-DD decoded from the number. A SUGGESTION: it is never written to the patient automatically. */
  birthDate: string | null;
  sex: "male" | "female" | null;
  governorateCode: string | null;
  governorateNameEn: string | null;
  governorateNameAr: string | null;
  /** Always true: this is a format check, not a government lookup. */
  formatCheckOnly: true;
  checkDigitVerified: false;
}

export function isEgyptMarket(marketCode?: string | null): boolean {
  return (marketCode ?? "").toUpperCase() === "EG";
}

export function decodeForDisplay(nationalId: string, now: Date = new Date()): NationalIdDecoded | null {
  const r = decodeEgyptianNationalId(nationalId, { now });
  if (!r.valid) return null;
  return {
    birthDate: r.birthDate,
    sex: r.sex,
    governorateCode: r.governorate?.code ?? null,
    governorateNameEn: r.governorate?.nameEn ?? null,
    governorateNameAr: r.governorate?.nameAr ?? null,
    formatCheckOnly: true,
    checkDigitVerified: false,
  };
}

export interface NationalIdGuardInput {
  marketCode?: string | null;
  nationalId?: string | null;
  /** YYYY-MM-DD (or any ISO date string; only the first 10 chars are compared). */
  dob?: string | null;
  gender?: string | null;
  identityMismatchAcknowledged?: boolean;
  now?: Date;
}

/** Returns the decoded fields (for the UI to OFFER) or null when no check applies; throws 400 NATIONAL_ID_INVALID / _DOB_MISMATCH / _SEX_MISMATCH. */
export function guardNationalId(input: NationalIdGuardInput): NationalIdDecoded | null {
  const nid = input.nationalId?.trim();
  if (!nid || !isEgyptMarket(input.marketCode)) return null;
  const now = input.now ?? new Date();
  const r = decodeEgyptianNationalId(nid, { now });
  if (!r.valid) {
    throw new BadRequestException({
      code: NATIONAL_ID_INVALID,
      message: "National ID format is not valid",
      reasons: r.errors,
      formatCheckOnly: true,
    });
  }
  const decoded = decodeForDisplay(nid, now)!;
  if (input.identityMismatchAcknowledged !== true) {
    const dob = input.dob?.trim().slice(0, 10);
    if (dob && decoded.birthDate && dob !== decoded.birthDate) {
      throw new BadRequestException({
        code: NATIONAL_ID_DOB_MISMATCH,
        message: "Date of birth differs from the date encoded in the National ID",
        decodedBirthDate: decoded.birthDate,
        canAcknowledge: true,
      });
    }
    const sex = toSexValue(input.gender);
    if (sex && decoded.sex && sex !== decoded.sex) {
      throw new BadRequestException({
        code: NATIONAL_ID_SEX_MISMATCH,
        message: "Sex differs from the sex encoded in the National ID",
        decodedSex: decoded.sex,
        canAcknowledge: true,
      });
    }
  }
  return decoded;
}
