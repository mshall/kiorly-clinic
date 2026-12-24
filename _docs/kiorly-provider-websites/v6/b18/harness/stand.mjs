// Local stand-in for provider-services (fictional providers) + a tiny "ingress" that adds the edge headers. Synthetic data only; loopback only.
import { createServer, request } from "node:http";
const UP = Number(process.env.UP_PORT ?? 47311), IN = Number(process.env.IN_PORT ?? 47312), R = Number(process.env.R_PORT ?? 47310);
const L = ["ar", "en", "fr", "es"];
const t = (ar, en, fr, es) => ({ ar, en, fr, es });
const PAL = { ocean: ["#1D4ED8", "#0F766E", "#FFFFFF", "#0F172A"], forest: ["#166534", "#B45309", "#FFFFFF", "#14201A"], plum: ["#6B21A8", "#BE123C", "#FFFFFF", "#1E1B2E"], slate: ["#334155", "#0369A1", "#F8FAFC", "#0F172A"], sand: ["#9A3412", "#1D4ED8", "#FFFBEB", "#292524"], night: ["#93C5FD", "#5EEAD4", "#0F172A", "#F1F5F9"] };
const name = t("عيادة النيل التجريبية", "Nile Demo Clinic", "Clinique de démonstration du Nil", "Clínica de demostración del Nilo");
const long = "Gastroenterologiehepatologiezentrumsprechstundenvereinbarung";
function content(who) {
  const [primary, accent, surface, text] = PAL[who] ?? PAL.ocean;
  const stress = who === "long";
  return {
    name: stress ? t(long, long, long, long) : name,
    palette: { primary, accent, surface, text }, radius: "MD",
    pages: [
      { slug: "", titleI18n: t("الرئيسية", "Home", "Accueil", "Inicio"), sections: [
        { type: "HERO", titleI18n: stress ? t(long, long, long, long) : t("أهلا بكم في عيادتنا", "Welcome to our clinic", "Bienvenue dans notre clinique", "Bienvenidos a nuestra clínica"), bodyI18n: t("رعاية للأسرة كلها. بيانات تجريبية.", "Care for the whole family. Demo data.", "Des soins pour toute la famille. Données fictives.", "Atención para toda la familia. Datos ficticios.") },
        { type: "SERVICES", titleI18n: t("الخدمات", "Services", "Services", "Servicios"), items: [t("كشف", "Check-up", "Consultation", "Consulta"), t("متابعة", "Follow-up", "Suivi", "Seguimiento"), t("تحاليل", "Lab tests", "Analyses", "Análisis")] },
        { type: "FAQ", titleI18n: t("أسئلة شائعة", "Questions", "Questions fréquentes", "Preguntas frecuentes"), faq: [{ qI18n: t("ما مواعيد العمل؟", "When are you open?", "Quels sont les horaires ?", "¿Cuál es el horario?"), aI18n: t("من السبت إلى الخميس.", "Saturday to Thursday.", "Du samedi au jeudi.", "De sábado a jueves.") }] },
        { type: "CTA", ctaLabelI18n: t("احجز موعدا", "Book a visit", "Prendre rendez-vous", "Reservar cita") },
      ] },
      { slug: "about", titleI18n: t("من نحن", "About us", "À propos", "Sobre nosotros"), sections: [{ type: "TEXT", titleI18n: t("قصتنا", "Our story", "Notre histoire", "Nuestra historia"), bodyI18n: t("نص تجريبي.", "Demo text.", "Texte fictif.", "Texto ficticio.") }] },
    ],
    contact: { phone: "+201000000001", whatsapp: "+201000000002", email: stress ? `appointments.and.follow.up.${long.toLowerCase()}@demo.example` : "hello@demo.example", mapUrl: "https://maps.example/demo" },
  };
}
function answer(who, path) {
  const [, locale, slug = ""] = path.split("/");
  const c = content(who);
  if (!L.includes(locale) || !c.pages.some((p) => p.slug === slug)) return { kind: "NOT_FOUND" };
  const base = `https://${who}.demo.example`, s = slug ? `/${slug}` : "";
  return { kind: "RENDER", content: c, seo: { canonical: `${base}/${locale}${s}`, alternates: [...L.map((l) => ({ hreflang: l, href: `${base}/${l}${s}` })), { hreflang: "x-default", href: `${base}/ar${s}` }], robotsMeta: "noindex,nofollow", locale, title: `${c.name[locale]} | ${c.pages.find((p) => p.slug === slug).titleI18n[locale]}`, description: "Synthetic fixture", og: { url: base, title: c.name[locale], description: "Synthetic", image: null, locale: "en_US", localeAlternates: [], siteName: c.name[locale] }, jsonLd: [{ "@type": "MedicalClinic", name: c.name[locale] }] } };
}
const soon = () => new Date(Date.now() + 2 * 86400000).toISOString();
const n4 = (v) => t(`${v} تجريبي`, `Demo ${v}`, `${v} fictif`, `${v} ficticio`);
const ITEMS = { clinic: { kind: "PRACTITIONER", name: n4("Dr Sample"), services: [{ ref: "svc1", name: n4("visit"), priceMinor: 30000, currency: "EGP", durationMinutes: 20 }] }, pharmacy: { ref: "itm1", name: n4("vitamin"), priceMinor: 5000, currency: "EGP", purchasable: true }, lab: { ref: "tst1", name: n4("panel"), priceMinor: 9000, currency: "EGP" }, dental: { ref: "den1", name: n4("check"), serviceKind: "CONSULTATION", bookableOnline: true, priceMinor: 100, currency: "EGP" }, radiology: { examRef: "ex1", name: n4("x-ray"), price: { amountMinor: 100, currency: "EGP" }, branchIds: ["b1"], referralRequired: true, equipment: { available: true } }, nursing: { ref: "nrs1", name: n4("home visit"), price: { perVisitMinor: 100, currency: "EGP" }, durationMinutes: 60 } };
function journey(who, p) {
  const product = ITEMS[who] ? who : "clinic";
  const d = {
    "": { products: [{ product, open: true }] }, "/session": { guestSession: "gs-demo", expiresAt: soon() },
    [`/${product}/catalog`]: { items: [ITEMS[product]], nextCursor: null, coverage: { districts: ["maadi"] }, careNeeds: ["WOUND_CARE"] },
    [`/${product}/availability`]: { options: [{ resourceRef: "slot1", slotRef: "slot1", startsAt: soon(), arrivalWindowEndsAt: soon(), method: "PICKUP" }], emptyReason: "NONE" },
    [`/${product}/quote`]: { quoteId: "q1", total: { amountMinor: 30000, currency: "EGP" }, mandatoryFees: [], durationMinutes: 20, validUntil: soon(), estimate: false, cancellationTerms: null },
    [`/${product}/requests`]: { requestId: "req_0001", correlationId: "c", state: "RECEIVED", expectedResponse: null, paymentRequired: true, reservationExpiresAt: soon() },
    [`/${product}/requests/req_0001`]: { requestId: "req_0001", request: "RECEIVED", payment: "PENDING", fulfillment: "NOT_STARTED", release: "NOT_RELEASED", updatedAt: soon() },
  };
  return d[p];
}
createServer((req, res) => {
  const who = String(req.headers["x-kiorly-edge-host"] ?? "").split(".")[0];
  const u = new URL(req.url, "http://x");
  const J = "/api/v1/public/provider-sites/journey";
  const send = (status, body) => res.writeHead(status, { "content-type": "application/json", "cache-control": "public, max-age=60" }).end(JSON.stringify(body));
  if (u.pathname === "/api/v1/public/provider-sites/page") return send(200, answer(who, u.searchParams.get("path") ?? ""));
  if (u.pathname.startsWith(J)) { const b = journey(who, u.pathname.slice(J.length)); return b ? send(200, b) : send(404, { code: "NOT_FOUND" }); }
  send(404, { code: "NOT_FOUND" });
}).listen(UP, "127.0.0.1");
createServer((req, res) => {
  const host = String(req.headers.host).split(":")[0];
  const headers = { ...req.headers, "x-kiorly-edge-host": host, "x-kiorly-edge-id": "local", "x-kiorly-edge-ts": "1", "x-kiorly-edge-sig": "local-not-a-signature" };
  const p = request({ host: "127.0.0.1", port: R, method: req.method, path: req.url, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  p.on("error", () => res.writeHead(502).end()); req.pipe(p);
}).listen(IN, "127.0.0.1");
console.log("stand-in up", UP, IN);
