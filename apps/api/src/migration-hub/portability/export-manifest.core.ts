/** TEMPORARY_FACADE (ADR-211): duplicate pure core retained for Nest until Hub package consume. Do not expand — land new logic in mshall/kiorly-migration-hub. */
/**
 * Portability export package manifest structure (no real PHI).
 * Completeness: entities required; checksums optional but validated when present.
 */

export type ExportManifestEntity = {
  entity: string;
  recordCount: number;
  checksum?: string;
};

export type PortabilityExportManifest = {
  version: "1.0";
  format: "JSON" | "CSV_ZIP" | "FHIR_BUNDLE";
  tenantId: string;
  createdAt: string;
  scope: {
    entities: string[];
    includeAttachments: boolean;
    dateFrom?: string;
    dateTo?: string;
  };
  entities: ExportManifestEntity[];
  marketplaceIndependent: true;
  notes: string[];
};

export type BuildManifestInput = {
  tenantId: string;
  format: PortabilityExportManifest["format"];
  entities: ExportManifestEntity[];
  includeAttachments?: boolean;
  dateFrom?: string;
  dateTo?: string;
  createdAt?: string;
};

export type ManifestCompletenessResult =
  | { ok: true; checksumCoverage: "none" | "partial" | "full" }
  | { ok: false; reasons: string[] };

const SHA256_HEX = /^[a-f0-9]{64}$/i;

export function buildPortabilityManifest(input: BuildManifestInput): PortabilityExportManifest {
  if (!input.tenantId) throw new Error("tenant_id_required");
  if (!input.entities.length) throw new Error("entities_required");
  for (const e of input.entities) {
    if (!e.entity || e.recordCount < 0 || !Number.isFinite(e.recordCount)) {
      throw new Error("invalid_entity_counts");
    }
  }
  return {
    version: "1.0",
    format: input.format,
    tenantId: input.tenantId,
    createdAt: input.createdAt ?? new Date(0).toISOString(),
    scope: {
      entities: input.entities.map((e) => e.entity),
      includeAttachments: !!input.includeAttachments,
      dateFrom: input.dateFrom,
      dateTo: input.dateTo,
    },
    entities: input.entities.map((e) => ({
      entity: e.entity,
      recordCount: Math.trunc(e.recordCount),
      checksum: e.checksum,
    })),
    marketplaceIndependent: true,
    notes: [
      "Manifest only — no PHI payload embedded.",
      "Customer-controlled export; Kiorly does not claim marketplace dependency.",
      "Completeness: entity list required; per-entity checksums optional.",
    ],
  };
}

/**
 * Completeness checks for a portability export manifest.
 * - Entities (non-empty, named, non-negative finite counts) are required.
 * - Checksums are optional; when present must be 64-char hex SHA-256.
 * - Scope.entities must match the entity list.
 */
export function validatePortabilityManifestCompleteness(
  manifest: PortabilityExportManifest,
): ManifestCompletenessResult {
  const reasons: string[] = [];

  if (!manifest.tenantId) reasons.push("tenant_id_required");
  if (manifest.version !== "1.0") reasons.push("unsupported_version");
  if (!manifest.marketplaceIndependent) reasons.push("marketplace_independence_required");
  if (!manifest.entities?.length) reasons.push("entities_required");

  const names = new Set<string>();
  let withChecksum = 0;
  for (const e of manifest.entities ?? []) {
    if (!e.entity?.trim()) reasons.push("entity_name_required");
    else if (names.has(e.entity)) reasons.push(`duplicate_entity:${e.entity}`);
    else names.add(e.entity);

    if (!Number.isFinite(e.recordCount) || e.recordCount < 0) {
      reasons.push(`invalid_record_count:${e.entity || "?"}`);
    }

    if (e.checksum != null && e.checksum !== "") {
      if (!SHA256_HEX.test(e.checksum)) reasons.push(`invalid_checksum:${e.entity || "?"}`);
      else withChecksum += 1;
    }
  }

  const scopeEntities = manifest.scope?.entities ?? [];
  if (scopeEntities.length !== names.size) {
    reasons.push("scope_entities_mismatch");
  } else {
    for (const name of scopeEntities) {
      if (!names.has(name)) reasons.push(`scope_missing_entity:${name}`);
    }
  }

  if (reasons.length) return { ok: false, reasons };

  const total = manifest.entities.length;
  const checksumCoverage =
    withChecksum === 0 ? "none" : withChecksum === total ? "full" : "partial";

  return { ok: true, checksumCoverage };
}
