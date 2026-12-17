/** Public branded portal strings. fr and es are MACHINE_DRAFT (not reviewed by a native speaker). Pure data so a node test can check every locale has every key. */
export type PortalLocale = "ar" | "en" | "fr" | "es";
export const PORTAL_LOCALES: readonly PortalLocale[] = ["ar", "en", "fr", "es"];

export interface PortalStrings {
  loading: string; notFound: string; services: string; hours: string; directions: string; contact: string; priceOnRequest: string;
  poweredBy: string; print: string; qrTitle: string; language: string; call: string; skip: string;
  physicians: string; locations: string; book: string; nextSlots: string; saveCard: string; whatsapp: string; follow: string; map: string;
}

export const PORTAL_STRINGS: Record<PortalLocale, PortalStrings> = {
  ar: { loading: "جارٍ التحميل…", notFound: "هذه الصفحة غير متاحة.", services: "الخدمات", hours: "مواعيد العمل", directions: "الوصول إلينا", contact: "للتواصل", priceOnRequest: "السعر عند الطلب", poweredBy: "بدعم من Kiorly", print: "طباعة رمز QR", qrTitle: "امسح الرمز لفتح هذه الصفحة", language: "اللغة", call: "اتصل", skip: "تخطَّ إلى المحتوى", physicians: "الأطباء", locations: "الفروع", book: "احجز موعدًا", nextSlots: "أقرب المواعيد المتاحة", saveCard: "حفظ بطاقة التواصل", whatsapp: "واتساب", follow: "تابعنا", map: "الخريطة" },
  en: { loading: "Loading…", notFound: "This page is not available.", services: "Services", hours: "Opening hours", directions: "Getting here", contact: "Contact", priceOnRequest: "Price on request", poweredBy: "Powered by Kiorly", print: "Print QR code", qrTitle: "Scan to open this page", language: "Language", call: "Call", skip: "Skip to content", physicians: "Our physicians", locations: "Locations", book: "Book an appointment", nextSlots: "Next available times", saveCard: "Save contact card", whatsapp: "WhatsApp", follow: "Follow us", map: "Map" },
  fr: { loading: "Chargement…", notFound: "Cette page n'est pas disponible.", services: "Services", hours: "Horaires d'ouverture", directions: "Comment venir", contact: "Contact", priceOnRequest: "Prix sur demande", poweredBy: "Propulsé par Kiorly", print: "Imprimer le code QR", qrTitle: "Scannez pour ouvrir cette page", language: "Langue", call: "Appeler", skip: "Aller au contenu", physicians: "Nos médecins", locations: "Sites", book: "Prendre rendez-vous", nextSlots: "Prochains créneaux disponibles", saveCard: "Enregistrer la carte de contact", whatsapp: "WhatsApp", follow: "Suivez-nous", map: "Plan" },
  es: { loading: "Cargando…", notFound: "Esta página no está disponible.", services: "Servicios", hours: "Horario", directions: "Cómo llegar", contact: "Contacto", priceOnRequest: "Precio a consultar", poweredBy: "Con tecnología de Kiorly", print: "Imprimir código QR", qrTitle: "Escanee para abrir esta página", language: "Idioma", call: "Llamar", skip: "Saltar al contenido", physicians: "Nuestros médicos", locations: "Sedes", book: "Reservar una cita", nextSlots: "Próximos horarios disponibles", saveCard: "Guardar tarjeta de contacto", whatsapp: "WhatsApp", follow: "Síganos", map: "Mapa" },
};

export const LOCALE_LABEL: Record<PortalLocale, string> = { ar: "العربية", en: "English", fr: "Français", es: "Español" };
export const isRtl = (l: PortalLocale): boolean => l === "ar";
export const asPortalLocale = (v: string | null | undefined): PortalLocale => (PORTAL_LOCALES as readonly string[]).includes(String(v).slice(0, 2)) ? (String(v).slice(0, 2) as PortalLocale) : "en";

/** Only a plain phone number becomes a tel: link; anything else stays text. */
export const telHref = (contact: string | null | undefined): string | null => {
  const c = (contact ?? "").trim();
  return /^\+?[0-9 ()-]{7,20}$/.test(c) ? `tel:${c.replace(/[^0-9+]/g, "")}` : null;
};
/** A brand logo is only rendered from this site or an https URL. */
export const safeLogoSrc = (p: string | null | undefined): string | null => (p && (/^\/(?!\/)/.test(p) || /^https:\/\//i.test(p)) ? p : null);
/** Safe colour for inline style: the API already validates, this is the second check. */
export const safeColor = (c: unknown): string => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#4338CA");
export const formatPrice = (minor: number, currency: string, locale: PortalLocale): string => {
  try { return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : locale, { style: "currency", currency }).format(minor / 100); } catch { return `${(minor / 100).toFixed(2)} ${currency}`; }
};

/** Booking, map and social URLs are rendered only when https (booking may also be a same-site path). */
export const safeHttpsUrl = (u: string | null | undefined): string | null => { try { return u && new URL(u).protocol === "https:" ? u : null; } catch { return null; } };
export const safeBookingHref = (u: string | null | undefined): string | null => (u && /^\/(?!\/)/.test(u) && !u.includes("\\") ? u : safeHttpsUrl(u));
