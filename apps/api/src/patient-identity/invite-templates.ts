import { MessageChannel } from "@prisma/client";
import { toApiLocale, toLegacyLocale } from "../common/api-locale";

/**
 * Registration invite messages (WhatsApp, SMS, email). The ONLY things a message may carry are the clinic name and the secure link:
 * no medical information, no request for an identity document, no demographics, no appointment details.
 * That is enforced twice: when an organisation saves a template (`validateInviteTemplateBody`) and on every rendered message (`assertInviteMessageSafe`).
 *
 * NEEDS_HUMAN: the wording below is a draft placeholder (clinic owner / counsel to approve, Arabic to be reviewed by a native speaker).
 */
export const INVITE_TEMPLATE_KEYS = {
  invite: "registration_invite",
  reminder: "registration_invite_reminder",
  completed: "registration_invite_completed",
} as const;
export type InviteTemplateKind = keyof typeof INVITE_TEMPLATE_KEYS;
export const INVITE_TEMPLATE_KEY_LIST: string[] = Object.values(INVITE_TEMPLATE_KEYS);
export const INVITE_WORDING_STATUS = "NEEDS_HUMAN" as const;
export const INVITE_CHANNELS = [MessageChannel.WHATSAPP, MessageChannel.SMS, MessageChannel.EMAIL] as const;
export type InviteChannel = (typeof INVITE_CHANNELS)[number];
export type InviteLocale = "ar" | "en";

/** Fallback chain: WhatsApp, then SMS, then email. A channel chosen by staff starts the chain at that channel. */
export const FALLBACK_CHAIN: readonly InviteChannel[] = [MessageChannel.WHATSAPP, MessageChannel.SMS, MessageChannel.EMAIL];
export function chainFrom(start: InviteChannel): InviteChannel[] {
  const i = FALLBACK_CHAIN.indexOf(start);
  return i < 0 ? [...FALLBACK_CHAIN] : FALLBACK_CHAIN.slice(i);
}

export const ALLOWED_PLACEHOLDERS = ["clinic", "link"] as const;

interface Draft { bodyEn: string; bodyAr: string; subjectEn?: string; subjectAr?: string }

/** NEEDS_HUMAN wording. Never mention a reason for the visit, a document, or anything about the person. */
export const DEFAULT_INVITE_TEMPLATES: Record<InviteTemplateKind, Record<InviteChannel, Draft>> = {
  invite: {
    WHATSAPP: { bodyEn: "{{clinic}}: please register with us using this secure link: {{link}}", bodyAr: "{{clinic}}: يرجى التسجيل لدينا عبر هذا الرابط الآمن: {{link}}" },
    SMS: { bodyEn: "{{clinic}}: register securely here: {{link}}", bodyAr: "{{clinic}}: سجّل بأمان من هنا: {{link}}" },
    EMAIL: { subjectEn: "{{clinic}}: registration link", subjectAr: "{{clinic}}: رابط التسجيل", bodyEn: "{{clinic}} has sent you a secure registration link: {{link}}", bodyAr: "أرسلت إليك {{clinic}} رابط تسجيل آمن: {{link}}" },
  },
  reminder: {
    WHATSAPP: { bodyEn: "{{clinic}}: a reminder to finish your registration: {{link}}", bodyAr: "{{clinic}}: تذكير لإكمال التسجيل: {{link}}" },
    SMS: { bodyEn: "{{clinic}}: reminder, finish registering: {{link}}", bodyAr: "{{clinic}}: تذكير، أكمل التسجيل: {{link}}" },
    EMAIL: { subjectEn: "{{clinic}}: reminder", subjectAr: "{{clinic}}: تذكير", bodyEn: "{{clinic}} reminder: your registration link is still open: {{link}}", bodyAr: "تذكير من {{clinic}}: رابط التسجيل ما زال مفتوحاً: {{link}}" },
  },
  completed: {
    WHATSAPP: { bodyEn: "{{clinic}}: thank you, we received your registration.", bodyAr: "{{clinic}}: شكراً لك، استلمنا تسجيلك." },
    SMS: { bodyEn: "{{clinic}}: thank you, we received your registration.", bodyAr: "{{clinic}}: شكراً لك، استلمنا تسجيلك." },
    EMAIL: { subjectEn: "{{clinic}}: registration received", subjectAr: "{{clinic}}: تم استلام التسجيل", bodyEn: "{{clinic}}: thank you, we received your registration.", bodyAr: "{{clinic}}: شكراً لك، استلمنا تسجيلك." },
  },
};

/** Words that may never appear in an invite template (medical, document or demographic requests). Lower case, matched as substrings. */
const FORBIDDEN_TERMS = [
  "national id", "id card", "identity card", "passport", "id number", "date of birth", "birthday", "diagnos", "medication", "prescription", "lab result", "test result", "symptom", "treatment", "your appointment", "insurance",
  "الرقم القومي", "بطاقة", "جواز", "تاريخ الميلاد", "تشخيص", "دواء", "روشتة", "نتيجة", "تحليل", "أعراض", "علاج", "موعدك", "تأمين",
];

export type TemplateProblem = "MISSING_LINK" | "UNKNOWN_PLACEHOLDER" | "FORBIDDEN_CONTENT" | "TOO_LONG" | "EMPTY";

/** Checks an editable template body. Returns the problems found (empty array = fine). */
export function validateInviteTemplateBody(body: string, opts: { requireLink?: boolean } = {}): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  const text = String(body ?? "");
  if (!text.trim()) return ["EMPTY"];
  if (text.length > 400) problems.push("TOO_LONG");
  const placeholders = [...text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]!);
  if (placeholders.some((p) => !(ALLOWED_PLACEHOLDERS as readonly string[]).includes(p))) problems.push("UNKNOWN_PLACEHOLDER");
  if (opts.requireLink !== false && !placeholders.includes("link")) problems.push("MISSING_LINK");
  const lower = text.toLowerCase();
  if (FORBIDDEN_TERMS.some((t) => lower.includes(t))) problems.push("FORBIDDEN_CONTENT");
  return problems;
}

/** Fills {{clinic}} and {{link}}; any other placeholder is left out. */
export function renderInviteText(template: string, vars: { clinic: string; link?: string }): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => (key === "clinic" ? vars.clinic : key === "link" ? vars.link ?? "" : ""));
}

/**
 * Last line of defence on a RENDERED message: strip the clinic name and the link and check what is left. Throws a stable code, never a value.
 * Catches digit runs (phone or id shapes), email addresses and forbidden terms that a template edit or a hostile clinic name could smuggle in.
 */
export function assertInviteMessageSafe(message: string, parts: { clinic: string; link?: string }): void {
  let rest = message;
  if (parts.link) rest = rest.split(parts.link).join(" ");
  if (parts.clinic) rest = rest.split(parts.clinic).join(" ");
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(rest)) throw new Error("INVITE_MESSAGE_UNSAFE");
  if (/[0-9٠-٩۰-۹]{5,}/.test(rest.replace(/[\s-]/g, ""))) throw new Error("INVITE_MESSAGE_UNSAFE");
  const lower = rest.toLowerCase();
  if (FORBIDDEN_TERMS.some((t) => lower.includes(t))) throw new Error("INVITE_MESSAGE_UNSAFE");
}

export function pickLocale(raw: string | undefined | null): InviteLocale {
  // W2-CL-API: a French or Spanish recipient is stored as such, but invite wording exists in ar and en only (outbound messaging is T2/T3 and
  // not translated yet): fr and es get the approved English source, never Arabic by accident.
  if (!raw) return "ar";
  const id = toApiLocale(raw);
  return id ? toLegacyLocale(id) : raw.toLowerCase().startsWith("en") ? "en" : "ar";
}
