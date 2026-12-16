import type { ClinicalSpecialty } from "@prisma/client";

export const PROVIDER_PROFILE_COMPLETENESS_MIN = 80;

export const PROVIDER_PROFILE_UPDATED_TOPIC = "PROVIDER_PROFILE_UPDATED";

export type ProviderEducationEntry = {
  degreeEn: string;
  degreeAr?: string;
  institutionEn?: string;
  institutionAr?: string;
};

export type ProviderProfileJson = {
  displayNameEn?: string;
  displayNameAr?: string;
  titleEn?: string;
  titleAr?: string;
  specialty?: ClinicalSpecialty | string;
  subSpecialties?: string[];
  gender?: "MALE" | "FEMALE" | "UNSPECIFIED";
  languages?: string[];
  bioEn?: string;
  bioAr?: string;
  education?: ProviderEducationEntry[];
  yearsExperience?: number;
  photoRelativePath?: string;
  photoOriginalName?: string;
  /** S02: bytes of the profile photo billed to Tenant.storageBytesUsed. */
  photoSizeBytes?: number;
  feesByAppointmentTypeId?: Record<string, number>;
  acceptedPayerIds?: string[];
  clinicPhotoRelativePaths?: string[];
  amenities?: string[];
  parking?: boolean;
  wheelchairAccess?: boolean;
};

export function parseProviderProfileJson(raw: unknown): ProviderProfileJson {
  if (!raw || typeof raw !== "object") return {};
  return raw as ProviderProfileJson;
}

type CompletenessInput = {
  profile: ProviderProfileJson;
  hasMarketplaceFees: boolean;
  clinicHasGeo: boolean;
  clinicHasAddress: boolean;
};

export type ProviderProfileCheckKey =
  | "displayNameEn" | "displayNameAr" | "specialty" | "bioEn" | "bioAr" | "photo" | "languages" | "yearsExperience" | "education" | "fees" | "geo" | "address" | "amenities";

/** One list of checks feeds both the percentage and the "what is missing" list of the Growth public-profile card, so the two can never disagree. */
export function providerProfileChecks(input: CompletenessInput): { key: ProviderProfileCheckKey; ok: boolean; weight: number }[] {
  const p = input.profile;
  return [
    { key: "displayNameEn", ok: Boolean(p.displayNameEn?.trim()), weight: 8 },
    { key: "displayNameAr", ok: Boolean(p.displayNameAr?.trim()), weight: 8 },
    { key: "specialty", ok: Boolean(p.specialty), weight: 10 },
    { key: "bioEn", ok: Boolean(p.bioEn?.trim() && p.bioEn.trim().length >= 40), weight: 9 },
    { key: "bioAr", ok: Boolean(p.bioAr?.trim() && p.bioAr.trim().length >= 40), weight: 9 },
    { key: "photo", ok: Boolean(p.photoRelativePath?.trim()), weight: 12 },
    { key: "languages", ok: Array.isArray(p.languages) && p.languages.length > 0, weight: 6 },
    { key: "yearsExperience", ok: typeof p.yearsExperience === "number" && p.yearsExperience >= 0, weight: 5 },
    { key: "education", ok: Array.isArray(p.education) && p.education.length > 0, weight: 5 },
    { key: "fees", ok: input.hasMarketplaceFees, weight: 10 },
    { key: "geo", ok: input.clinicHasGeo, weight: 10 },
    { key: "address", ok: input.clinicHasAddress, weight: 5 },
    { key: "amenities", ok: Array.isArray(p.amenities) && p.amenities.length > 0, weight: 3 },
  ];
}

export function providerProfileCompletenessPercent(input: CompletenessInput): number {
  const checks = providerProfileChecks(input);
  const total = checks.reduce((s, c) => s + c.weight, 0);
  const earned = checks.filter((c) => c.ok).reduce((s, c) => s + c.weight, 0);
  return Math.round((earned / total) * 100);
}

export function profileTriggersVerificationRereview(
  prev: ProviderProfileJson,
  next: ProviderProfileJson,
): boolean {
  const nameChanged =
    (prev.displayNameEn?.trim() ?? "") !== (next.displayNameEn?.trim() ?? "") ||
    (prev.displayNameAr?.trim() ?? "") !== (next.displayNameAr?.trim() ?? "");
  const specialtyChanged = (prev.specialty ?? "") !== (next.specialty ?? "");
  return nameChanged || specialtyChanged;
}