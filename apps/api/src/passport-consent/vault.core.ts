/** P19-R001/R002: Health Vault rules that need no database. Heuristic upload screening only: a production antivirus engine is NOT part of this slice. */
import { createHash } from "node:crypto";
import { VAULT_MAX_BYTES } from "./passport-consent.constants";

export const VAULT_CATEGORIES = ["PROFILE", "INSURANCE", "ALLERGY", "MEDICATION", "INVESTIGATION", "PRESCRIPTION", "DENTAL_HISTORY", "VACCINE", "SURGERY", "DISCHARGE", "UPLOAD", "EMERGENCY_CONTACT", "EMERGENCY_CARD"] as const;
export type VaultCategory = (typeof VAULT_CATEGORIES)[number];
export const VAULT_ORIGINS = ["PATIENT_UPLOAD", "PROVIDER_ISSUED", "IMPORTED"] as const;
export type VaultOrigin = (typeof VAULT_ORIGINS)[number];
export type VaultStatus = "ACTIVE" | "QUARANTINED" | "REJECTED" | "SUPERSEDED" | "WITHDRAWN";

/** Provider-issued evidence and a patient's own upload are never presented as the same thing. */
export const evidenceGrade = (origin: VaultOrigin): "ISSUED_EVIDENCE" | "PATIENT_PROVIDED" | "IMPORTED_UNVERIFIED" => (origin === "PROVIDER_ISSUED" ? "ISSUED_EVIDENCE" : origin === "PATIENT_UPLOAD" ? "PATIENT_PROVIDED" : "IMPORTED_UNVERIFIED");

const ALLOWED: Record<string, { magic: (b: Buffer) => boolean; ext: string }> = {
  "application/pdf": { magic: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-", ext: "pdf" },
  "image/png": { magic: (b) => b.length > 8 && b[0] === 0x89 && b.subarray(1, 4).toString("latin1") === "PNG", ext: "png" },
  "image/jpeg": { magic: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, ext: "jpg" },
  "text/plain": { magic: (b) => !b.subarray(0, 4096).includes(0), ext: "txt" },
};
export const ALLOWED_MIME = Object.keys(ALLOWED);
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
const isExecutable = (b: Buffer): boolean => (b[0] === 0x4d && b[1] === 0x5a) || (b[0] === 0x7f && b.subarray(1, 4).toString("latin1") === "ELF") || (b[0] === 0x23 && b[1] === 0x21) || (b[0] === 0xca && b[1] === 0xfe && b[2] === 0xba && b[3] === 0xbe);

export type ScreenResult = { verdict: "ACCEPT" | "QUARANTINE" | "REJECT"; reasons: string[]; sha256: string; sizeBytes: number };
export function screenUpload(bytes: Buffer, declaredMime: string, claimedSha256?: string): ScreenResult {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const out = (verdict: ScreenResult["verdict"], reasons: string[]): ScreenResult => ({ verdict, reasons, sha256, sizeBytes: bytes.length });
  if (bytes.length === 0) return out("REJECT", ["EMPTY"]);
  if (bytes.length > VAULT_MAX_BYTES) return out("REJECT", ["TOO_LARGE"]);
  if (isExecutable(bytes)) return out("REJECT", ["EXECUTABLE_CONTENT"]);
  const type = ALLOWED[declaredMime];
  if (!type) return out("REJECT", ["TYPE_NOT_ALLOWED"]);
  if (claimedSha256 && claimedSha256.toLowerCase() !== sha256) return out("REJECT", ["INTEGRITY_MISMATCH"]);
  const reasons: string[] = [];
  if (!type.magic(bytes)) reasons.push("TYPE_CONTENT_MISMATCH");
  const text = bytes.toString("latin1");
  if (text.includes(EICAR)) reasons.push("AV_TEST_SIGNATURE");
  if (declaredMime === "application/pdf" && /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction)\b/.test(text)) reasons.push("ACTIVE_CONTENT_IN_PDF");
  if (/<script[\s>]/i.test(text) && declaredMime !== "application/pdf") reasons.push("SCRIPT_MARKUP");
  return reasons.length ? out("QUARANTINE", reasons) : out("ACCEPT", []);
}

/** Headers for a protected preview: never cacheable, never sniffed, sandboxed. Quarantined or rejected items have no preview at all. */
export function previewHeaders(status: VaultStatus, mime: string): Record<string, string> | null {
  if (status !== "ACTIVE" && status !== "SUPERSEDED") return null;
  return { "Content-Type": mime, "Content-Disposition": "inline; filename=\"preview\"", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store, private, max-age=0", Pragma: "no-cache", "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'", "Cross-Origin-Resource-Policy": "same-origin" };
}

/** Emergency card: optional, minimal, and never shown until a qualified reviewer has approved it. */
export const EMERGENCY_CARD_FIELDS = ["bloodGroup", "allergies", "emergencyContactName", "emergencyContactPhone", "criticalCondition"] as const;
export function minimizeEmergencyCard(input: Record<string, unknown>): { card: Record<string, string | string[]>; dropped: string[]; reviewStatus: "PENDING_QUALIFIED_REVIEW"; displayable: false } {
  const card: Record<string, string | string[]> = {};
  const dropped: string[] = [];
  for (const [k, v] of Object.entries(input)) {
    if (!(EMERGENCY_CARD_FIELDS as readonly string[]).includes(k)) { dropped.push(k); continue; }
    if (Array.isArray(v)) card[k] = v.map((x) => String(x).slice(0, 80)).slice(0, 10);
    else if (typeof v === "string" && v.trim()) card[k] = v.trim().slice(0, 120);
  }
  return { card, dropped, reviewStatus: "PENDING_QUALIFIED_REVIEW", displayable: false };
}
