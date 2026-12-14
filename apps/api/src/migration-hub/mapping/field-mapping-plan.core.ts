/**
 * Field mapping plans: required targets, aliases, conflicts, critical blockers.
 * Pure core — fixtures use DEMO-* ids only; never invent PHI.
 */

import { suggestFieldMappings } from "./field-mapping.core";

export type CriticalFieldKind = "CLINICAL" | "FINANCIAL" | "IDENTITY";

export type TargetFieldSpec = {
  name: string;
  required?: boolean;
  /** Unmapped critical fields block plan validation. */
  criticalKind?: CriticalFieldKind;
  /** Accepted source column aliases (normalized). */
  aliases?: string[];
};

export type MappingEntry = {
  sourceColumn: string;
  targetField: string;
};

export type FieldMappingPlan = {
  /** Fixture/demo plans must use DEMO-* ids. */
  id: string;
  entity: string;
  mappings: MappingEntry[];
};

export type MappingConflict = {
  targetField: string;
  sourceColumns: string[];
};

export type MappingPlanValidation = {
  ok: boolean;
  blockers: string[];
  warnings: string[];
  conflicts: MappingConflict[];
  unmappedRequired: string[];
  unmappedCritical: Array<{ field: string; kind: CriticalFieldKind }>;
  unusedSourceColumns: string[];
};

function normalizeColumn(name: string): string {
  return name.trim().toLowerCase().replace(/[\s\-]+/g, "_");
}

function assertDemoSafeId(id: string): void {
  if (!id.startsWith("DEMO-")) {
    throw new Error("mapping_plan_id_must_be_demo_prefixed");
  }
}

/**
 * Build a draft plan from source columns + target specs using aliases then synonym suggest.
 * Does not invent cell values — only column→field bindings.
 */
export function buildFieldMappingPlan(input: {
  id: string;
  entity: string;
  sourceColumns: string[];
  targetFields: TargetFieldSpec[];
}): FieldMappingPlan {
  assertDemoSafeId(input.id);
  const mappings: MappingEntry[] = [];
  const usedTargets = new Set<string>();
  const usedSources = new Set<string>();

  for (const target of input.targetFields) {
    const aliasSet = new Set((target.aliases ?? []).map(normalizeColumn));
    aliasSet.add(normalizeColumn(target.name));
    const hit = input.sourceColumns.find((col) => {
      if (usedSources.has(col)) return false;
      return aliasSet.has(normalizeColumn(col));
    });
    if (hit) {
      mappings.push({ sourceColumn: hit, targetField: target.name });
      usedTargets.add(target.name);
      usedSources.add(hit);
    }
  }

  const remainingSource = input.sourceColumns.filter((c) => !usedSources.has(c));
  const remainingTargets = input.targetFields.map((t) => t.name).filter((n) => !usedTargets.has(n));
  if (remainingSource.length > 0 && remainingTargets.length > 0) {
    const suggested = suggestFieldMappings(remainingSource, remainingTargets);
    for (const s of suggested.suggestions) {
      if (!s.targetField || s.method === "AI_STUB" || s.confidence < 0.9) continue;
      if (usedTargets.has(s.targetField) || usedSources.has(s.sourceField)) continue;
      mappings.push({ sourceColumn: s.sourceField, targetField: s.targetField });
      usedTargets.add(s.targetField);
      usedSources.add(s.sourceField);
    }
  }

  return { id: input.id, entity: input.entity, mappings };
}

/** Detect two+ sources mapped to the same target. */
export function detectMappingConflicts(mappings: MappingEntry[]): MappingConflict[] {
  const byTarget = new Map<string, string[]>();
  for (const m of mappings) {
    const list = byTarget.get(m.targetField) ?? [];
    list.push(m.sourceColumn);
    byTarget.set(m.targetField, list);
  }
  const conflicts: MappingConflict[] = [];
  for (const [targetField, sourceColumns] of byTarget) {
    const unique = [...new Set(sourceColumns)];
    if (unique.length > 1) conflicts.push({ targetField, sourceColumns: unique });
  }
  return conflicts;
}

/**
 * Validate plan: required coverage, critical unmapped → blockers, conflicts → blockers.
 */
export function validateFieldMappingPlan(
  plan: FieldMappingPlan,
  targetFields: TargetFieldSpec[],
  sourceColumns: string[],
): MappingPlanValidation {
  assertDemoSafeId(plan.id);
  const blockers: string[] = [];
  const warnings: string[] = [];
  const mappedTargets = new Set(plan.mappings.map((m) => m.targetField));
  const mappedSources = new Set(plan.mappings.map((m) => m.sourceColumn));

  const conflicts = detectMappingConflicts(plan.mappings);
  for (const c of conflicts) {
    blockers.push(`conflict:${c.targetField}:${c.sourceColumns.join(",")}`);
  }

  const unmappedRequired: string[] = [];
  const unmappedCritical: Array<{ field: string; kind: CriticalFieldKind }> = [];

  for (const t of targetFields) {
    if (mappedTargets.has(t.name)) continue;
    if (t.required) unmappedRequired.push(t.name);
    if (t.criticalKind) unmappedCritical.push({ field: t.name, kind: t.criticalKind });
  }

  for (const f of unmappedRequired) blockers.push(`unmapped_required:${f}`);
  for (const c of unmappedCritical) blockers.push(`unmapped_critical_${c.kind.toLowerCase()}:${c.field}`);

  const unusedSourceColumns = sourceColumns.filter((c) => !mappedSources.has(c));
  for (const col of unusedSourceColumns) warnings.push(`unused_source:${col}`);

  const unknownTargets = plan.mappings
    .map((m) => m.targetField)
    .filter((name) => !targetFields.some((t) => t.name === name));
  for (const name of unknownTargets) blockers.push(`unknown_target:${name}`);

  const unknownSources = plan.mappings
    .map((m) => m.sourceColumn)
    .filter((name) => !sourceColumns.includes(name));
  for (const name of unknownSources) blockers.push(`unknown_source:${name}`);

  return {
    ok: blockers.length === 0,
    blockers,
    warnings,
    conflicts,
    unmappedRequired,
    unmappedCritical,
    unusedSourceColumns,
  };
}

/** Default patient-like critical specs for clinic demos (no PHI). */
export const DEMO_PATIENT_TARGET_FIELDS: readonly TargetFieldSpec[] = [
  { name: "fullName", required: true, criticalKind: "IDENTITY", aliases: ["pat_nm", "patient_name", "name"] },
  { name: "dateOfBirth", required: true, criticalKind: "IDENTITY", aliases: ["dob", "birth_date"] },
  { name: "phone", required: true, criticalKind: "IDENTITY", aliases: ["mobile", "tel"] },
  { name: "nationalId", required: false, criticalKind: "IDENTITY", aliases: ["nid", "id_number"] },
  { name: "allergyNote", required: false, criticalKind: "CLINICAL", aliases: ["allergy", "allergies"] },
  { name: "diagnosisCode", required: false, criticalKind: "CLINICAL", aliases: ["dx", "icd"] },
  { name: "invoiceTotalMinor", required: false, criticalKind: "FINANCIAL", aliases: ["invoice_total", "amount"] },
  { name: "paymentTotalMinor", required: false, criticalKind: "FINANCIAL", aliases: ["payment_total", "paid"] },
  { name: "email", required: false, aliases: ["e_mail"] },
  { name: "city", required: false },
] as const;
