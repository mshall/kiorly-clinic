/**
 * P19-R003/R004/R005: portability export. The manifest says exactly what is in the bundle, what was left out and why, and which formats exist.
 * Nothing is claimed portable that is not: FHIR and DICOM are NOT supported in this slice and are reported as such. The bundle is AES-256-GCM
 * encrypted under a key derived (scrypt) from a one-time passcode that is shown once and never stored.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { RETAINED_COPY_LIMITS } from "./passport-consent.constants";

export const EXPORT_FORMATS = {
  ORIGINAL_FILES: { supported: true, note: "Files exactly as stored, with SHA-256 per file." },
  STRUCTURED_JSON: { supported: true, note: "Kiorly structured export (kiorly.vault-export/1). Not an interoperability standard." },
  PDF_SUMMARY: { supported: false, note: "Not built in this slice: no PDF renderer is wired to the Vault. Original PDF files are exported unchanged under ORIGINAL_FILES." },
  FHIR_R4: { supported: false, note: "Not supported: no validated FHIR mapping exists for Vault categories (allergy, medication, vaccine and others). The existing clinic FHIR export covers clinic records only and is not connected to the Vault." },
  DICOM: { supported: false, note: "Not supported: the Vault stores no DICOM objects. Imaging studies stay with the radiology provider." },
} as const;
export type ExportFormat = keyof typeof EXPORT_FORMATS;
export const isSupportedFormat = (f: string): boolean => f in EXPORT_FORMATS && EXPORT_FORMATS[f as ExportFormat].supported;

export interface ExportItem { id: string; category: string; title: string; origin: string; issuerName: string | null; documentDate: string | null; version: number; status: string; mimeType: string; sizeBytes: number; sha256: string; hasContent: boolean }
export interface ManifestInput { jobId: string; subjectPatientId: string; generatedAt: Date; expiresAt: Date; formats: ExportFormat[]; selection: { itemIds?: string[]; from?: string; to?: string; issuer?: string }; candidates: ExportItem[]; locale: "en" | "ar" }
export interface Manifest {
  schema: "kiorly.vault-export/1"; jobId: string; subjectRef: string; generatedAt: string; expiresAt: string; formats: ExportFormat[]; selection: ManifestInput["selection"];
  included: { id: string; category: string; title: string; origin: string; issuer: string | null; date: string | null; version: number; mimeType: string; sizeBytes: number; sha256: string }[];
  excluded: { id: string; reason: "QUARANTINED" | "REJECTED" | "SUPERSEDED_VERSION" | "WITHDRAWN" | "NO_CONTENT_STORED" | "NOT_IN_SELECTION" }[];
  gaps: { format: string; reason: string }[];
  limits: string;
}
/** Eligible = ACTIVE with content. Anything else is listed under `excluded` with a reason; unsupported formats are listed under `gaps`. */
export function buildManifest(i: ManifestInput): Manifest {
  const sel = i.selection;
  const included: Manifest["included"] = [];
  const excluded: Manifest["excluded"] = [];
  for (const c of i.candidates) {
    const inSel = (!sel.itemIds?.length || sel.itemIds.includes(c.id)) && (!sel.issuer || c.issuerName === sel.issuer) && (!sel.from || (c.documentDate ?? "") >= sel.from) && (!sel.to || (c.documentDate ?? "") <= sel.to);
    if (!inSel) { if (sel.itemIds?.includes(c.id)) excluded.push({ id: c.id, reason: "NOT_IN_SELECTION" }); continue; }
    if (c.status === "QUARANTINED" || c.status === "REJECTED" || c.status === "WITHDRAWN") { excluded.push({ id: c.id, reason: c.status }); continue; }
    if (c.status === "SUPERSEDED") { excluded.push({ id: c.id, reason: "SUPERSEDED_VERSION" }); continue; }
    if (!c.hasContent) { excluded.push({ id: c.id, reason: "NO_CONTENT_STORED" }); continue; }
    included.push({ id: c.id, category: c.category, title: c.title, origin: c.origin, issuer: c.issuerName, date: c.documentDate, version: c.version, mimeType: c.mimeType, sizeBytes: c.sizeBytes, sha256: c.sha256 });
  }
  const gaps = (Object.keys(EXPORT_FORMATS) as ExportFormat[]).filter((f) => !EXPORT_FORMATS[f].supported).map((f) => ({ format: f, reason: EXPORT_FORMATS[f].note }));
  return { schema: "kiorly.vault-export/1", jobId: i.jobId, subjectRef: createHash("sha256").update(`subject|${i.subjectPatientId}`).digest("hex").slice(0, 16), generatedAt: i.generatedAt.toISOString(), expiresAt: i.expiresAt.toISOString(), formats: i.formats, selection: sel, included, excluded, gaps, limits: RETAINED_COPY_LIMITS[i.locale] };
}

export const newPasscode = (): string => randomBytes(9).toString("base64url");
const MAGIC = Buffer.from("KVX1");
/** Layout: magic(4) | salt(16) | iv(12) | tag(16) | ciphertext. Wrong passcode or any tampering fails authentication. */
export function encryptBundle(plain: Buffer, passcode: string): Buffer {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = scryptSync(passcode, salt, 32);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), ct]);
}
export function decryptBundle(blob: Buffer, passcode: string): Buffer {
  if (blob.length < 48 || !blob.subarray(0, 4).equals(MAGIC)) throw new Error("BAD_BUNDLE");
  const salt = blob.subarray(4, 20), iv = blob.subarray(20, 32), tag = blob.subarray(32, 48), ct = blob.subarray(48);
  const d = createDecipheriv("aes-256-gcm", scryptSync(passcode, salt, 32), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
}
