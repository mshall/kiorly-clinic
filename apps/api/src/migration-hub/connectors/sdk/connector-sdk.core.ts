/**
 * Migration Hub connector SDK — versioned adapter contract (pure cores).
 *
 * Required methods for EXTRACTION_READY file adapters:
 *   capabilities, assess, discoverSchema, estimate, extractSnapshot,
 *   validateManifest, health.
 *
 * Optional (not required for EXTRACTION_READY):
 *   extractDelta, listAttachments, checkpoint, resume, revoke/cleanup.
 *
 * extractSnapshot is sync and pure for fixture/conformance use. Adapters must
 * never invent clinical values (labs, Rx, diagnoses) when fields are missing.
 */

import { createHash } from "node:crypto";

export const MH_CONNECTOR_SDK_CONTRACT_VERSION = "1.0.0" as const;

export type MhSdkCapability =
  | "SCHEMA_DISCOVERY"
  | "READ_ONLY_EXTRACT"
  | "INCREMENTAL"
  | "ATTACHMENTS"
  | "MAPPING_TEMPLATE"
  | "ESTIMATE";

export type MhSdkSourceKind = "CSV" | "XLSX" | "JSON" | "OTHER";

export type MhSdkAssessInput = {
  sourceKind?: MhSdkSourceKind | string;
  authorizedAccessConfirmed: boolean;
  hasLawfulExportPath: boolean;
  estimatedRecordCount?: number | null;
};

export type MhSdkAssessResult = {
  feasible: boolean;
  blockers: string[];
  notes: string[];
  readiness: "EXTRACTION_READY" | "ASSESSMENT_REQUIRED" | "BLOCKED";
};

export type MhSdkColumnProfile = {
  name: string;
  nullCount: number;
  distinctCount: number;
  inferredType: "string" | "number" | "boolean" | "date" | "mixed" | "empty";
  sampleValues: string[];
};

export type MhSdkSchemaDiscoveryResult = {
  rowCount: number;
  columns: MhSdkColumnProfile[];
};

export type MhSdkEstimateResult = {
  entity: string;
  estimatedRecords: number;
  confidence: "low" | "medium" | "high";
  basis: string;
};

export type MhSdkNormalizedRow = Record<string, string | number | boolean | null>;

export type MhSdkExtractManifest = {
  adapterId: string;
  entity: string;
  recordCount: number;
  /** SHA-256 hex of canonical JSON rows (sorted keys). */
  checksumSha256: string;
  sourceKind: MhSdkSourceKind;
  extractedAt: string;
  contractVersion: typeof MH_CONNECTOR_SDK_CONTRACT_VERSION;
};

export type MhSdkExtractSnapshotResult = {
  rows: MhSdkNormalizedRow[];
  manifest: MhSdkExtractManifest;
  warnings: string[];
};

export type MhSdkExtractSnapshotInput = {
  /** Entity label for the snapshot (default: patients). */
  entity?: string;
  /** Raw UTF-8 text (CSV/JSON) or binary (XLSX). Omit to use adapter synthetic fixture. */
  payload?: string | Uint8Array;
  /** Fixed timestamp for deterministic fixtures. */
  extractedAt?: string;
};

export type MhSdkManifestValidation =
  | { ok: true }
  | { ok: false; reasons: string[] };

export type MhSdkHealth = {
  ok: boolean;
  adapterId: string;
  version: string;
  contractVersion: typeof MH_CONNECTOR_SDK_CONTRACT_VERSION;
  details: string[];
};

/**
 * Core connector adapter interface.
 * Optional extractDelta / listAttachments are documented here but not required
 * for EXTRACTION_READY file adapters.
 */
export type MhConnectorAdapter = {
  readonly id: string;
  readonly version: string;
  readonly sourceKind: MhSdkSourceKind;
  capabilities(): readonly MhSdkCapability[];
  assess(input: MhSdkAssessInput): MhSdkAssessResult;
  discoverSchema(input?: MhSdkExtractSnapshotInput): MhSdkSchemaDiscoveryResult;
  estimate(input?: MhSdkExtractSnapshotInput): MhSdkEstimateResult;
  /** Sync pure extract for fixtures / conformance. */
  extractSnapshot(input?: MhSdkExtractSnapshotInput): MhSdkExtractSnapshotResult;
  validateManifest(manifest: MhSdkExtractManifest): MhSdkManifestValidation;
  health(): MhSdkHealth;
  /** Optional incremental extract — not required for EXTRACTION_READY. */
  extractDelta?: (input: MhSdkExtractSnapshotInput & { since?: string }) => MhSdkExtractSnapshotResult;
  /** Optional attachment listing — not required for EXTRACTION_READY. */
  listAttachments?: (input: MhSdkExtractSnapshotInput) => Array<{ id: string; name: string; contentType?: string }>;
};

export function canonicalRowsJson(rows: MhSdkNormalizedRow[]): string {
  const normalized = rows.map((row) => {
    const keys = Object.keys(row).sort();
    const out: Record<string, string | number | boolean | null> = {};
    for (const k of keys) out[k] = row[k] ?? null;
    return out;
  });
  return JSON.stringify(normalized);
}

export function checksumRowsSha256(rows: MhSdkNormalizedRow[]): string {
  return createHash("sha256").update(canonicalRowsJson(rows), "utf8").digest("hex");
}

export function buildExtractManifest(args: {
  adapterId: string;
  entity: string;
  rows: MhSdkNormalizedRow[];
  sourceKind: MhSdkSourceKind;
  extractedAt?: string;
}): MhSdkExtractManifest {
  return {
    adapterId: args.adapterId,
    entity: args.entity,
    recordCount: args.rows.length,
    checksumSha256: checksumRowsSha256(args.rows),
    sourceKind: args.sourceKind,
    extractedAt: args.extractedAt ?? "1970-01-01T00:00:00.000Z",
    contractVersion: MH_CONNECTOR_SDK_CONTRACT_VERSION,
  };
}

export function validateExtractManifest(manifest: MhSdkExtractManifest): MhSdkManifestValidation {
  const reasons: string[] = [];
  if (!manifest.adapterId) reasons.push("adapter_id_required");
  if (!manifest.entity) reasons.push("entity_required");
  if (!Number.isFinite(manifest.recordCount) || manifest.recordCount < 0) reasons.push("invalid_record_count");
  if (!/^[a-f0-9]{64}$/.test(manifest.checksumSha256 ?? "")) reasons.push("checksum_sha256_required");
  if (!manifest.sourceKind) reasons.push("source_kind_required");
  if (!manifest.extractedAt) reasons.push("extracted_at_required");
  if (manifest.contractVersion !== MH_CONNECTOR_SDK_CONTRACT_VERSION) reasons.push("contract_version_mismatch");
  return reasons.length ? { ok: false, reasons } : { ok: true };
}

function inferType(values: unknown[]): MhSdkColumnProfile["inferredType"] {
  const nonNull = values.filter((v) => v != null && v !== "");
  if (nonNull.length === 0) return "empty";
  const kinds = new Set<string>();
  for (const v of nonNull) {
    if (typeof v === "boolean") kinds.add("boolean");
    else if (typeof v === "number" && Number.isFinite(v)) kinds.add("number");
    else if (typeof v === "string") {
      if (!Number.isNaN(Date.parse(v)) && /\d{4}-\d{2}-\d{2}/.test(v)) kinds.add("date");
      else if (v === "true" || v === "false") kinds.add("boolean");
      else if (/^-?\d+(\.\d+)?$/.test(v)) kinds.add("number");
      else kinds.add("string");
    } else kinds.add("string");
  }
  if (kinds.size === 1) return [...kinds][0] as MhSdkColumnProfile["inferredType"];
  return "mixed";
}

export function discoverSchemaFromRows(rows: MhSdkNormalizedRow[], maxSamples = 5): MhSdkSchemaDiscoveryResult {
  const names = new Set<string>();
  for (const row of rows) {
    for (const k of Object.keys(row)) names.add(k);
  }
  const columns: MhSdkColumnProfile[] = [...names].sort().map((name) => {
    const values = rows.map((r) => r[name]);
    const nonNull = values.filter((v) => v != null && v !== "");
    const distinct = new Set(nonNull.map((v) => JSON.stringify(v)));
    const sampleValues = nonNull.slice(0, maxSamples).map((v) => String(v));
    return {
      name,
      nullCount: values.length - nonNull.length,
      distinctCount: distinct.size,
      inferredType: inferType(values),
      sampleValues,
    };
  });
  return { rowCount: rows.length, columns };
}

export function defaultAssess(
  adapter: Pick<MhConnectorAdapter, "id" | "sourceKind">,
  input: MhSdkAssessInput,
): MhSdkAssessResult {
  const blockers: string[] = [];
  if (!input.authorizedAccessConfirmed) blockers.push("authorization_required");
  if (!input.hasLawfulExportPath) blockers.push("lawful_export_path_required");
  if (input.sourceKind && input.sourceKind !== adapter.sourceKind && input.sourceKind !== "OTHER") {
    blockers.push(`source_kind_mismatch:${input.sourceKind}`);
  }
  if (blockers.length) {
    return {
      feasible: false,
      blockers,
      notes: [`Adapter ${adapter.id} blocked until authorization and lawful export path.`],
      readiness: "BLOCKED",
    };
  }
  return {
    feasible: true,
    blockers: [],
    notes: [
      `Adapter ${adapter.id} is EXTRACTION_READY (fixture-proven extract), not end-to-end materialization.`,
      "Never invent clinical values for missing fields.",
    ],
    readiness: "EXTRACTION_READY",
  };
}

export function defaultHealth(adapter: Pick<MhConnectorAdapter, "id" | "version">, details: string[] = []): MhSdkHealth {
  return {
    ok: true,
    adapterId: adapter.id,
    version: adapter.version,
    contractVersion: MH_CONNECTOR_SDK_CONTRACT_VERSION,
    details: details.length ? details : ["pure_core", "fixture_extract"],
  };
}
