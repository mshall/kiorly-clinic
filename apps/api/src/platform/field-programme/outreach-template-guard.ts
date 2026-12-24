/**
 * Outreach template guard (G01 field-programme lane): interview guides and decision templates are PREPARED, never sent. A template is a draft document with
 * no recipient, no channel, no send time and no customer or tenant reference. `scanFieldProgrammeSource` additionally keeps this folder free of any
 * outbound capability (messaging, mail, HTTP, process spawn, database), so preparing a template cannot contact anyone. Real outreach needs a separate authorization.
 */
export type OutreachTemplate = Record<string, unknown>;

const FORBIDDEN_KEYS = /^(recipients?|to|cc|bcc|email|emails|phone|phones|msisdn|whatsapp|sms|channel|channels|sendAt|sentAt|scheduledAt|sendTo|customerId|customers|tenantId|clinicId|patientId|contactList|webhook|webhookUrl)$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE = /(?:\+|00)\d[\d\s().-]{7,}\d/;
const URL = /https?:\/\/(?!example\.(com|org)\b)\S+/i;

export function validateOutreachTemplate(tpl: OutreachTemplate, path = "template"): string[] {
  const out: string[] = [];
  if (path === "template") {
    if (tpl.status !== "DRAFT_NOT_SENT") out.push(`${path}.status must be DRAFT_NOT_SENT`);
    if (tpl.contactsCustomers !== false) out.push(`${path}.contactsCustomers must be false`);
    if (!["INTERVIEW_GUIDE", "DECISION_TEMPLATE"].includes(String(tpl.kind))) out.push(`${path}.kind must be INTERVIEW_GUIDE or DECISION_TEMPLATE`);
  }
  for (const [k, v] of Object.entries(tpl)) {
    const here = `${path}.${k}`;
    if (FORBIDDEN_KEYS.test(k)) out.push(`${here}: field names a recipient, channel, send time or customer`);
    if (typeof v === "string") {
      if (EMAIL.test(v)) out.push(`${here}: contains an email address`);
      if (PHONE.test(v)) out.push(`${here}: contains a phone number`);
      if (URL.test(v)) out.push(`${here}: contains a link`);
    } else if (Array.isArray(v)) v.forEach((x, i) => { if (x && typeof x === "object") out.push(...validateOutreachTemplate(x as OutreachTemplate, `${here}[${i}]`)); else if (typeof x === "string" && (EMAIL.test(x) || PHONE.test(x) || URL.test(x))) out.push(`${here}[${i}]: contains a contact detail or link`); });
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
