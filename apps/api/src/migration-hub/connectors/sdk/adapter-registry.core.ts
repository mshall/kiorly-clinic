/**
 * Registered EXTRACTION_READY file adapters for conformance.
 */

import { csvUtf8Adapter } from "../adapters/csv-utf8.adapter.core";
import { jsonRecordsAdapter } from "../adapters/json-records.adapter.core";
import { xlsxBasicAdapter } from "../adapters/xlsx-basic.adapter.core";
import type { MhConnectorAdapter } from "./connector-sdk.core";

/** Adapters that must pass the conformance kit (capabilities + extractSnapshot on fixtures). */
export const MH_REGISTERED_EXTRACT_ADAPTERS: readonly MhConnectorAdapter[] = [
  csvUtf8Adapter,
  xlsxBasicAdapter,
  jsonRecordsAdapter,
];

export function getRegisteredExtractAdapter(id: string): MhConnectorAdapter | undefined {
  return MH_REGISTERED_EXTRACT_ADAPTERS.find((a) => a.id === id);
}

export function listRegisteredExtractAdapters(): MhConnectorAdapter[] {
  return [...MH_REGISTERED_EXTRACT_ADAPTERS];
}
