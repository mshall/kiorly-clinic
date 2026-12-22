import type { DemoRole } from "@/lib/roles";

/** KFB_VISUAL_GUIDES in-app viewer model (pure, unit tested). Source: `Docs/guides/clinic/guides/*.json`. */
export type KfbLocale = "ar" | "en" | "fr" | "es";
export const KFB_LOCALES: readonly KfbLocale[] = ["ar", "en", "fr", "es"];

export type KfbStep = { id: string; text: string; shot: string | null };
export type KfbLocaleBlock = { title: string; status: string; needsNativeReview?: boolean; steps: KfbStep[] };
export type KfbGuide = {
  guideId: string;
  module: string;
  personas: string[];
  deepLink: string;
  gates?: Array<{ type: string; key?: string }>;
  locales: Partial<Record<KfbLocale, KfbLocaleBlock>>;
};

export function toKfbLocale(language: string | undefined): KfbLocale {
  const base = (language ?? "en").slice(0, 2).toLowerCase();
  return (KFB_LOCALES as readonly string[]).includes(base) ? (base as KfbLocale) : "en";
}

export function isRtlLocale(locale: KfbLocale): boolean {
  return locale === "ar";
}

const ALL = null;
/** Which guide personas a signed-in role may see; null = every guide (admins). */
const ROLE_PERSONAS: Record<DemoRole, string[] | null> = {
  platform_super_admin: ALL,
  group_admin: ALL,
  group_supervisor: ALL,
  clinic_admin: ALL,
  branch_manager: ["branchManager", "owner", "receptionist", "cashier", "callCenter"],
  physician: ["physician", "nurse", "homeCareCoordinator"],
  nurse: ["nurse", "homeCareCoordinator"],
  receptionist: ["receptionist", "callCenter", "cashier"],
  call_center: ["callCenter", "receptionist"],
  clinic_assistant: ["receptionist", "cashier"],
  finance_officer: ["cashier", "accountant", "auditor"],
  hr_officer: ["owner"],
  sales_rep: [],
};

export function guidesForRole(guides: KfbGuide[], role: DemoRole | undefined): KfbGuide[] {
  const allowed = role ? ROLE_PERSONAS[role] : ALL;
  const list = allowed === null ? guides : guides.filter((g) => g.personas.some((p) => allowed.includes(p)));
  return [...list].sort((a, b) => a.guideId.localeCompare(b.guideId));
}

/** Locale block with English fallback; `fallback` tells the UI to label the language switch. */
export function blockFor(guide: KfbGuide, locale: KfbLocale): { block: KfbLocaleBlock; usedLocale: KfbLocale } | null {
  const own = guide.locales[locale];
  if (own) return { block: own, usedLocale: locale };
  const en = guide.locales.en;
  return en ? { block: en, usedLocale: "en" } : null;
}

export function searchGuides(guides: KfbGuide[], query: string, locale: KfbLocale): KfbGuide[] {
  const q = query.trim().toLowerCase();
  if (!q) return guides;
  return guides.filter((g) => {
    const b = blockFor(g, locale)?.block;
    if (!b) return false;
    return [b.title, g.module, ...b.steps.map((s) => s.text)].some((x) => x.toLowerCase().includes(q));
  });
}

/** In-app links only: a single leading slash, no scheme, no protocol-relative host. */
export function safeDeepLink(link: string | undefined): string | null {
  if (!link || !link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return null;
  return link;
}

export type InlineSegment = { text: string; bold: boolean };
/** Splits `**bold**` markers into segments (no HTML is ever injected). */
export function inlineSegments(text: string): InlineSegment[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .filter((p) => p.length > 0)
    .map((p) => (p.startsWith("**") && p.endsWith("**") && p.length > 4 ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));
}

export function isUnreviewed(block: KfbLocaleBlock): boolean {
  return block.status !== "REVIEWED" && block.status !== "NATIVE_REVIEWED";
}
