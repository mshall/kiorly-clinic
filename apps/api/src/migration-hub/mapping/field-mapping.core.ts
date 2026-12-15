/** TEMPORARY_FACADE (ADR-211): duplicate pure core retained for Nest until Hub package consume. Do not expand — land new logic in mshall/kiorly-migration-hub. */
/**
 * Deterministic synonym maps + confidence. AI stub never invents values.
 */

export type FieldSuggestion = {
  sourceField: string;
  targetField: string;
  confidence: number;
  method: "SYNONYM" | "EXACT" | "AI_STUB";
};

export type MappingSuggestResult = {
  suggestions: FieldSuggestion[];
  unmappedSource: string[];
  /** True when AI stub was invoked; it never fills values. */
  aiStubInvoked: boolean;
};

const SYNONYMS: ReadonlyMap<string, string> = new Map(
  Object.entries({
    pat_nm: "fullName",
    patient_name: "fullName",
    patientname: "fullName",
    full_name: "fullName",
    name: "fullName",
    dob: "dateOfBirth",
    date_of_birth: "dateOfBirth",
    birth_date: "dateOfBirth",
    birthdate: "dateOfBirth",
    phone: "phone",
    mobile: "phone",
    tel: "phone",
    cellphone: "phone",
    email: "email",
    e_mail: "email",
    gender: "sex",
    sex: "sex",
    national_id: "nationalId",
    nid: "nationalId",
    id_number: "nationalId",
    address: "addressLine1",
    addr: "addressLine1",
    city: "city",
    mrn: "medicalRecordNumber",
    medical_record_number: "medicalRecordNumber",
  }),
);

function normalize(field: string): string {
  return field.trim().toLowerCase().replace(/[\s\-]+/g, "_");
}

export function suggestFieldMappings(
  sourceFields: string[],
  targetFields: string[],
  opts?: { useAiStub?: boolean },
): MappingSuggestResult {
  const targets = new Set(targetFields);
  const usedTargets = new Set<string>();
  const suggestions: FieldSuggestion[] = [];
  const unmappedSource: string[] = [];
  let aiStubInvoked = false;

  for (const source of sourceFields) {
    const norm = normalize(source);
    let mapped: FieldSuggestion | null = null;

    if (targets.has(source) && !usedTargets.has(source)) {
      mapped = { sourceField: source, targetField: source, confidence: 1, method: "EXACT" };
    } else if (targets.has(norm) && !usedTargets.has(norm)) {
      mapped = { sourceField: source, targetField: norm, confidence: 0.98, method: "EXACT" };
    } else {
      const syn = SYNONYMS.get(norm);
      if (syn && targets.has(syn) && !usedTargets.has(syn)) {
        mapped = { sourceField: source, targetField: syn, confidence: 0.92, method: "SYNONYM" };
      }
    }

    if (mapped) {
      usedTargets.add(mapped.targetField);
      suggestions.push(mapped);
    } else {
      unmappedSource.push(source);
    }
  }

  if (opts?.useAiStub && unmappedSource.length > 0) {
    aiStubInvoked = true;
    // AI stub: acknowledge unmapped fields but never invent target values or mappings.
    for (const source of unmappedSource) {
      suggestions.push({
        sourceField: source,
        targetField: "",
        confidence: 0,
        method: "AI_STUB",
      });
    }
  }

  return { suggestions, unmappedSource, aiStubInvoked };
}

/** Apply only high-confidence deterministic mappings; never invent cell values. */
export function applyDeterministicMapping(
  row: Record<string, unknown>,
  suggestions: FieldSuggestion[],
  minConfidence = 0.9,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const s of suggestions) {
    if (s.method === "AI_STUB" || !s.targetField || s.confidence < minConfidence) continue;
    if (Object.prototype.hasOwnProperty.call(row, s.sourceField)) {
      out[s.targetField] = row[s.sourceField];
    }
  }
  return out;
}
