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

export function parseSearchQuery(url: string): SearchFilters | null {
  try {
    const u = new URL(url, "https://test.kiorly.com");
    const area = u.searchParams.get("area") ?? "";
    const specialty = u.searchParams.get("specialty") ?? "";
    const lang = u.pathname.includes("/ar") ? "ar" : "en";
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
