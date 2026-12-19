/**
 * D-50 — clinic scope for integration clients (`IntegrationClient.allowedClinicIds`).
 *
 * - Empty or missing scope means NO clinic access (fail closed). It is never "all clinics".
 * - A scoped list allows only those clinic ids (within the client's own tenant).
 * - All-branch access must be explicit: the {@link ALL_CLINICS_SCOPE} wildcard ("*"), which the
 *   admin API only accepts from a tenant-wide administrator (GROUP_ADMIN or tenant owner).
 * - Unknown / blank clinic ids never grant anything (`isClinicAllowed` trims and matches exactly).
 */
export const ALL_CLINICS_SCOPE = "*";

/** Normalize an optional clinic allowlist from admin / integration client create payloads. */
export function normalizeAllowedClinicIds(ids: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids ?? []) {
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export type ClinicAllowlistFilter =
  | { mode: "none" }
  | { mode: "all" }
  | { mode: "ids"; ids: string[] };

/**
 * What a client's allowlist permits: no clinics (empty/missing), every active clinic in the
 * client's tenant (explicit wildcard), or only the listed clinics.
 */
export function clinicAllowlistFilter(ids: readonly string[] | null | undefined): ClinicAllowlistFilter {
  const normalized = normalizeAllowedClinicIds(ids);
  if (!normalized.length) return { mode: "none" };
  if (normalized.includes(ALL_CLINICS_SCOPE)) return { mode: "all" };
  return { mode: "ids", ids: normalized };
}

/** True only when `clinicId` is a real clinic id covered by the client's explicit scope. */
export function isClinicAllowed(
  ids: readonly string[] | null | undefined,
  clinicId: string | null | undefined,
): boolean {
  const wanted = typeof clinicId === "string" ? clinicId.trim() : "";
  if (!wanted) return false;
  const filter = clinicAllowlistFilter(ids);
  if (filter.mode === "none") return false;
  if (filter.mode === "all") return true;
  return filter.ids.includes(wanted);
}

/** Returns clinic ids in `requested` that are not in `validTenantClinicIds`. */
export function findInvalidClinicAllowlistIds(requested: readonly string[], validTenantClinicIds: Set<string>): string[] {
  return requested.filter((id) => !validTenantClinicIds.has(id));
}
