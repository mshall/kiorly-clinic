import { Gender } from "@prisma/client";
import type { CsvParsedRow } from "./csv-import-preview.core";

export interface MigrationPatientDraft {
  fingerprint: string;
  line: number;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAr: string | null;
  lastNameAr: string | null;
  phone: string;
  nationalId: string | null;
  email: string | null;
  gender: Gender;
  openingBalanceMinor?: number;
}

export function rowToMigrationPatientDraft(row: CsvParsedRow, normalizedPhone: string): MigrationPatientDraft | { reject: string } {
  const firstNameEn = (row.cells.firstNameEn ?? row.cells.name ?? "").trim();
  if (!firstNameEn) return { reject: "NAME_REQUIRED" };
  const lastNameEn = (row.cells.lastNameEn ?? "").trim() || "-";
  return {
    fingerprint: row.fingerprint,
    line: row.line,
    firstNameEn,
    lastNameEn,
    firstNameAr: row.cells.firstNameAr?.trim() || null,
    lastNameAr: row.cells.lastNameAr?.trim() || null,
    phone: normalizedPhone,
    nationalId: row.cells.nationalId?.trim() || null,
    email: row.cells.email?.trim() || null,
    gender: parseGender(row.cells.gender),
    ...(row.openingBalanceMinor !== undefined ? { openingBalanceMinor: row.openingBalanceMinor } : {}),
  };
}

function parseGender(raw: string | undefined): Gender {
  const g = (raw ?? "").trim().toUpperCase();
  if (g === "M" || g === "MALE") return Gender.M;
  if (g === "F" || g === "FEMALE") return Gender.F;
  return Gender.UNKNOWN;
}
