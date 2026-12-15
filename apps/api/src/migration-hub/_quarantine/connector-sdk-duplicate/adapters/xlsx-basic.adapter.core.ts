/**
 * XLSX basic extract adapter — EXTRACTION_READY via `fflate` OOXML parse (no SheetJS).
 * Demographics-only synthetic fixture; never invents clinical values.
 */

import { gridToObjects } from "../sdk/csv-parse.core";
import { parseXlsxBasic } from "../sdk/xlsx-parse.core";
import {
  buildExtractManifest,
  defaultAssess,
  defaultHealth,
  discoverSchemaFromRows,
  validateExtractManifest,
  type MhConnectorAdapter,
  type MhSdkExtractSnapshotInput,
  type MhSdkExtractSnapshotResult,
  type MhSdkNormalizedRow,
} from "../sdk/connector-sdk.core";

export const XLSX_BASIC_ADAPTER_ID = "mh-xlsx-basic" as const;
export const XLSX_BASIC_ADAPTER_VERSION = "1.0.0" as const;

/** Synthetic fixture rows used when no binary payload is supplied. */
export const XLSX_BASIC_SYNTHETIC_FIXTURE_ROWS: MhSdkNormalizedRow[] = [
  { external_id: "DEMO-XLSX-001", display_name: "Fixture Patient One", phone: "01000000001" },
];

function rowsFromPayload(payload?: string | Uint8Array): MhSdkNormalizedRow[] {
  if (payload == null) {
    return XLSX_BASIC_SYNTHETIC_FIXTURE_ROWS.map((r) => ({ ...r }));
  }
  const buf = typeof payload === "string" ? Buffer.from(payload, "base64") : payload;
  const grid = parseXlsxBasic(buf instanceof Uint8Array ? buf : new Uint8Array(buf));
  return gridToObjects(grid) as MhSdkNormalizedRow[];
}

function extract(input?: MhSdkExtractSnapshotInput): MhSdkExtractSnapshotResult {
  const entity = input?.entity ?? "patients";
  const rows = rowsFromPayload(input?.payload);
  const manifest = buildExtractManifest({
    adapterId: XLSX_BASIC_ADAPTER_ID,
    entity,
    rows,
    sourceKind: "XLSX",
    extractedAt: input?.extractedAt,
  });
  return {
    rows,
    manifest,
    warnings: [
      "EXTRACTION_READY only — not end-to-end materialization.",
      "Uses fflate OOXML parse (no dedicated xlsx package). Formulas are not evaluated.",
      "Fixture contains synthetic demographics only; no clinical values invented.",
    ],
  };
}

export const xlsxBasicAdapter: MhConnectorAdapter = {
  id: XLSX_BASIC_ADAPTER_ID,
  version: XLSX_BASIC_ADAPTER_VERSION,
  sourceKind: "XLSX",
  capabilities: () => ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "ESTIMATE"],
  assess: (input) => defaultAssess({ id: XLSX_BASIC_ADAPTER_ID, sourceKind: "XLSX" }, input),
  discoverSchema: (input) => discoverSchemaFromRows(extract(input).rows),
  estimate: (input) => {
    const snap = extract(input);
    return {
      entity: snap.manifest.entity,
      estimatedRecords: snap.rows.length,
      confidence: input?.payload ? "high" : "medium",
      basis: input?.payload ? "payload_row_count" : "synthetic_fixture_row_count",
    };
  },
  extractSnapshot: extract,
  validateManifest: validateExtractManifest,
  health: () =>
    defaultHealth({ id: XLSX_BASIC_ADAPTER_ID, version: XLSX_BASIC_ADAPTER_VERSION }, [
      "xlsx_basic",
      "fflate_ooxml",
    ]),
};
