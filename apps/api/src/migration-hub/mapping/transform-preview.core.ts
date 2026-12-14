/**
 * Dry-run transform of normalized source rows → target shape.
 * Never invents PHI: empty/missing → explicit null + warning codes.
 */

import type { MappingEntry } from "./field-mapping-plan.core";

export type TransformWarningCode =
  | "MISSING_SOURCE"
  | "EMPTY_VALUE"
  | "UNMAPPED_TARGET"
  | "SOURCE_NOT_IN_ROW";

export type TransformWarning = {
  rowIndex: number;
  targetField: string;
  sourceColumn?: string;
  code: TransformWarningCode;
};

export type TransformPreviewResult = {
  /** Target-shaped rows; missing/empty mapped as null (never invented). */
  rows: Array<Record<string, unknown>>;
  warnings: TransformWarning[];
  rowCount: number;
};

function isEmpty(value: unknown): boolean {
  return value == null || value === "";
}

/**
 * Apply mapping entries to rows for preview only.
 * Does not invent values for unmapped or empty sources.
 */
export function previewTransform(
  sourceRows: Array<Record<string, unknown>>,
  mappings: MappingEntry[],
  opts?: {
    /** When set, every listed target appears on each output row (null if unmapped). */
    allTargetFields?: string[];
  },
): TransformPreviewResult {
  const warnings: TransformWarning[] = [];
  const targetFields =
    opts?.allTargetFields ??
    [...new Set(mappings.map((m) => m.targetField))];

  const mappedByTarget = new Map<string, string>();
  for (const m of mappings) {
    if (!mappedByTarget.has(m.targetField)) {
      mappedByTarget.set(m.targetField, m.sourceColumn);
    }
  }

  const rows: Array<Record<string, unknown>> = sourceRows.map((src, rowIndex) => {
    const out: Record<string, unknown> = {};
    for (const target of targetFields) {
      const sourceColumn = mappedByTarget.get(target);
      if (!sourceColumn) {
        out[target] = null;
        warnings.push({ rowIndex, targetField: target, code: "UNMAPPED_TARGET" });
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(src, sourceColumn)) {
        out[target] = null;
        warnings.push({
          rowIndex,
          targetField: target,
          sourceColumn,
          code: "SOURCE_NOT_IN_ROW",
        });
        continue;
      }
      const raw = src[sourceColumn];
      if (isEmpty(raw)) {
        out[target] = null;
        warnings.push({
          rowIndex,
          targetField: target,
          sourceColumn,
          code: raw === undefined ? "MISSING_SOURCE" : "EMPTY_VALUE",
        });
        continue;
      }
      // Pass-through only — never synthesize PHI, dosages, money, or IDs.
      out[target] = raw;
    }
    return out;
  });

  return { rows, warnings, rowCount: rows.length };
}

/** True when preview never filled a target without a source value. */
export function assertNoInventedValues(
  sourceRows: Array<Record<string, unknown>>,
  mappings: MappingEntry[],
  preview: TransformPreviewResult,
): void {
  const byTarget = new Map(mappings.map((m) => [m.targetField, m.sourceColumn]));
  preview.rows.forEach((out, i) => {
    const src = sourceRows[i] ?? {};
    for (const [target, value] of Object.entries(out)) {
      if (value == null) continue;
      const sourceColumn = byTarget.get(target);
      if (!sourceColumn) {
        throw new Error(`invented_value_without_mapping:${target}@${i}`);
      }
      if (src[sourceColumn] !== value) {
        throw new Error(`invented_or_mutated_value:${target}@${i}`);
      }
    }
  });
}
