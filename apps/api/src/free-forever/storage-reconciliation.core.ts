/**
 * S02: read-only storage reconciliation.
 *
 * Tenant.storageBytesUsed is a gauge maintained by upload/delete paths. This module derives the
 * expected bytes from the document tables (the `sources`) and compares them with the gauge.
 * Arithmetic is done in bigint so large totals stay exact; the service maps the result to plain
 * numbers for its response.
 */

export type StorageReconciliationSourceInput = {
  key: string;
  rows: number;
  bytes: bigint | number;
};

export type StorageReconciliationInput = {
  recordedBytes: bigint | number;
  sources: readonly StorageReconciliationSourceInput[];
};

export type StorageReconciliationSource = {
  key: string;
  rows: number;
  bytes: bigint;
};

export type StorageReconciliationResult = {
  recordedBytes: bigint;
  expectedBytes: bigint;
  difference: bigint;
  sources: StorageReconciliationSource[];
  ok: boolean;
};

export type StorageReconciliationSourceNumbers = {
  key: string;
  rows: number;
  bytes: number;
};

export type StorageReconciliationNumbers = {
  recordedBytes: number;
  expectedBytes: number;
  difference: number;
  sources: StorageReconciliationSourceNumbers[];
  ok: boolean;
};

function toBigIntBytes(value: bigint | number, label: string): bigint {
  if (typeof value === "bigint") return value;
  if (!Number.isFinite(value) || !Number.isInteger(value)) {
    throw new RangeError(`${label} must be a finite integer number of bytes`);
  }
  return BigInt(value);
}

/** difference = recordedBytes - expectedBytes; ok only when the gauge equals the source total. */
export function reconcileStorage(input: StorageReconciliationInput): StorageReconciliationResult {
  const recordedBytes = toBigIntBytes(input.recordedBytes, "recordedBytes");
  const sources: StorageReconciliationSource[] = input.sources.map((source) => ({
    key: source.key,
    rows: source.rows,
    bytes: toBigIntBytes(source.bytes, `source "${source.key}" bytes`),
  }));
  const expectedBytes = sources.reduce((sum, source) => sum + source.bytes, 0n);
  const difference = recordedBytes - expectedBytes;
  return { recordedBytes, expectedBytes, difference, sources, ok: difference === 0n };
}

/** Same shape as reconcileStorage, with every byte value as a plain number (service surface). */
export function reconciliationToNumbers(result: StorageReconciliationResult): StorageReconciliationNumbers {
  return {
    recordedBytes: Number(result.recordedBytes),
    expectedBytes: Number(result.expectedBytes),
    difference: Number(result.difference),
    sources: result.sources.map((source) => ({ key: source.key, rows: source.rows, bytes: Number(source.bytes) })),
    ok: result.ok,
  };
}
