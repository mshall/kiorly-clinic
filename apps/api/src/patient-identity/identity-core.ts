import {
  arabicToLatinKey,
  hasArabicLetters,
  latinSkeletonKey,
  maskNationalId,
  maskPhone,
  normalizeArabicName,
  normalizeEgyptianMobile,
  transliterationKeys,
  type PatientRecord,
  type SexValue,
} from "@kiorly/patient-identity";
import { Gender } from "@prisma/client";
import { normalizePhoneToE164 } from "../common/phone-e164";

/**
 * Pure helpers shared by the match service, the Kiorly intake rule and the National ID guard.
 * No I/O, no clock, no patient value ever leaves in an error message.
 */

export type NamedPerson = {
  firstNameEn?: string | null;
  lastNameEn?: string | null;
  firstNameAr?: string | null;
  lastNameAr?: string | null;
  gender?: Gender | string | null;
};

export const PATIENT_IDENTITY_CONFLICT = "PATIENT_IDENTITY_CONFLICT";
export const MARKETPLACE_INTAKE_SHARED_PHONE = "KIORLY_INTAKE_SHARED_PHONE";
export const STAFF_SHARED_PHONE_CONFIRMED = "STAFF_SHARED_PHONE_CONFIRMED";

const clean = (s?: string | null): string => (s ?? "").trim();

/** Comparison form of ONE name word: same-script words compare by key, cross-script words by consonant skeleton. */
type WordForm = { script: "ar" | "lat"; key: string; skeleton: string };

function wordForm(raw: string): WordForm | null {
  const w = clean(raw);
  if (!w) return null;
  if (hasArabicLetters(w)) {
    const norm = normalizeArabicName(w).replace(/\s+/g, "");
    return norm ? { script: "ar", key: norm, skeleton: arabicToLatinKey(w) } : null;
  }
  const keys = transliterationKeys(w).join("");
  return keys ? { script: "lat", key: keys, skeleton: latinSkeletonKey(w) } : null;
}

/** Does one name (given or family) agree between two people? Same-script keys when both sides have a same-script pair, otherwise the cross-script skeleton. */
function wordsAgree(aVariants: string[], bVariants: string[]): boolean {
  const a = aVariants.map(wordForm).filter((x): x is WordForm => !!x);
  const b = bVariants.map(wordForm).filter((x): x is WordForm => !!x);
  if (!a.length || !b.length) return false;
  let sawSameScript = false;
  for (const x of a) {
    for (const y of b) {
      if (x.script !== y.script) continue;
      sawSameScript = true;
      if (x.key === y.key) return true;
    }
  }
  if (sawSameScript) return false;
  return a.some((x) => b.some((y) => x.skeleton !== "" && x.skeleton === y.skeleton));
}

/**
 * True only when the GIVEN name and the FAMILY name both agree (Arabic normalisation, or transliteration keys for Latin names, or the
 * cross-script consonant skeleton when no same-script pair exists). Either name missing on either side means "do not know" = false.
 * Conservative on purpose: a false "agree" puts two people on one chart, a false "disagree" only creates a duplicate a human can merge.
 */
export function fullNamesAgree(a: NamedPerson, b: NamedPerson): boolean {
  const givenA = [clean(a.firstNameEn), clean(a.firstNameAr)].filter(Boolean);
  const givenB = [clean(b.firstNameEn), clean(b.firstNameAr)].filter(Boolean);
  const famA = [clean(a.lastNameEn), clean(a.lastNameAr)].filter(Boolean);
  const famB = [clean(b.lastNameEn), clean(b.lastNameAr)].filter(Boolean);
  return wordsAgree(givenA, givenB) && wordsAgree(famA, famB);
}

/** Given name only (used when a source has no family name at all, e.g. an import row with a single name). */
export function givenNamesAgree(a: NamedPerson, b: NamedPerson): boolean {
  return wordsAgree(
    [clean(a.firstNameEn), clean(a.firstNameAr)].filter(Boolean),
    [clean(b.firstNameEn), clean(b.firstNameAr)].filter(Boolean),
  );
}

const known = (g?: Gender | string | null): "M" | "F" | null => {
  const v = String(g ?? "").toUpperCase();
  return v === "M" || v === "MALE" ? "M" : v === "F" || v === "FEMALE" ? "F" : null;
};

/** Both sexes known and different. UNKNOWN / OTHER / missing never conflict. */
export function sexConflict(a?: Gender | string | null, b?: Gender | string | null): boolean {
  const x = known(a), y = known(b);
  return !!x && !!y && x !== y;
}

/** Same person on a shared phone? Names must agree and the recorded sexes must not conflict. */
export function isSamePersonOnSharedPhone(existing: NamedPerson, incoming: NamedPerson): boolean {
  return fullNamesAgree(existing, incoming) && !sexConflict(existing.gender, incoming.gender);
}

export function toSexValue(g?: Gender | string | null): SexValue | undefined {
  const v = known(g);
  return v === "M" ? "male" : v === "F" ? "female" : undefined;
}

/** Canonical phone for matching: Egyptian mobile first (format only), then the repo-wide E.164 normaliser, else null. */
export function canonicalPhone(raw?: string | null): string | undefined {
  const t = clean(raw);
  if (!t) return undefined;
  const eg = normalizeEgyptianMobile(t);
  if (eg.valid && eg.e164) return eg.e164;
  return normalizePhoneToE164(t) ?? undefined;
}

export type PatientRowForIdentity = NamedPerson & {
  id: string;
  mrn?: string | null;
  dob?: Date | string | null;
  phone?: string | null;
  nationalId?: string | null;
};

const isoDate = (d?: Date | string | null): string | undefined => {
  if (!d) return undefined;
  const dt = d instanceof Date ? d : new Date(d);
  return Number.isNaN(dt.getTime()) ? undefined : dt.toISOString().slice(0, 10);
};

const fullName = (first?: string | null, last?: string | null): string | undefined => {
  const s = `${clean(first)} ${clean(last)}`.trim();
  return s || undefined;
};

/** Patient row to the engine's record. Arabic and English names are kept in their own slot; an Arabic slot that holds Latin text is moved to the English slot. */
export function toIdentityRecord(p: PatientRowForIdentity, country = "EG"): PatientRecord {
  const ar = fullName(p.firstNameAr, p.lastNameAr);
  const en = fullName(p.firstNameEn, p.lastNameEn);
  const rec: PatientRecord = { id: p.id };
  if (ar && hasArabicLetters(ar)) rec.nameAr = ar;
  const enOrLatinAr = [en, ar && !hasArabicLetters(ar) ? ar : undefined].filter(Boolean)[0];
  if (enOrLatinAr) rec.nameEn = enOrLatinAr;
  const dob = isoDate(p.dob);
  if (dob) rec.dob = dob;
  const sex = toSexValue(p.gender);
  if (sex) rec.sex = sex;
  const mobile = canonicalPhone(p.phone);
  if (mobile) rec.mobileE164 = mobile;
  const nid = clean(p.nationalId);
  if (nid) { rec.nationalId = nid; rec.nationalIdCountry = country; }
  if (p.mrn) rec.mrn = p.mrn;
  return rec;
}

/** Masked display fields for a patient (staff may see the name; identifiers are always masked in match results). */
export function maskedIdentifiers(p: { nationalId?: string | null; phone?: string | null }) {
  return { nationalIdMasked: maskNationalId(p.nationalId), phoneMasked: maskPhone(canonicalPhone(p.phone) ?? p.phone) };
}
