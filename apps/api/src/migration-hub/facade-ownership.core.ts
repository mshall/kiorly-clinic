/**
 * TEMPORARY_FACADE (ADR-211): stamp durable Migration Hub ownership on Clinic-created jobs.
 * Fail-closed: new orchestration engines belong in mshall/kiorly-migration-hub — do not expand here.
 */

import {
  MH_DURABLE_OWNER_REPO,
  MH_FACADE_ROLE,
  MIGRATION_HUB_FLAG,
  MIGRATION_HUB_PLATFORM_FLAG,
} from "./migration-hub.constants";

export const MH_PLATFORM_OWNERSHIP_KEY = "platformOwnership" as const;

export type MhPlatformOwnershipStamp = {
  durableOwnerRepo: typeof MH_DURABLE_OWNER_REPO;
  clinicRole: typeof MH_FACADE_ROLE;
  canonicalFlag: typeof MIGRATION_HUB_PLATFORM_FLAG;
  clinicFlagAlias: typeof MIGRATION_HUB_FLAG;
  adr: "ADR-211";
  stampedAt: string;
  note: string;
};

/**
 * Merge ADR-211 ownership into assessmentJson without dropping caller fields.
 * Reserved key `platformOwnership` is always overwritten by the façade stamp.
 */
export function stampFacadeOwnership(
  assessmentJson: unknown,
  now: Date = new Date(),
): Record<string, unknown> {
  const base =
    assessmentJson && typeof assessmentJson === "object" && !Array.isArray(assessmentJson)
      ? { ...(assessmentJson as Record<string, unknown>) }
      : {};

  const stamp: MhPlatformOwnershipStamp = {
    durableOwnerRepo: MH_DURABLE_OWNER_REPO,
    clinicRole: MH_FACADE_ROLE,
    canonicalFlag: MIGRATION_HUB_PLATFORM_FLAG,
    clinicFlagAlias: MIGRATION_HUB_FLAG,
    adr: "ADR-211",
    stampedAt: now.toISOString(),
    note: "Clinic Nest creates soft-linked jobs until Hub state transfer; durable orchestration owner is Hub.",
  };

  return {
    ...base,
    [MH_PLATFORM_OWNERSHIP_KEY]: stamp,
  };
}

export function readFacadeOwnership(
  assessmentJson: unknown,
): MhPlatformOwnershipStamp | null {
  if (!assessmentJson || typeof assessmentJson !== "object" || Array.isArray(assessmentJson)) {
    return null;
  }
  const raw = (assessmentJson as Record<string, unknown>)[MH_PLATFORM_OWNERSHIP_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.durableOwnerRepo !== MH_DURABLE_OWNER_REPO) return null;
  if (o.clinicRole !== MH_FACADE_ROLE) return null;
  if (o.canonicalFlag !== MIGRATION_HUB_PLATFORM_FLAG) return null;
  return raw as MhPlatformOwnershipStamp;
}
