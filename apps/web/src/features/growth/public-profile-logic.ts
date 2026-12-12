/** Pure helpers of the inline public-profile card (no React), unit-tested in public-profile.node.test.ts. */

type Preview = { slug: string | null; bookableVisitTypes: number; doctors: unknown[] };

/** Why the page cannot be shared yet, in the order a person fixes them. Empty = ready. */
export function notReadyReasons(p: Preview): Array<"slug" | "doctors" | "types"> {
  const out: Array<"slug" | "doctors" | "types"> = [];
  if (!p.slug) out.push("slug");
  if (p.doctors.length === 0) out.push("doctors");
  if (p.bookableVisitTypes === 0) out.push("types");
  return out;
}

/** Lowest and highest fee of the visit types the public page lists (fees arrive as decimal strings; a type without a fee is ignored). */
export function priceRange(fees: Array<string | null>): { min: number; max: number } | null {
  const nums = fees.map((f) => (f == null || f === "" ? NaN : Number(f))).filter((n) => Number.isFinite(n) && n >= 0);
  return nums.length ? { min: Math.min(...nums), max: Math.max(...nums) } : null;
}

/** 0 = Sunday ... 6 = Saturday (the weekly template numbering), named in the viewer's locale. 2024-01-07 was a Sunday. */
export function weekdayLabel(weekday: number, locale: string): string {
  return new Date(Date.UTC(2024, 0, 7 + (((weekday % 7) + 7) % 7))).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" });
}

/** Where a missing item is fixed: the doctor's Kiorly profile, or the clinic settings (address, hours, visit types and fees live there). */
export function missingTarget(key: string, clinicId: string, listingId?: string): string {
  if (listingId && key !== "fees" && key !== "geo" && key !== "address" && key !== "mapLink") return `/clinics/${encodeURIComponent(clinicId)}/kiorex-listings/${encodeURIComponent(listingId)}/profile`;
  return `/clinics/${encodeURIComponent(clinicId)}?tab=settings`;
}
