/**
 * Portability export package manifest structure (no real PHI).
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
    notes: ["Manifest only — no PHI payload embedded.", "Customer-controlled export; Kiorly does not claim marketplace dependency."],
  };
}
