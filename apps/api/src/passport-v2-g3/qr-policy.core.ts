/**
 * P08 QR policy registry. One declarative table, one pure decision function. A QR carries an opaque reference and nothing else.
 * Public codes identify public context only. Private codes are challenges: unpredictable, recipient bound, short lived, redeemed by an explicit action.
 * CHECK_IN and PATIENT_SHARING already have handlers (ps-03 personal code, ps-04 share challenge); the registry points at them instead of forking a second one.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const QR_TYPES = ["PATIENT_SHARING", "PROVIDER", "BRANCH", "DOCTOR", "CHECK_IN", "INVOICE", "PAYMENT", "REPORT", "PRESCRIPTION", "REFERRAL", "QUEUE", "FEEDBACK", "REGISTRATION", "DOCUMENT_UPLOAD"] as const;
export type QrType = (typeof QR_TYPES)[number];
export type QrAudience = "PUBLIC" | "PATIENT" | "RECIPIENT" | "STAFF";
export type QrVerification = "NONE" | "ACCOUNT_SESSION" | "RECIPIENT_BINDING" | "RECIPIENT_BINDING_AND_STEP_UP";
export type QrReuse = "MULTI" | "SINGLE" | "LIMITED";
export type QrPolicy = {
  type: QrType;
  audience: QrAudience;
  purpose: string;
  ttlSeconds: number | null; // null: no expiry (public context only)
  verification: QrVerification;
  scope: "PUBLIC_CONTEXT" | "SINGLE_RESOURCE" | "SINGLE_APPOINTMENT" | "SUBJECT_GRANT";
  reuse: QrReuse;
  maxUses: number | null;
  /** Keys into REDIRECT_ALLOWLIST. The QR never carries a URL. */
  redirects: readonly string[];
  cancelBy: readonly string[];
  /** Where an existing handler owns this type. Issuing through the generic path is refused. */
  existingHandler?: "passport-portal.checkin-code" | "passport-consent.share-challenge";
  /** Redemption changes state (consumes, uploads, pays): needs an explicit authorized POST, never a GET. */
  stateChanging: boolean;
  audit: true;
};
const DAY = 86_400;
const P = (p: Omit<QrPolicy, "audit">): QrPolicy => ({ ...p, audit: true });
export const QR_REGISTRY: Record<QrType, QrPolicy> = {
  PATIENT_SHARING: P({ type: "PATIENT_SHARING", audience: "RECIPIENT", purpose: "Patient shares chosen items with one clinician", ttlSeconds: 600, verification: "RECIPIENT_BINDING_AND_STEP_UP", scope: "SUBJECT_GRANT", reuse: "SINGLE", maxUses: 1, redirects: [], cancelBy: ["PATIENT"], existingHandler: "passport-consent.share-challenge", stateChanging: true }),
  PROVIDER: P({ type: "PROVIDER", audience: "PUBLIC", purpose: "Open the public provider page", ttlSeconds: null, verification: "NONE", scope: "PUBLIC_CONTEXT", reuse: "MULTI", maxUses: null, redirects: ["PROVIDER_PAGE"], cancelBy: ["CLINIC_ADMIN"], stateChanging: false }),
  BRANCH: P({ type: "BRANCH", audience: "PUBLIC", purpose: "Open the public branch page", ttlSeconds: null, verification: "NONE", scope: "PUBLIC_CONTEXT", reuse: "MULTI", maxUses: null, redirects: ["BRANCH_PAGE"], cancelBy: ["CLINIC_ADMIN", "BRANCH_MANAGER"], stateChanging: false }),
  DOCTOR: P({ type: "DOCTOR", audience: "PUBLIC", purpose: "Open a published doctor profile", ttlSeconds: null, verification: "NONE", scope: "PUBLIC_CONTEXT", reuse: "MULTI", maxUses: null, redirects: ["DOCTOR_PAGE"], cancelBy: ["CLINIC_ADMIN"], stateChanging: false }),
  CHECK_IN: P({ type: "CHECK_IN", audience: "PATIENT", purpose: "Arrive for one appointment", ttlSeconds: 600, verification: "ACCOUNT_SESSION", scope: "SINGLE_APPOINTMENT", reuse: "SINGLE", maxUses: 1, redirects: ["CHECKIN_PAGE"], cancelBy: ["RECEPTIONIST", "CLINIC_ADMIN"], existingHandler: "passport-portal.checkin-code", stateChanging: true }),
  INVOICE: P({ type: "INVOICE", audience: "PATIENT", purpose: "Claim a receipt or invoice into the patient's own Passport (financial reference only)", ttlSeconds: 90 * DAY, verification: "ACCOUNT_SESSION", scope: "SINGLE_RESOURCE", reuse: "SINGLE", maxUses: 1, redirects: ["RECEIPT_CLAIM_PAGE"], cancelBy: ["CLINIC_ADMIN", "BRANCH_MANAGER"], stateChanging: true }),
  PAYMENT: P({ type: "PAYMENT", audience: "RECIPIENT", purpose: "Pay one request; payment starts only after an explicit confirm", ttlSeconds: 7 * DAY, verification: "RECIPIENT_BINDING", scope: "SINGLE_RESOURCE", reuse: "LIMITED", maxUses: 3, redirects: ["PAYMENT_PAGE"], cancelBy: ["CLINIC_ADMIN", "BRANCH_MANAGER", "RECEPTIONIST"], stateChanging: true }),
  REPORT: P({ type: "REPORT", audience: "RECIPIENT", purpose: "Open one released report", ttlSeconds: 15 * 60, verification: "RECIPIENT_BINDING_AND_STEP_UP", scope: "SINGLE_RESOURCE", reuse: "SINGLE", maxUses: 1, redirects: ["REPORT_VIEW"], cancelBy: ["CLINIC_ADMIN", "PATIENT"], stateChanging: true }),
  PRESCRIPTION: P({ type: "PRESCRIPTION", audience: "RECIPIENT", purpose: "Hand one prescription to a chosen pharmacy", ttlSeconds: 30 * 60, verification: "RECIPIENT_BINDING_AND_STEP_UP", scope: "SINGLE_RESOURCE", reuse: "SINGLE", maxUses: 1, redirects: ["PRESCRIPTION_VIEW"], cancelBy: ["PATIENT", "PRESCRIBER"], stateChanging: true }),
  REFERRAL: P({ type: "REFERRAL", audience: "RECIPIENT", purpose: "Accept one referral", ttlSeconds: 14 * DAY, verification: "RECIPIENT_BINDING", scope: "SINGLE_RESOURCE", reuse: "SINGLE", maxUses: 1, redirects: ["REFERRAL_VIEW"], cancelBy: ["REFERRER", "PATIENT"], stateChanging: true }),
  QUEUE: P({ type: "QUEUE", audience: "PUBLIC", purpose: "Show the public queue display for a branch (no names)", ttlSeconds: null, verification: "NONE", scope: "PUBLIC_CONTEXT", reuse: "MULTI", maxUses: null, redirects: ["QUEUE_DISPLAY"], cancelBy: ["CLINIC_ADMIN", "BRANCH_MANAGER"], stateChanging: false }),
  FEEDBACK: P({ type: "FEEDBACK", audience: "PATIENT", purpose: "Leave private feedback for one visit", ttlSeconds: 14 * DAY, verification: "RECIPIENT_BINDING", scope: "SINGLE_RESOURCE", reuse: "SINGLE", maxUses: 1, redirects: ["FEEDBACK_FORM"], cancelBy: ["CLINIC_ADMIN"], stateChanging: true }),
  REGISTRATION: P({ type: "REGISTRATION", audience: "PUBLIC", purpose: "Start self registration at a branch (submission is reviewed by staff)", ttlSeconds: null, verification: "NONE", scope: "PUBLIC_CONTEXT", reuse: "MULTI", maxUses: null, redirects: ["REGISTRATION_FORM"], cancelBy: ["CLINIC_ADMIN", "BRANCH_MANAGER"], stateChanging: false }),
  DOCUMENT_UPLOAD: P({ type: "DOCUMENT_UPLOAD", audience: "RECIPIENT", purpose: "Upload one document into one request", ttlSeconds: 24 * 3600, verification: "RECIPIENT_BINDING", scope: "SINGLE_RESOURCE", reuse: "LIMITED", maxUses: 5, redirects: ["UPLOAD_PAGE"], cancelBy: ["CLINIC_ADMIN", "PATIENT"], stateChanging: true }),
};
export const policyFor = (t: string): QrPolicy | null => ((QR_TYPES as readonly string[]).includes(t) ? QR_REGISTRY[t as QrType] : null);

/** Route keys to relative paths. Hosts are never taken from data. A redirect is `path` + a single opaque `ref` query parameter, and only for a key listed in the type's policy. */
export const REDIRECT_ALLOWLIST: Record<string, string> = {
  PROVIDER_PAGE: "/p", BRANCH_PAGE: "/p", DOCTOR_PAGE: "/p", CHECKIN_PAGE: "/checkin", RECEIPT_CLAIM_PAGE: "/r/claim", PAYMENT_PAGE: "/pay", REPORT_VIEW: "/reports/open", PRESCRIPTION_VIEW: "/rx/open", REFERRAL_VIEW: "/referrals/open", QUEUE_DISPLAY: "/queue", FEEDBACK_FORM: "/feedback", REGISTRATION_FORM: "/register", UPLOAD_PAGE: "/upload",
};
export function resolveRedirect(policy: QrPolicy, key: string, ref: string): string | null {
  if (!policy.redirects.includes(key)) return null;
  const path = REDIRECT_ALLOWLIST[key];
  if (!path || !/^[A-Za-z0-9_-]{8,64}$/.test(ref)) return null;
  return `${path}?ref=${encodeURIComponent(ref)}`;
}
/** A caller supplied target may only ever be accepted if it is exactly one of the allow listed relative paths. Absolute, protocol relative, backslash and encoded forms are all refused. */
export function isAllowedRedirectTarget(target: string): boolean {
  if (typeof target !== "string" || target.length > 200) return false;
  let t = target;
  try { t = decodeURIComponent(target); } catch { return false; }
  if (!t.startsWith("/") || t.startsWith("//") || t.includes("\\") || /[\u0000-\u001f]/.test(t) || t.includes("://")) return false;
  const path = t.split("?")[0]!;
  return Object.values(REDIRECT_ALLOWLIST).includes(path);
}

export const QR_PREFIX = "kq2_";
export const newQrSecret = (): string => `${QR_PREFIX}${randomBytes(32).toString("base64url")}`;
export const looksLikeQr2 = (s: unknown): s is string => typeof s === "string" && /^kq2_[A-Za-z0-9_-]{43}$/.test(s);
export const hashQr = (secret: string, pepper: string): string => createHmac("sha256", pepper).update(`qr2|${secret}`).digest("hex");
export const bindRecipient = (value: string, pepper: string): string => createHmac("sha256", pepper).update(`qr2bind|${value.trim().toLowerCase()}`).digest("hex").slice(0, 32);
export const safeEq = (a: string, b: string): boolean => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export const scrubQr = (s: string): string => s.replace(/kq2_[A-Za-z0-9_-]{20,}/g, "kq2_[redacted]").replace(/kqc_[A-Za-z0-9_-]{20,}/g, "kqc_[redacted]");
/** Short digest for logs and analytics. Never the secret, never reversible. */
export const logHandle = (secret: string, pepper: string): string => `qrh_${hashQr(secret, pepper).slice(0, 8)}`;

const CRAWLERS = /(bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|googleimageproxy|embedly|quora link preview|pinterest|vkshare|headlesschrome|curl\/|wget\/|python-requests|go-http-client|okhttp|java\/|apache-httpclient|node-fetch|axios)/i;
export const isLinkPreviewAgent = (ua: string | undefined | null, purposeHeader?: string | null): boolean => !ua || CRAWLERS.test(ua) || /prefetch|preview/i.test(purposeHeader ?? "");

export type QrRow = { type: QrType; status: "ACTIVE" | "REDEEMED" | "REVOKED"; expiresAt: Date | null; uses: number; maxUses: number | null; tenantId: string; recipientDigest: string | null; clinicId: string | null };
export type QrFail = "NOT_ACTIVE" | "EXPIRED" | "WRONG_TYPE" | "WRONG_TENANT" | "WRONG_RECIPIENT" | "WRONG_BRANCH" | "EXHAUSTED" | "NEEDS_ACCOUNT" | "NEEDS_STEP_UP";
export type QrCheck = { ok: true } | { ok: false; reason: QrFail };
/** The reason is for the audit trail only. Every caller sees the same neutral answer for every failure. */
export function checkQr(row: QrRow, ctx: { now: Date; expectedType: QrType; tenantId: string; recipientDigest?: string | null; accountRef?: string | null; stepUp?: boolean; clinicId?: string | null }): QrCheck {
  const p = QR_REGISTRY[row.type];
  if (row.type !== ctx.expectedType) return { ok: false, reason: "WRONG_TYPE" };
  if (row.tenantId !== ctx.tenantId) return { ok: false, reason: "WRONG_TENANT" };
  if (row.status !== "ACTIVE") return { ok: false, reason: "NOT_ACTIVE" };
  if (row.expiresAt && row.expiresAt.getTime() <= ctx.now.getTime()) return { ok: false, reason: "EXPIRED" };
  if (row.maxUses !== null && row.uses >= row.maxUses) return { ok: false, reason: "EXHAUSTED" };
  if (row.clinicId && ctx.clinicId && row.clinicId !== ctx.clinicId) return { ok: false, reason: "WRONG_BRANCH" };
  if (p.verification !== "NONE" && !ctx.accountRef && !ctx.recipientDigest) return { ok: false, reason: "NEEDS_ACCOUNT" };
  if ((p.verification === "RECIPIENT_BINDING" || p.verification === "RECIPIENT_BINDING_AND_STEP_UP") && row.recipientDigest && !(ctx.recipientDigest && safeEq(row.recipientDigest, ctx.recipientDigest))) return { ok: false, reason: "WRONG_RECIPIENT" };
  if (p.verification === "RECIPIENT_BINDING_AND_STEP_UP" && !ctx.stepUp) return { ok: false, reason: "NEEDS_STEP_UP" };
  return { ok: true };
}
/** Fields a QR payload, an analytics event or an access log line may carry. Anything else is dropped. */
export const ANALYTICS_ALLOWED = ["type", "outcome", "tenantId", "clinicId", "at", "handle"] as const;
export function sanitiseAnalytics(e: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of ANALYTICS_ALLOWED) if (e[k] !== undefined) out[k] = typeof e[k] === "string" ? scrubQr(String(e[k])) : e[k];
  return out;
}
