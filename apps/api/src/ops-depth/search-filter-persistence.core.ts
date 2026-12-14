/**
 * P2.41 — search filters persist across reload / language without English slug flash.
 */

export type SearchFilters = {
  area: string;
  specialty: string;
  lang: "ar" | "en";
};

const SPECIALTY_LABELS: Record<"ar" | "en", Record<string, string>> = {
  en: { paediatrics: "Paediatrics" },
  ar: { paediatrics: "طب الأطفال" },
};

/** Parse path+query without a host literal (host-config gate). */
export function parseSearchQuery(urlOrPath: string): SearchFilters | null {
  try {
    const raw = urlOrPath.trim();
    const qIndex = raw.indexOf("?");
    const pathPart = (qIndex >= 0 ? raw.slice(0, qIndex) : raw).split("#")[0] ?? "";
    const queryPart = qIndex >= 0 ? raw.slice(qIndex + 1).split("#")[0]! : "";
    const pathOnly = pathPart.includes("://")
      ? pathPart.replace(/^[^:]+:\/\/[^/]+/, "") || "/"
      : pathPart.startsWith("/")
        ? pathPart
        : `/${pathPart}`;
    const params = new URLSearchParams(queryPart);
    const area = params.get("area") ?? "";
    const specialty = params.get("specialty") ?? "";
    const lang = pathOnly.includes("/ar") ? "ar" : "en";
    if (!area || !specialty) return null;
    return { area, specialty, lang };
  } catch {
    return null;
  }
}

export function localizedSpecialty(filters: SearchFilters): string {
  return SPECIALTY_LABELS[filters.lang][filters.specialty] ?? filters.specialty;
}

export function persistFilters(filters: SearchFilters): string {
  const prefix = filters.lang === "ar" ? "/ar" : "";
  const q = new URLSearchParams({ area: filters.area, specialty: filters.specialty });
  return `${prefix}/search?${q.toString()}`;
}
