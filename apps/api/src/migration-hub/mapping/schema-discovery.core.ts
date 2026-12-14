/**
 * Column profiling from sample rows. Pure; no PHI persistence.
 */

export type ColumnProfile = {
  name: string;
  nullCount: number;
  distinctCount: number;
  inferredType: "string" | "number" | "boolean" | "date" | "mixed" | "empty";
  sampleValues: string[];
};

export type SchemaDiscoveryResult = {
  rowCount: number;
  columns: ColumnProfile[];
};

function inferType(values: unknown[]): ColumnProfile["inferredType"] {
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
  if (kinds.size === 1) return [...kinds][0] as ColumnProfile["inferredType"];
  return "mixed";
}

export function profileSchema(rows: Array<Record<string, unknown>>, maxSamples = 5): SchemaDiscoveryResult {
  const names = new Set<string>();
  for (const row of rows) {
    for (const k of Object.keys(row)) names.add(k);
  }
  const columns: ColumnProfile[] = [...names].sort().map((name) => {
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
