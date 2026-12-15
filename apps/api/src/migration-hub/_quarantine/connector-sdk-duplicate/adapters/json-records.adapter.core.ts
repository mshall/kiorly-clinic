/**
 * JSON records extract adapter — EXTRACTION_READY (fixture proven), not end-to-end.
 * Accepts a JSON array or `{ records: [...] }` / `{ rows: [...] }`. No clinical invention.
 */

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

export const JSON_RECORDS_ADAPTER_ID = "mh-json-records" as const;
export const JSON_RECORDS_ADAPTER_VERSION = "1.0.0" as const;

export const JSON_RECORDS_SYNTHETIC_FIXTURE_ROWS: MhSdkNormalizedRow[] = [
  { external_id: "DEMO-JSON-001", display_name: "Fixture Patient Alpha", phone: "01000000011" },
  { external_id: "DEMO-JSON-002", display_name: "Fixture Patient Beta", phone: "01000000012" },
];

export const JSON_RECORDS_FIXTURE_TEXT = JSON.stringify(
  {
    records: JSON_RECORDS_SYNTHETIC_FIXTURE_ROWS,
  },
  null,
  2,
);

function coerceRow(raw: unknown): MhSdkNormalizedRow | null {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: MhSdkNormalizedRow = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v == null) out[k] = null;
    else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
    else out[k] = String(v);
  }
  return Object.keys(out).length ? out : null;
}

function rowsFromPayload(payload?: string | Uint8Array): MhSdkNormalizedRow[] {
  if (payload == null) {
    return JSON_RECORDS_SYNTHETIC_FIXTURE_ROWS.map((r) => ({ ...r }));
  }
  const text = typeof payload === "string" ? payload : Buffer.from(payload).toString("utf8");
  const parsed = JSON.parse(text) as unknown;
  let list: unknown[] = [];
  if (Array.isArray(parsed)) list = parsed;
  else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.records)) list = obj.records;
    else if (Array.isArray(obj.rows)) list = obj.rows;
    else throw new Error("JSON_RECORDS_SHAPE_UNSUPPORTED");
  } else {
    throw new Error("JSON_RECORDS_SHAPE_UNSUPPORTED");
  }
  return list.map(coerceRow).filter((r): r is MhSdkNormalizedRow => r != null);
}

function extract(input?: MhSdkExtractSnapshotInput): MhSdkExtractSnapshotResult {
  const entity = input?.entity ?? "patients";
  const rows = rowsFromPayload(input?.payload);
  const manifest = buildExtractManifest({
    adapterId: JSON_RECORDS_ADAPTER_ID,
    entity,
    rows,
    sourceKind: "JSON",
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

export const jsonRecordsAdapter: MhConnectorAdapter = {
  id: JSON_RECORDS_ADAPTER_ID,
  version: JSON_RECORDS_ADAPTER_VERSION,
  sourceKind: "JSON",
  capabilities: () => ["SCHEMA_DISCOVERY", "READ_ONLY_EXTRACT", "MAPPING_TEMPLATE", "ESTIMATE"],
  assess: (input) => defaultAssess({ id: JSON_RECORDS_ADAPTER_ID, sourceKind: "JSON" }, input),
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
    defaultHealth({ id: JSON_RECORDS_ADAPTER_ID, version: JSON_RECORDS_ADAPTER_VERSION }, ["json_records"]),
};
