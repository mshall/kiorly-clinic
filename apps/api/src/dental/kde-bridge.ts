/**
 * Kiorly Dental Engine (KDE) bridge, Clinic side (ADR-095). Pure functions only: no Nest wiring, no Prisma access, no routes.
 *
 * The KDE lives in `kiorly-radiology/packages/dental-domain`; Clinic stays the system of record for patients, appointments and
 * invoices and keeps its CL-07 `pack_dental` entitlement and `DentalChartTooth` table untouched. This module only translates:
 * entitlement -> `dental.access`, legacy chart rows -> KDE findings (read-only), availability, and the Kiorly listing services.
 * The legacy mapping mirrors `fromLegacyClinicStatus` in dental-domain (copied, because Clinic must not import the sibling repo).
 */

/** Clinic entitlement that sells the dental chart pack (CL-07). */
export const PACK_DENTAL_ENTITLEMENT = "pack_dental";

/** The KDE access capability that `pack_dental` maps to at this adapter. */
export const DENTAL_ACCESS = "dental.access";

/** Entitlement key -> KDE capability. Only `pack_dental` is mapped; every other key returns undefined. */
export const ENTITLEMENT_TO_KDE: Readonly<Record<string, string>> = { [PACK_DENTAL_ENTITLEMENT]: DENTAL_ACCESS };

export function entitlementToKdeCapability(entitlementKey: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(ENTITLEMENT_TO_KDE, entitlementKey) ? ENTITLEMENT_TO_KDE[entitlementKey] : undefined;
}

/** Capabilities a tenant holds, given its entitlement keys. */
export function kdeCapabilitiesFor(entitlements: Entitlements): string[] {
  return [...new Set(entitlementKeys(entitlements).map(entitlementToKdeCapability).filter((c): c is string => !!c))];
}

export type Entitlements = readonly string[] | ReadonlySet<string> | Readonly<Record<string, boolean | undefined>>;
/** Effective flag values for the tenant (already resolved by the flag service). A missing key is OFF. */
export type EffectiveFlags = Readonly<Record<string, boolean | undefined>>;

function entitlementKeys(e: Entitlements): string[] {
  if (Array.isArray(e)) return [...e] as string[];
  if (e instanceof Set) return [...e] as string[];
  return Object.entries(e as Record<string, boolean | undefined>).filter(([, v]) => v === true).map(([k]) => k);
}

export type DentalAvailabilityReason = "AVAILABLE" | "FLAG_OFF" | "NO_ENTITLEMENT";

/** Dental is available only when `dental.enabled` is ON and the tenant holds `pack_dental`. Flag is checked first. */
export function dentalAvailability(flags: EffectiveFlags, entitlements: Entitlements): { enabled: boolean; reason: DentalAvailabilityReason } {
  if (flags["dental.enabled"] !== true) return { enabled: false, reason: "FLAG_OFF" };
  if (!kdeCapabilitiesFor(entitlements).includes(DENTAL_ACCESS)) return { enabled: false, reason: "NO_ENTITLEMENT" };
  return { enabled: true, reason: "AVAILABLE" };
}

// ---- Legacy chart -> KDE findings (read-only) ---------------------------------------------------------------------------------

export type KdeFinding = { condition: "MISSING" | "IMPLANT" | "ROOT_CANAL_TREATED" | "CROWN"; material?: "OTHER" };

/** The subset of `DentalChartTooth` the bridge reads. feeAmount is accepted but never used. */
export type LegacyToothRow = { toothFdi: number; status: string; planNote?: string | null; feeAmount?: unknown };

const LEGACY_MAP: Readonly<Record<string, readonly KdeFinding[]>> = {
  HEALTHY: [],
  SOUND: [],
  MISSING: [{ condition: "MISSING" }],
  EXTRACTED: [{ condition: "MISSING" }],
  IMPLANT: [{ condition: "IMPLANT" }],
  RCT: [{ condition: "ROOT_CANAL_TREATED" }],
  ROOT_CANAL: [{ condition: "ROOT_CANAL_TREATED" }],
  CROWN: [{ condition: "CROWN", material: "OTHER" }],
};

export type LegacyChartImport = {
  /** Findings keyed by FDI tooth number as a string; only teeth with at least one finding appear. */
  findings: Record<string, KdeFinding[]>;
  /** Teeth whose status cannot be mapped without guessing (e.g. CARIES, FILLED, unknown). They need re-charting in KDE. */
  needsRecharting: number[];
  /** Count of rows carrying a free-text plan note. The notes and fees are NEVER turned into findings or prices. */
  legacyPlanNotes: number;
};

/** Read-only mapping of the CL-07 chart. Nothing is written back and no price is derived. */
export function legacyChartToKde(rows: readonly LegacyToothRow[]): LegacyChartImport {
  const out: LegacyChartImport = { findings: {}, needsRecharting: [], legacyPlanNotes: 0 };
  for (const r of rows) {
    if (typeof r.planNote === "string" && r.planNote.trim() !== "") out.legacyPlanNotes += 1;
    const mapped = LEGACY_MAP[String(r.status ?? "").trim().toUpperCase()];
    if (!mapped) { out.needsRecharting.push(r.toothFdi); continue; }
    if (mapped.length) out.findings[String(r.toothFdi)] = mapped.map((f) => ({ ...f }));
  }
  return out;
}

// ---- Kiorly listing: one listing per dentist --------------------------------------------------------------------------------

/** Dental service types published on Kiorly (mirror of DENTAL_MARKETPLACE_SERVICES in dental-domain). */
export const DENTAL_MARKETPLACE_SERVICE_TYPES = [
  "dental_consultation",
  "dental_cleaning",
  "dental_emergency",
  "orthodontic_consultation",
  "implant_consultation",
  "pediatric_dental_visit",
] as const;

/**
 * A DENTISTRY doctor keeps ONE Kiorly listing (never a second one). Returns the dental service types to attach to it, or [] when the
 * specialty is not DENTISTRY or `dental.enabled` and `dental.marketplace` are not both ON. Services already on the listing are not repeated.
 */
export function dentalServicesForListing(
  specialty: string,
  flags: EffectiveFlags,
  alreadyAttached: readonly string[] = [],
): { mode: "ATTACH_TO_EXISTING_LISTING"; serviceTypes: string[] } {
  const on = specialty === "DENTISTRY" && flags["dental.enabled"] === true && flags["dental.marketplace"] === true;
  const have = new Set(alreadyAttached);
  return { mode: "ATTACH_TO_EXISTING_LISTING", serviceTypes: on ? DENTAL_MARKETPLACE_SERVICE_TYPES.filter((s) => !have.has(s)) : [] };
}
