/* Record locations the API authorized (E51). Only these paint a structure: this file adds nothing of its own.
   Types only from the engine, so it is tested where the private package is not installed. */
import type { AnatomyRef, ClinicalAnatomyLink, ClinicalFindingView, PatientHealthSnapshot } from "@kiorly/health-twin/contracts";

export interface TwinMark {
  confirmationId?: string;
  recordType: string;
  recordId: string;
  sourceSystem: string;
  effectiveAt: string;
  recordedAt: string;
  title: string;
  titleAr?: string;
  status: "attention" | "historical" | "not_assessed";
  anatomy: { anatomyId?: string; system?: string; code?: string; confirmedBy: "source-code" | "clinician" }[];
}

export interface TwinMarks {
  tenantId: string;
  patientId: string;
  asOf: string;
  canConfirm: boolean;
  marks: TwinMark[];
}

/** A response for another patient or organization (a late request after a switch) is never used. */
export const marksFor = (response: TwinMarks | undefined, tenantId: string, patientId: string) =>
  response && response.tenantId === tenantId && response.patientId === patientId ? response : undefined;

/** Adds the authorized locations to the snapshot. Only structures the loaded model really has are linked. */
export function applyMarks(snapshot: PatientHealthSnapshot, marks: TwinMark[], known: ReadonlySet<string>, locale: "en" | "ar"): PatientHealthSnapshot {
  const scoped = { tenantId: snapshot.tenantId, patientId: snapshot.patientId };
  const findings: ClinicalFindingView[] = snapshot.findings.map((f) => ({ ...f }));
  const links: ClinicalAnatomyLink[] = [...snapshot.links];
  for (const mark of marks) {
    for (const ref of mark.anatomy) {
      if (!ref.anatomyId || !known.has(ref.anatomyId)) continue;
      const anatomy = { anatomyId: ref.anatomyId, confirmedBy: ref.confirmedBy };
      let finding = findings.find((f) => f.recordType === mark.recordType && f.recordId === mark.recordId);
      if (!finding) {
        finding = {
          ...scoped,
          recordType: mark.recordType,
          recordId: mark.recordId,
          sourceSystem: mark.sourceSystem,
          effectiveAt: mark.effectiveAt,
          recordedAt: mark.recordedAt,
          title: (locale === "ar" && mark.titleAr) || mark.title,
          status: mark.status,
        };
        findings.push(finding);
      }
      finding.anatomy = [...(finding.anatomy ?? []), anatomy];
      links.push({
        ...scoped,
        anatomyId: ref.anatomyId,
        sourceRecordType: mark.recordType,
        sourceRecordId: mark.recordId,
        level: "structure",
        status: mark.status,
        effectiveAt: mark.effectiveAt,
        recordedAt: mark.recordedAt,
        mapping: { method: ref.confirmedBy },
        consentScope: "conditions:read",
      });
    }
  }
  return { ...snapshot, findings, links };
}

/** The same marks in the shape specialty modules read (0.3.0 `clinical`). */
export function clinicalMarks(response: TwinMarks, locale: "en" | "ar") {
  const { tenantId, patientId, asOf } = response;
  return {
    tenantId,
    patientId,
    asOf,
    records: response.marks.map((m) => ({
      tenantId,
      patientId,
      recordType: m.recordType,
      recordId: m.recordId,
      sourceSystem: m.sourceSystem,
      effectiveAt: m.effectiveAt,
      recordedAt: m.recordedAt,
      title: (locale === "ar" && m.titleAr) || m.title,
      status: m.status,
      anatomy: m.anatomy.flatMap((a): AnatomyRef[] => {
        if (a.anatomyId) return [{ anatomyId: a.anatomyId, confirmedBy: a.confirmedBy }];
        return a.system && a.code ? [{ system: a.system, code: a.code, confirmedBy: a.confirmedBy }] : [];
      }),
    })),
  };
}

/** "record" only when something from this patient's record is actually painted. */
export const viewMode = (snapshot: PatientHealthSnapshot): "reference" | "record" => (snapshot.links.length ? "record" : "reference");

export const MODE_TEXT = {
  en: {
    reference: "Reference anatomy. No record is marked on the body.",
    record: "Patient records shown on reference anatomy. This is not a scan of the patient's body.",
  },
  ar: {
    reference: "تشريح مرجعي. لا يوجد أي سجل محدد على الجسم.",
    record: "سجلات المريض معروضة على تشريح مرجعي. هذه ليست صورة لجسم المريض.",
  },
};
