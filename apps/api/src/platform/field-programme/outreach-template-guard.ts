/**
 * Outreach template guard (G01 field-programme lane): interview guides and decision templates are PREPARED, never sent. A template is a draft document with
 * no recipient, no channel, no send time and no customer or tenant reference. `scanFieldProgrammeSource` additionally keeps this folder free of any
 * outbound capability (messaging, mail, HTTP, process spawn, database), so preparing a template cannot contact anyone. Real outreach needs a separate authorization.
 */
export type OutreachTemplate = Record<string, unknown>;

/** Field names that name a recipient, channel, send time, contact detail or customer reference. Matched on the normalised name (lower case, letters and digits only)
 *  by containment, so emailAddress, phone_number, send_time and customerRef are all caught; a false positive only forces a rename, a false negative would let a template contact someone. */
const FORBIDDEN_KEY_PARTS = ["recipient", "email", "phone", "mobile", "msisdn", "whatsapp", "sms", "channel", "sendat", "sentat", "sendtime", "senttime", "scheduledat", "scheduletime", "sendto", "contactlist", "webhook", "customer", "tenant", "clinicid", "patientid"];
const FORBIDDEN_KEY_EXACT = new Set(["to", "cc", "bcc"]);
const isForbiddenKey = (k: string, top: boolean): boolean => { if (top && k === "contactsCustomers") return false; const n = k.toLowerCase().replace(/[^a-z0-9]/g, ""); return FORBIDDEN_KEY_EXACT.has(n) || FORBIDDEN_KEY_PARTS.some((p) => n.includes(p)); };
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE = /(?:\+|00)\d[\d\s().-]{7,}\d/;
/** Any link: a scheme (http, https, ftp, ws, ...) other than the exact reserved documentation hosts, a www. host, or a bare domain with a path or a known-TLD-shaped host.
 *  Ordinary prose such as "i.e.", "e.g." or "2.5 hours" is not a domain (the last label must be letters and the first label letters or digits with a letter). */
const SCHEME_URL = /\b[a-z][a-z0-9+.-]*:\/\/([^\s/?#]*)/gi;
const WWW = /\bwww\.[a-z0-9-]+\./i;
const BARE_DOMAIN = /\b(?:[a-z0-9-]*[a-z][a-z0-9-]*\.)+(?:com|net|org|io|co|me|ly|app|dev|ai|eg|info|biz|link|site|online|xyz|gle|gl|to)\b(?:\/\S*)?/gi;
const DOC_HOST = /^(?:www\.)?example\.(?:com|org)$/i;
export function hasLink(text: string): boolean {
  for (const m of text.matchAll(SCHEME_URL)) { const host = m[1] ?? ""; if (host.includes("@") || !DOC_HOST.test(host)) return true; }
  if (WWW.test(text)) return true;
  for (const m of text.matchAll(BARE_DOMAIN)) if (!DOC_HOST.test(m[0].replace(/\/.*$/, ""))) return true;
  return false;
}

export function validateOutreachTemplate(tpl: OutreachTemplate, path = "template"): string[] {
  const out: string[] = [];
  if (path === "template") {
    if (tpl.status !== "DRAFT_NOT_SENT") out.push(`${path}.status must be DRAFT_NOT_SENT`);
    if (tpl.contactsCustomers !== false) out.push(`${path}.contactsCustomers must be false`);
    if (!["INTERVIEW_GUIDE", "DECISION_TEMPLATE"].includes(String(tpl.kind))) out.push(`${path}.kind must be INTERVIEW_GUIDE or DECISION_TEMPLATE`);
  }
  for (const [k, v] of Object.entries(tpl)) {
    const here = `${path}.${k}`;
    if (isForbiddenKey(k, path === "template")) out.push(`${here}: field names a recipient, channel, send time or customer`);
    if (typeof v === "string") {
      if (EMAIL.test(v)) out.push(`${here}: contains an email address`);
      if (PHONE.test(v)) out.push(`${here}: contains a phone number`);
      if (hasLink(v)) out.push(`${here}: contains a link`);
    } else if (Array.isArray(v)) v.forEach((x, i) => { if (x && typeof x === "object") out.push(...validateOutreachTemplate(x as OutreachTemplate, `${here}[${i}]`)); else if (typeof x === "string" && (EMAIL.test(x) || PHONE.test(x) || hasLink(x))) out.push(`${here}[${i}]: contains a contact detail or link`); });
    else if (v && typeof v === "object") out.push(...validateOutreachTemplate(v as OutreachTemplate, here));
  }
  return out;
}

/** Imports or calls that give code a way to contact someone or touch customer data. None may appear in the field-programme folder. */
const OUTBOUND_MODULE = "(?:messaging|comms|comms-hub|mail|nodemailer|twilio|sendgrid|whatsapp|sms|push|axios|node-fetch|undici|got|prisma|client|https?|net|tls|dgram|child_process)";
const OUTBOUND = new RegExp(`(?:from\\s*|require\\(\\s*|import\\(\\s*)["'][^"']*(?:^|[/@:_.-])${OUTBOUND_MODULE}(?:$|[/@:_.-])[^"']*["']|\\bfetch\\s*\\(|\\bXMLHttpRequest\\b|\\bprocess\\.env\\b`);
export function scanFieldProgrammeSource(file: string, text: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((line, i) => { if (OUTBOUND.test(line)) out.push(`${file}:${i + 1}: outbound or data capability in the field-programme folder`); });
  return out;
}
