/** Branded portal extras (PASSPORT_SCALE_01 section 08): physicians, social and WhatsApp links, booking button, digital card. Pure; every public value is an allow-list or a validated URL. */
export type Physician = { name: string; specialty: string; clinicianId?: string };
export const MAX_PHYSICIANS = 20;

export function normalisePhysicians(input: unknown): { ok: true; value: Physician[] } | { ok: false; reason: string } {
  if (!Array.isArray(input)) return { ok: false, reason: "NOT_AN_ARRAY" };
  if (input.length > MAX_PHYSICIANS) return { ok: false, reason: "TOO_MANY" };
  const out: Physician[] = [];
  for (const raw of input) {
    const r = (raw ?? {}) as Record<string, unknown>;
    const name = typeof r.name === "string" ? r.name.trim() : "";
    const specialty = typeof r.specialty === "string" ? r.specialty.trim() : "";
    if (!name || name.length > 80 || specialty.length > 80) return { ok: false, reason: "INVALID_ENTRY" };
    const clinicianId = typeof r.clinicianId === "string" && r.clinicianId.length <= 60 ? r.clinicianId : undefined;
    out.push({ name, specialty, ...(clinicianId ? { clinicianId } : {}) });
  }
  return { ok: true, value: out };
}

export const SOCIAL_HOSTS: Record<string, string[]> = {
  instagram: ["instagram.com", "www.instagram.com"], facebook: ["facebook.com", "www.facebook.com", "fb.com"], x: ["x.com", "twitter.com", "www.twitter.com"],
  youtube: ["youtube.com", "www.youtube.com", "youtu.be"], tiktok: ["tiktok.com", "www.tiktok.com"], linkedin: ["linkedin.com", "www.linkedin.com"],
};
export type SocialLinks = Partial<Record<"whatsapp" | keyof typeof SOCIAL_HOSTS, string>>;

/** WhatsApp number: digits only after stripping +, spaces, dashes and brackets; 8 to 15 digits (E.164 range). */
export const whatsappDigits = (n: string): string | null => { const d = String(n).replace(/[\s()+-]/g, ""); return /^\d{8,15}$/.test(d) ? d : null; };
export const whatsappLink = (n: string): string | null => { const d = whatsappDigits(n); return d ? `https://wa.me/${d}` : null; };

/** Accepts `whatsapp` as a phone number and the others as https URLs on the platform's own host list; anything else is refused (no javascript:, no look-alike hosts). */
export function normaliseSocial(input: unknown): { ok: true; value: SocialLinks } | { ok: false; reason: string } {
  if (input == null) return { ok: true, value: {} };
  if (typeof input !== "object" || Array.isArray(input)) return { ok: false, reason: "NOT_AN_OBJECT" };
  const out: SocialLinks = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (v == null || v === "") continue;
    if (typeof v !== "string") return { ok: false, reason: `INVALID_${k}` };
    if (k === "whatsapp") { const d = whatsappDigits(v); if (!d) return { ok: false, reason: "INVALID_whatsapp" }; out.whatsapp = d; continue; }
    const hosts = SOCIAL_HOSTS[k];
    if (!hosts) return { ok: false, reason: `UNKNOWN_${k}` };
    try { const u = new URL(v); if (u.protocol !== "https:" || !hosts.includes(u.hostname.toLowerCase()) || u.username || u.password) return { ok: false, reason: `INVALID_${k}` }; out[k as keyof SocialLinks] = u.toString(); } catch { return { ok: false, reason: `INVALID_${k}` }; }
  }
  return { ok: true, value: out };
}

export const publicSocial = (s: SocialLinks): { whatsapp?: string; links: { network: string; url: string }[] } => ({
  ...(s.whatsapp ? { whatsapp: whatsappLink(s.whatsapp)! } : {}),
  links: Object.entries(s).filter(([k, v]) => k !== "whatsapp" && v).map(([network, url]) => ({ network, url: url as string })),
});

export type BookingSettings = { enabled?: boolean; url?: string; clinicId?: string; clinicianId?: string; typeId?: string };
/** The booking button targets a relative path or an https URL on a host the organisation registered; otherwise it is dropped. */
export function normaliseBooking(input: unknown, allowedHosts: readonly string[]): { ok: true; value: BookingSettings } | { ok: false; reason: string } {
  if (input == null) return { ok: true, value: {} };
  if (typeof input !== "object" || Array.isArray(input)) return { ok: false, reason: "NOT_AN_OBJECT" };
  const r = input as Record<string, unknown>;
  const out: BookingSettings = { enabled: r.enabled === true };
  for (const k of ["clinicId", "clinicianId", "typeId"] as const) if (typeof r[k] === "string" && (r[k] as string).length <= 60) out[k] = r[k] as string;
  if (typeof r.url === "string" && r.url) {
    const u = r.url;
    const rel = u.startsWith("/") && !u.startsWith("//") && !u.includes("\\");
    let ok = rel;
    if (!rel) { try { const x = new URL(u); ok = x.protocol === "https:" && allowedHosts.includes(x.hostname); } catch { ok = false; } }
    if (!ok) return { ok: false, reason: "BOOKING_URL_NOT_ALLOWED" };
    out.url = u;
  }
  return { ok: true, value: out };
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\;");
/** vCard 3.0 digital card: organisation name, public phone, public page URL only. No patient or staff personal data. */
export function vcard(p: { displayName: string; phone: string | null; url: string }): string {
  const tel = p.phone && /^\+?[0-9 ()-]{7,20}$/.test(p.phone.trim()) ? `TEL;TYPE=WORK:${p.phone.trim().replace(/[^0-9+]/g, "")}\r\n` : "";
  return `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${esc(p.displayName)}\r\nORG:${esc(p.displayName)}\r\n${tel}URL:${p.url}\r\nEND:VCARD\r\n`;
}
