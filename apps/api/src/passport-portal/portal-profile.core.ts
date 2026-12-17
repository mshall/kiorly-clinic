/** Branded provider portal rules (PASSPORT_SCALE_01 section 08): validation, public projection, safe URLs. Pure. */
export const RESERVED_SLUGS = new Set(["admin", "api", "app", "www", "passport", "kiorly", "kiorex", "login", "portal", "static", "assets", "health", "status", "help", "support", "billing", "pay", "marketplace"]);
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export function validateSlug(slug: string): { ok: true } | { ok: false; reason: "FORMAT" | "RESERVED" | "DOUBLE_HYPHEN" } {
  if (!SLUG_RE.test(slug)) return { ok: false, reason: "FORMAT" };
  if (slug.includes("--")) return { ok: false, reason: "DOUBLE_HYPHEN" };
  if (RESERVED_SLUGS.has(slug)) return { ok: false, reason: "RESERVED" };
  return { ok: true };
}

export const isHexColor = (v: string): boolean => /^#[0-9a-fA-F]{6}$/.test(v);

/** Relative luminance contrast of white text on the brand colour; below 4.5 the portal falls back to the Kiorly default. */
export function contrastWithWhite(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  return 1.05 / (L + 0.05);
}

export type PortalStatus = "DRAFT" | "PUBLISHED" | "UNPUBLISHED";
export type PortalRow = {
  slug: string; status: PortalStatus; displayName: string; primaryColor: string; logoAssetPath: string | null; poweredBy: boolean;
  services: { name: string; priceMinor: number | null; currency: string }[]; hours: string | null; directions: string | null; publicContact: string | null;
  allowedWidgetOrigins: string[]; internalNotes?: string; patientCount?: number;
};

/** Public projection: an explicit allow-list. A draft or unpublished portal has NO public projection (null) and is never indexed. */
export function publicProjection(p: PortalRow): Record<string, unknown> | null {
  if (p.status !== "PUBLISHED") return null;
  return {
    slug: p.slug, displayName: p.displayName,
    brand: { primaryColor: contrastWithWhite(p.primaryColor) >= 4.5 ? p.primaryColor : "#4338CA", logo: p.logoAssetPath, poweredByKiorly: p.poweredBy },
    services: p.services.map((s) => ({ name: s.name, price: s.priceMinor == null ? null : { minor: s.priceMinor, currency: s.currency } })),
    hours: p.hours, directions: p.directions, contact: p.publicContact,
  };
}
export const robotsFor = (status: PortalStatus): "index,follow" | "noindex,nofollow" => (status === "PUBLISHED" ? "index,follow" : "noindex,nofollow");

/** Return URLs must be https on a host the tenant registered (or relative). Everything else becomes the portal root. */
export function safeReturnUrl(candidate: string | undefined, allowedHosts: readonly string[], fallback = "/"): string {
  if (!candidate) return fallback;
  if (candidate.startsWith("/") && !candidate.startsWith("//") && !candidate.includes("\\")) return candidate;
  try {
    const u = new URL(candidate);
    return u.protocol === "https:" && allowedHosts.includes(u.hostname) ? u.toString() : fallback;
  } catch {
    return fallback;
  }
}

export const widgetOriginAllowed = (origin: string | undefined, allowed: readonly string[]): boolean => !!origin && allowed.includes(origin);

/** Public QR / attribution payload. Opaque slug, source label and optional branch code only; never a person, an appointment or a clinical term. */
export function publicQrUrl(base: string, slug: string, source: "branch" | "practitioner" | "poster" | "invoice" | "prescription", branchCode?: string): string {
  const u = new URL(`/p/${slug}`, base);
  u.searchParams.set("s", source);
  if (branchCode && /^[A-Z0-9]{2,12}$/.test(branchCode)) u.searchParams.set("b", branchCode);
  return u.toString();
}

/** Secure deep link into the one Kiorly patient app with a web fallback. */
export function deepLink(appScheme: string, webBase: string, path: string): { app: string; web: string } {
  const clean = path.replace(/^\/+/, "").replace(/[^a-zA-Z0-9/_\-.]/g, "");
  return { app: `${appScheme}://${clean}`, web: new URL(`/${clean}`, webBase).toString() };
}
