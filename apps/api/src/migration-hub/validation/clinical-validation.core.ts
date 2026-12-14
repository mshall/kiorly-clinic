/**
 * Clinical row validation. Quarantines low-confidence rows; never invents dosages.
 */

export type ClinicalRow = {
  id: string;
  patientRef?: string | null;
  medicationName?: string | null;
  dosage?: string | null;
  /** Mapping / extraction confidence 0–1. */
  confidence: number;
  /** When true, dosage was not present in source. */
  dosageAbsentInSource?: boolean;
};

export type ClinicalValidationResult = {
  accepted: ClinicalRow[];
  quarantined: Array<ClinicalRow & { reason: string }>;
  criticalFailures: number;
  inventedDosageRejected: boolean;
};

const DEFAULT_MIN_CONFIDENCE = 0.85;

export function validateClinicalRows(
  rows: ClinicalRow[],
  opts?: { minConfidence?: number; inventMissingDosages?: boolean },
): ClinicalValidationResult {
  const minConfidence = opts?.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
  const accepted: ClinicalRow[] = [];
  const quarantined: Array<ClinicalRow & { reason: string }> = [];
  let criticalFailures = 0;
  let inventedDosageRejected = false;

  if (opts?.inventMissingDosages) {
    return {
      accepted: [],
      quarantined: rows.map((r) => ({ ...r, reason: "dosage_invention_prohibited" })),
      criticalFailures: rows.length || 1,
      inventedDosageRejected: true,
    };
  }

  for (const row of rows) {
    if (row.dosageAbsentInSource && row.dosage != null && row.dosage !== "") {
      inventedDosageRejected = true;
      criticalFailures += 1;
      quarantined.push({ ...row, reason: "dosage_invented_from_absence" });
      continue;
    }
    if (!(row.confidence >= 0 && row.confidence <= 1) || !Number.isFinite(row.confidence)) {
      criticalFailures += 1;
      quarantined.push({ ...row, reason: "invalid_confidence" });
      continue;
    }
    if (row.confidence < minConfidence) {
      quarantined.push({ ...row, reason: "low_confidence" });
      continue;
    }
    if (!row.patientRef) {
      criticalFailures += 1;
      quarantined.push({ ...row, reason: "missing_patient_ref" });
      continue;
    }
    accepted.push(row);
  }

  return { accepted, quarantined, criticalFailures, inventedDosageRejected };
}
