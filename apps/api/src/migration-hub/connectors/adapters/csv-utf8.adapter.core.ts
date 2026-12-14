/**
 * CSV UTF-8 extract adapter — EXTRACTION_READY (fixture proven), not end-to-end.
 * Demographics-only synthetic fixture; never invents clinical values.
 */

import { gridToObjects, parseCsvUtf8 } from "../sdk/csv-parse.core";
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

export const CSV_UTF8_ADAPTER_ID = "mh-csv-utf8" as const;
export const CSV_UTF8_ADAPTER_VERSION = "1.0.0" as const;

/** Synthetic fixture rows — identifiers + display name + phone only (no clinical fields). */
export const CSV_UTF8_SYNTHETIC_FIXTURE_ROWS: MhSdkNormalizedRow[] = [
  { external_id: "DEMO-CSV-001", display_name: "Fixture Patient One", phone: "01000000001" },
  { external_id: "DEMO-CSV-002", display_name: "Fixture Patient Two", phone: "01000000002" },
];

export const CSV_UTF8_FIXTURE_TEXT = `\uFEFFexternal_id,display_name,phone\r
DEMO-CSV-001,Fixture Patient One,01000000001\r
DEMO-CSV-002,Fixture Patient Two,01000000002\r
`;

function rowsFromPayload(payload?: string | Uint8Array): MhSdkNormalizedRow[] {
  if (payload == null) {
    return CSV_UTF8_SYNTHETIC_FIXTURE_ROWS.map((r) => ({ ...r }));
  }
  const text = typeof payload === "string" ? payload : Buffer.from(payload).toString("utf8");
  return gridToObjects(parseCsvUtf8(text)) as MhSdkNormalizedRow[];
}

function extract(input?: MhSdkExtractSnapshotInput): MhSdkExtractSnapshotResult {
  const entity = input?.entity ?? "patients";
  const rows = rowsFromPayload(input?.payload);
  const manifest = buildExtractManifest({
    adapterId: CSV_UTF8_ADAPTER_ID,
    entity,
    rows,
    sourceKind: "CSV",
    extractedAt: input?.extractedAt,
  });
  return {
    rows,
    manifest,
    warnings: [
      "EXTRACTION_READY only — not end-to-end materialization.",
      "Fixture contains synthetic demographics only; no clinical values invented.",
    ],
  };
}

export const csvUtf8Adapter: MhConnectorAdapter = {
  id: CSV_UTF8_ADAPTER_ID,
  version: CSV_UTF8_ADAPTER_VERSION,
  sourceKind: "CSV",
  capabilities: () => ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "ESTIMATE"],
  assess: (input) => defaultAssess({ id: CSV_UTF8_ADAPTER_ID, sourceKind: "CSV" }, input),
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
  health: () => defaultHealth({ id: CSV_UTF8_ADAPTER_ID, version: CSV_UTF8_ADAPTER_VERSION }, ["csv_utf8", "bom_ok"]),
};
