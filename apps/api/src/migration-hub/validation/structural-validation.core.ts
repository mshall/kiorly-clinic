/**
 * Structural validation on synthetic / staged rows. Pure; no I/O.
 */

export type FieldSpec = {
  name: string;
  required?: boolean;
  type?: "string" | "number" | "boolean" | "date";
};

export type StructuralSchema = {
  entity: string;
  fields: FieldSpec[];
  /** Foreign key: field → referenced entity id set key. */
  referential?: Array<{ field: string; references: string }>;
};

export type StructuralIssue = {
  rowIndex: number;
  field?: string;
  code: "MISSING_REQUIRED" | "TYPE_MISMATCH" | "REFERENTIAL_BROKEN" | "UNKNOWN_FIELD";
  message: string;
};

export type StructuralValidationResult = {
  ok: boolean;
  issues: StructuralIssue[];
  rowsChecked: number;
};

function typeOk(value: unknown, type: FieldSpec["type"]): boolean {
  if (type == null || value == null || value === "") return true;
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "boolean":
      return typeof value === "boolean";
    case "date":
      return typeof value === "string" && !Number.isNaN(Date.parse(value));
    default:
      return true;
  }
}

export function validateStructuralRows(
  schema: StructuralSchema,
  rows: Array<Record<string, unknown>>,
  referentialSets: Record<string, ReadonlySet<string>> = {},
): StructuralValidationResult {
  const issues: StructuralIssue[] = [];
  const known = new Set(schema.fields.map((f) => f.name));

  rows.forEach((row, rowIndex) => {
    for (const key of Object.keys(row)) {
      if (!known.has(key)) {
        issues.push({ rowIndex, field: key, code: "UNKNOWN_FIELD", message: `unknown field ${key}` });
      }
    }
    for (const field of schema.fields) {
      const value = row[field.name];
      if (field.required && (value == null || value === "")) {
        issues.push({
          rowIndex,
          field: field.name,
          code: "MISSING_REQUIRED",
          message: `required field ${field.name} missing`,
        });
        continue;
      }
      if (value != null && value !== "" && !typeOk(value, field.type)) {
        issues.push({
          rowIndex,
          field: field.name,
          code: "TYPE_MISMATCH",
          message: `field ${field.name} expected ${field.type}`,
        });
      }
    }
    for (const ref of schema.referential ?? []) {
      const raw = row[ref.field];
      if (raw == null || raw === "") continue;
      const set = referentialSets[ref.references];
      if (!set || !set.has(String(raw))) {
        issues.push({
          rowIndex,
          field: ref.field,
          code: "REFERENTIAL_BROKEN",
          message: `${ref.field} does not reference known ${ref.references}`,
        });
      }
    }
  });

  return { ok: issues.length === 0, issues, rowsChecked: rows.length };
}
