import {
  blockingKeys, buildExistingIndex, getCountryAdapter, hasArabicLetters, maskNationalId, maskPhone, planImport, rowIdempotencyKey, suggestColumnMapping, toAsciiDigits,
  type ColumnSuggestion, type ImportPlan, type ImportPlanRow, type PatientRecord,
} from "@kiorly/patient-identity";
import { Gender } from "@prisma/client";
import { toIdentityRecord } from "../../patient-identity/identity-core.contract";
import type { PrismaService } from "../../prisma/prisma.service";
import type { SheetRows } from "./import-parse";
import type { ImportRowError, PatientImportRow } from "./import-validate";

/**
 * Patient import, identity side: column mapping (engine, Arabic and English headers), Egyptian aware row checks and the engine planner dry run.
 * Nothing here writes a patient. The planner never updates anything: a row is CREATE, skipped, sent to review, CONFLICT or INVALID.
 */

/** Targets a column can be mapped to. The engine's canonical fields plus email (the engine has no email field). */
export const PATIENT_MAP_TARGETS = ["name", "nameAr", "nameEn", "mobile", "nationalId", "dob", "sex", "email", "passportNo", "mrn", "approxAge"] as const;
export type PatientMapTarget = (typeof PATIENT_MAP_TARGETS)[number];
/** Targets the Clinic patient table can hold today. The rest are reported back as ignored (never stored). */
export const UNSUPPORTED_TARGETS: readonly PatientMapTarget[] = ["passportNo", "mrn", "approxAge"];

const EMAIL_HEADERS = ["email", "e-mail", "email address", "البريد الإلكتروني", "البريد الالكتروني", "الايميل", "الإيميل", "ايميل"];

export interface MappingSuggestion extends Omit<ColumnSuggestion, "field"> { field: PatientMapTarget | null }

/** Engine suggestions plus the email column the engine does not know. The user confirms or edits them in the wizard. */
export function suggestPatientMapping(headers: string[]): MappingSuggestion[] {
  const base = suggestColumnMapping(headers) as MappingSuggestion[];
  const norm = (h: string) => h.replace(/﻿/g, "").trim().toLowerCase();
  let emailTaken = false;
  return base.map((s) => {
    if (!emailTaken && !s.field && EMAIL_HEADERS.includes(norm(s.header))) { emailTaken = true; return { header: s.header, field: "email", confidence: 0.95, reason: "MATCH_EXACT" }; }
    return s;
  });
}

/** Header already one of the template's own (key, English or Arabic label)? Then the existing import path is used unchanged. */
export function isTemplateHeaderRow(keys: (string | null)[]): boolean {
  return keys.some((k) => k === "firstNameEn" || k === "firstNameAr") && keys.includes("phone");
}

const TEMPLATE_HEADER = ["firstNameEn", "lastNameEn", "firstNameAr", "lastNameAr", "phone", "nationalId", "dob", "gender", "email"] as const;

function splitName(full: string): { first: string; last: string } {
  const t = full.replace(/\s+/g, " ").trim();
  if (!t) return { first: "", last: "" };
  const i = t.indexOf(" ");
  return i < 0 ? { first: t, last: "" } : { first: t.slice(0, i), last: t.slice(i + 1) };
}

const SEX_TO_GENDER: Record<string, string> = { m: "M", male: "M", man: "M", boy: "M", ذكر: "M", ولد: "M", رجل: "M", f: "F", female: "F", woman: "F", girl: "F", انثى: "F", انثي: "F", أنثى: "F", بنت: "F", سيدة: "F", سيده: "F" };

/** Day first, Arabic digits and an ISO date all become `dd/mm/yyyy` for the template validator; anything else passes through (and fails there with DATE_INVALID). */
function dobForTemplate(raw: string): string {
  const s = toAsciiDigits(raw).trim();
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : s;
}

/**
 * Rewrites a spreadsheet into the template layout using a confirmed mapping (source header -> target). Full names are split at the first space
 * (the first word is the given name, the rest the family name; a single word has no family name: nothing is invented). Returns the template grid and the targets the table cannot hold.
 */
export function applyPatientMapping(rows: SheetRows, mapping: Record<string, PatientMapTarget | null | undefined>): { rows: SheetRows; ignoredTargets: PatientMapTarget[] } {
  if (!rows.length) return { rows: [], ignoredTargets: [] };
  const header = rows[0]!;
  const col = new Map<PatientMapTarget, number>();
  const ignored = new Set<PatientMapTarget>();
  header.forEach((h, i) => {
    const t = mapping[h];
    if (!t || !(PATIENT_MAP_TARGETS as readonly string[]).includes(t)) return;
    if (UNSUPPORTED_TARGETS.includes(t)) { ignored.add(t); return; }
    if (!col.has(t)) col.set(t, i);
  });
  const out: SheetRows = [[...TEMPLATE_HEADER]];
  for (const r of rows.slice(1)) {
    const get = (t: PatientMapTarget) => { const i = col.get(t); return i === undefined ? "" : (r[i] ?? "").trim(); };
    let fnEn = "", lnEn = "", fnAr = "", lnAr = "";
    const put = (full: string, script: "ar" | "en" | "auto") => {
      if (!full) return;
      const { first, last } = splitName(full);
      const ar = script === "ar" || (script === "auto" && hasArabicLetters(full));
      if (ar) { fnAr = fnAr || first; lnAr = lnAr || last; } else { fnEn = fnEn || first; lnEn = lnEn || last; }
    };
    put(get("nameAr"), "ar"); put(get("nameEn"), "en"); put(get("name"), "auto");
    const sex = get("sex");
    const g = sex ? SEX_TO_GENDER[sex.trim().toLowerCase()] ?? SEX_TO_GENDER[sex.trim()] ?? sex : "";
    out.push([fnEn, lnEn, fnAr, lnAr, get("mobile"), toAsciiDigits(get("nationalId")), dobForTemplate(get("dob")), g, get("email")]);
  }
  return { rows: out, ignoredTargets: [...ignored] };
}

// ------------------------------------------------------------------------------------------------ Egyptian aware checks

/**
 * Engine checks on rows the template validator accepted: a national id must decode (structure, century, real birth date, governorate) and, when the row also has
 * a date of birth or a sex, they must agree with the number. Failing rows move to the error list; nothing is repaired or filled in from the number.
 * The check digit is NOT verified (no published algorithm) and this is format validation, not government verification.
 */
export function engineRowChecks(valid: PatientImportRow[], country: string, now = new Date()): { valid: PatientImportRow[]; errors: ImportRowError[] } {
  const adapter = getCountryAdapter(country);
  if (!adapter || adapter.status !== "complete" || !adapter.decodeNationalId) return { valid, errors: [] };
  const keep: PatientImportRow[] = [];
  const errors: ImportRowError[] = [];
  for (const r of valid) {
    if (!r.nationalId) { keep.push(r); continue; }
    const d = adapter.decodeNationalId(r.nationalId, { now });
    if (!d.valid) { errors.push({ row: r.row, field: "nationalId", code: "NATIONAL_ID_INVALID" }); continue; }
    const rowDob = r.dob ? r.dob.slice(0, 10) : null;
    if (rowDob && d.birthDate && rowDob !== d.birthDate) { errors.push({ row: r.row, field: "dob", code: "DOB_NID_MISMATCH" }); continue; }
    const sex = r.gender === Gender.M ? "male" : r.gender === Gender.F ? "female" : null;
    if (sex && d.sex && d.sex !== sex) { errors.push({ row: r.row, field: "gender", code: "SEX_NID_MISMATCH" }); continue; }
    keep.push(r);
  }
  return { valid: keep, errors };
}

// ------------------------------------------------------------------------------------------------ planner dry run

export function toPlanRecord(r: PatientImportRow, country: string): PatientRecord {
  const rec: PatientRecord = {};
  const ar = `${r.firstNameAr ?? ""} ${r.lastNameAr ?? ""}`.trim();
  const en = `${r.firstNameEn} ${r.lastNameEn}`.trim();
  if (ar && hasArabicLetters(ar)) rec.nameAr = ar;
  if (en && !hasArabicLetters(en)) rec.nameEn = en;
  else if (en && !rec.nameAr) rec.nameAr = en; // template validator copies an Arabic-only name into the English slot
  rec.mobileE164 = r.phone;
  if (r.nationalId) { rec.nationalId = r.nationalId; rec.nationalIdCountry = country; }
  if (r.dob) rec.dob = r.dob.slice(0, 10);
  if (r.gender === Gender.M) rec.sex = "male"; else if (r.gender === Gender.F) rec.sex = "female";
  return rec;
}

/** Existing patients that could match any of the rows: indexed, tenant scoped lookups on national id, phone and first name, in chunks. */
export async function fetchExistingCandidates(prisma: PrismaService, tenantId: string, rows: PatientImportRow[], country: string): Promise<PatientRecord[]> {
  const nids = new Set<string>(), phones = new Set<string>(), firstEn = new Set<string>(), firstAr = new Set<string>();
  for (const r of rows) {
    if (r.nationalId) nids.add(r.nationalId);
    phones.add(r.phone);
    if (r.phone.startsWith("+20")) phones.add(`0${r.phone.slice(3)}`);
    for (const v of [r.firstNameEn]) if (v) { firstEn.add(v); firstEn.add(v.charAt(0).toUpperCase() + v.slice(1).toLowerCase()); }
    if (r.firstNameAr) firstAr.add(r.firstNameAr);
  }
  const select = { id: true, mrn: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, dob: true, gender: true, phone: true, nationalId: true } as const;
  const found = new Map<string, PatientRecord>();
  const run = async (field: "nationalId" | "phone" | "firstNameEn" | "firstNameAr", values: Set<string>) => {
    const list = [...values];
    for (let i = 0; i < list.length; i += 500) {
      const chunk = list.slice(i, i + 500);
      const hits = await prisma.patient.findMany({ where: { tenantId, deletedAt: null, [field]: { in: chunk } }, select, take: 20_000 });
      for (const p of hits) if (!found.has(p.id)) found.set(p.id, toIdentityRecord(p, country));
    }
  };
  await run("nationalId", nids); await run("phone", phones); await run("firstNameEn", firstEn); await run("firstNameAr", firstAr);
  return [...found.values()];
}

/** Largest group of rows sharing identity blocking keys that the planner is run on at once (cost grows with the square of a group). Rows beyond it go to review. */
export const PLAN_GROUP_LIMIT = 400;
const BLOCK_KEY = "kx-plan-blocking-key";

/** Connected groups of rows that share at least one blocking key. Rows in different groups can never be compared, so planning group by group gives the same answer as planning the file at once. */
export function groupRows(records: Array<{ rowNumber: number; record: PatientRecord }>): number[][] {
  const parent = records.map((_, i) => i);
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]!]!; x = parent[x]!; } return x; };
  const owner = new Map<string, number>();
  records.forEach((r, i) => {
    for (const k of blockingKeys(r.record, BLOCK_KEY)) {
      const o = owner.get(k);
      if (o === undefined) owner.set(k, i); else { const a = find(o), b = find(i); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); }
    }
  });
  const groups = new Map<number, number[]>();
  records.forEach((_, i) => { const g = find(i); const l = groups.get(g); if (l) l.push(i); else groups.set(g, [i]); });
  return [...groups.values()];
}

export interface PlannedRows { rows: ImportPlanRow[]; summary: ImportPlan["summary"] }

/**
 * Dry run: classifies every valid row against the file itself and the existing patients with the engine planner. A group of more than PLAN_GROUP_LIMIT rows
 * that all look alike (e.g. thousands of rows with the same name) is planned up to the limit; the rest are sent to staff review with code LARGE_NAME_GROUP.
 */
export function planPatientRows(valid: PatientImportRow[], existing: PatientRecord[], country: string, invalid: ImportRowError[]): PlannedRows {
  const records = valid.map((r) => ({ rowNumber: r.row, record: toPlanRecord(r, country) }));
  const index = buildExistingIndex(existing, BLOCK_KEY);
  const out: ImportPlanRow[] = [];
  for (const group of groupRows(records)) {
    const ordered = group.map((i) => records[i]!).sort((a, b) => a.rowNumber - b.rowNumber);
    const head = ordered.slice(0, PLAN_GROUP_LIMIT);
    out.push(...planImport(head.map((r) => ({ rowNumber: r.rowNumber, record: r.record })), index).rows);
    for (const r of ordered.slice(PLAN_GROUP_LIMIT)) out.push({ rowNumber: r.rowNumber, action: "POSSIBLE_MATCH_REVIEW", idempotencyKey: rowIdempotencyKey(r.record), codes: ["LARGE_NAME_GROUP"] });
  }
  for (const e of invalid) {
    if (!out.some((p) => p.rowNumber === e.row && p.action === "INVALID")) out.push({ rowNumber: e.row, action: "INVALID", idempotencyKey: `invalid:${e.row}`, codes: [e.code] });
  }
  out.sort((a, b) => a.rowNumber - b.rowNumber);
  const summary = { CREATE: 0, SKIP_DUPLICATE_IN_FILE: 0, SKIP_ALREADY_EXISTS: 0, POSSIBLE_MATCH_REVIEW: 0, CONFLICT: 0, INVALID: 0 };
  // INVALID rows are counted once per row, not once per error
  const invalidRows = new Set<number>();
  for (const r of out) { if (r.action === "INVALID") { if (invalidRows.has(r.rowNumber)) continue; invalidRows.add(r.rowNumber); } summary[r.action] += 1; }
  return { rows: out, summary };
}

/** Masked, staff-facing view of a stored review row. */
export function reviewFields(r: PatientImportRow) {
  return {
    nameEn: `${r.firstNameEn} ${r.lastNameEn}`.trim() || null,
    nameAr: `${r.firstNameAr ?? ""} ${r.lastNameAr ?? ""}`.trim() || null,
    phoneMasked: maskPhone(r.phone),
    nationalIdMasked: maskNationalId(r.nationalId),
    birthYear: r.dob ? Number(r.dob.slice(0, 4)) : null,
  };
}
