/** PASSPORT_SCALE_01 (ps-04): family workspace, Health Vault, portability export, consent center and QR sharing. One launch-locked switch, OFF until the founder gate is recorded. */
export const PASSPORT_CONSENT_FLAG = "clinic.passport_consent_v1";

export const PURPOSES = ["CARE", "ADMINISTRATION", "REMINDERS", "FAMILY_ACCESS", "SHARING", "MARKETING", "OFFERS", "WAITLIST", "MARKETPLACE_PARTICIPATION"] as const;
export type Purpose = (typeof PURPOSES)[number];
/** Optional purposes: declining them never blocks care, they are never preselected and they never reach clinical resources. */
export const OPTIONAL_PURPOSES: readonly Purpose[] = ["MARKETING", "OFFERS", "WAITLIST", "MARKETPLACE_PARTICIPATION"];
/** Purposes for which an ongoing grant may exist at all. */
export const ONGOING_ELIGIBLE: readonly Purpose[] = ["CARE", "FAMILY_ACCESS"];

/** View, download, import and sync are separate actions: a grant for one never implies another. */
export const ACTIONS = ["VIEW", "DOWNLOAD", "IMPORT", "SYNC"] as const;
export type Action = (typeof ACTIONS)[number];

export const DURATIONS = ["ONE_TIME", "VISIT_BOUND", "H1", "H24", "D7", "ONGOING"] as const;
export type Duration = (typeof DURATIONS)[number];

export const CHANNELS = ["API", "IMAGE", "JOB", "EXPORT", "CHALLENGE"] as const;
export type Channel = (typeof CHANNELS)[number];

export const FAMILY_PERMISSIONS = ["BOOK", "PAY", "VIEW", "UPLOAD", "SHARE", "MANAGE"] as const;
export type FamilyPermission = (typeof FAMILY_PERMISSIONS)[number];
export const VIEW_SCOPES = ["DOCUMENTS", "EXPENSES", "PAYMENTS", "FOLLOW_UP", "CONTACTS", "CALENDAR"] as const;
export type ViewScope = (typeof VIEW_SCOPES)[number];

export const CHALLENGE_TTL_MAX_SECONDS = 300;
export const CHALLENGE_TTL_DEFAULT_SECONDS = 120;
export const CHALLENGE_ISSUE_PER_HOUR = 10;
export const CHALLENGE_FAIL_WINDOW_SECONDS = 600;
export const CHALLENGE_FAIL_MAX = 5;

export const VAULT_MAX_BYTES = 5 * 1024 * 1024;
export const EXPORT_DEFAULT_TTL_HOURS = 24;
export const EXPORT_MAX_TTL_HOURS = 168;

/** Written into every receipt and export manifest: what revocation can and cannot undo. */
export const RETAINED_COPY_LIMITS = {
  en: "Revoking stops new access, closes links, cancels queued work and invalidates cached decisions. It cannot recall a file already downloaded, a copy a recipient has already saved in their own records, or information already used in care that was delivered.",
  ar: "يوقف السحب أي وصول جديد ويغلق الروابط ويلغي الأعمال المنتظرة ويبطل القرارات المخزنة مؤقتا، لكنه لا يسترجع ملفا جرى تنزيله، ولا نسخة حفظها المستلم في سجلاته، ولا معلومات استُخدمت بالفعل في رعاية قُدمت.",
} as const;
