import { receptionist as rc } from "@kiorex/engines";

/**
 * V5.1 receptionist at the kiosk (Parts 7, 32-39). The decision core is the shared engine (@kiorex/engines 0.24.0 receptionist); this file only binds it to the branch's own data.
 * What it does: answers opening hours and the branch address from the branch's own records, and sends everything else to reception. What it never does: answer a medical question,
 * touch a booking, read or reveal anything about a person (a kiosk visitor is never a verified identity here, so personal intents are refused), or call a model.
 * Switched OFF unless RECEPTIONIST_ASSIST_ENABLED=true (deployment setting, default off) on top of the kiosk flag.
 */
export interface HoursRow { weekday: number; opensAt: string; closesAt: string; closed: boolean }
export interface BranchFacts { nameEn: string; nameAr: string; addressEn: string; addressAr: string; locationUrl: string; hours: HoursRow[] }
export type AssistDisposition = "ANSWER" | "HANDOVER" | "EMERGENCY" | "REFUSE_MEDICAL" | "SEE_RECEPTION" | "CLARIFY";
export interface AssistReply { disposition: AssistDisposition; intent: string; lang: string; reply: string; urgent: boolean; handover?: { team: string; priority: "NORMAL" | "URGENT"; summary: string } }

export const assistEnabled = (env: Record<string, string | undefined> = process.env): boolean => env.RECEPTIONIST_ASSIST_ENABLED === "true";
const DAY_EN = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_AR = ["", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"];
const isAr = (l: string) => l.startsWith("ar");

export function hoursText(rows: HoursRow[], lang: string): string | null {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort((a, b) => a.weekday - b.weekday);
  return sorted.map((r) => `${(isAr(lang) ? DAY_AR : DAY_EN)[r.weekday] ?? r.weekday}: ${r.closed ? (isAr(lang) ? "مغلق" : "closed") : `${r.opensAt} - ${r.closesAt}`}`).join(isAr(lang) ? "، " : "; ");
}
const SEE_RECEPTION = { en: "Please see reception and they will help you.", ar: "من فضلك توجّه إلى الاستقبال وسيساعدك الفريق." };
const EMERGENCY_EXTRA = { en: " Tell the nearest staff member now.", ar: " أخبر أقرب موظف الآن." };

export function assist(text: string, facts: BranchFacts): AssistReply {
  const c = rc.classify(text);
  const session: Parameters<typeof rc.decide>[0] = {
    sessionId: "kiosk", orgRef: "branch", channel: "WEB_CHAT", lang: c.lang, verification: "NONE", humanRequested: false, automatedDisclosureGiven: true, completedActions: [], turns: 0,
  };
  const d = rc.decide(session, c);
  const lang = c.lang, ar = isAr(lang), base = { intent: d.intent, lang };
  if (d.disposition === "EMERGENCY_GUIDANCE") {
    return { ...base, disposition: "EMERGENCY", urgent: true, reply: rc.fixedReply("EMERGENCY_GUIDANCE", lang) + (ar ? EMERGENCY_EXTRA.ar : EMERGENCY_EXTRA.en), handover: { team: "clinical-triage", priority: "URGENT", summary: "emergency wording at the kiosk" } };
  }
  if (d.disposition === "REFUSE_MEDICAL") return { ...base, disposition: "REFUSE_MEDICAL", urgent: false, reply: rc.fixedReply("REFUSE_MEDICAL", lang) + " " + (ar ? SEE_RECEPTION.ar : SEE_RECEPTION.en), handover: { team: "reception", priority: "NORMAL", summary: "medical question at the kiosk" } };
  if (d.disposition === "HANDOVER") return { ...base, disposition: "HANDOVER", urgent: false, reply: rc.fixedReply("HANDOVER", lang), handover: { team: "reception", priority: "NORMAL", summary: d.reason } };
  if (d.disposition === "CLARIFY") return { ...base, disposition: "CLARIFY", urgent: false, reply: rc.fixedReply("CLARIFY", lang) };
  // ANSWER and ASK_VERIFICATION: only facts about the branch itself may be answered here
  if (d.intent === "GREETING") return { ...base, disposition: "ANSWER", urgent: false, reply: `${rc.disclosure(lang as "ar-EG" | "ar" | "en")} ${ar ? "كيف يمكنني مساعدتك؟" : "How can I help?"}` };
  if (d.intent === "HOURS") {
    const h = hoursText(facts.hours, lang);
    return h ? { ...base, disposition: "ANSWER", urgent: false, reply: `${ar ? facts.nameAr : facts.nameEn}: ${h}` } : { ...base, disposition: "SEE_RECEPTION", urgent: false, reply: ar ? SEE_RECEPTION.ar : SEE_RECEPTION.en };
  }
  if (d.intent === "LOCATION") return { ...base, disposition: "ANSWER", urgent: false, reply: `${ar ? facts.addressAr : facts.addressEn}${facts.locationUrl ? ` ${facts.locationUrl}` : ""}` };
  // bookings, prices, orders, payments, preparation, services: reception (nothing personal and nothing unverified is answered at a kiosk)
  return { ...base, disposition: "SEE_RECEPTION", urgent: false, reply: ar ? SEE_RECEPTION.ar : SEE_RECEPTION.en, handover: { team: "reception", priority: "NORMAL", summary: `${d.intent} request at the kiosk` } };
}
