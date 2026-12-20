/* Maps the responses this app is already authorized to read into the Health Twin snapshot (E51). The API stays the
   authority on tenant and patient access. No anatomy is inferred from codes or free text, so nothing is painted on the
   body: every record is listed, and structures read "Not assessed". */
import {
  SNAPSHOT_SCHEMA_VERSION,
  type CapabilityId,
  type CapabilityState,
  type PatientHealthSnapshot,
  type Provenance,
} from "@kiorly/health-twin/contracts";

export interface ClinicPatient {
  firstNameEn: string;
  lastNameEn: string;
  firstNameAr?: string | null;
  lastNameAr?: string | null;
  mrn: string;
  dob?: string | null;
  gender?: string | null;
}

export interface ClinicSummary {
  allergies: { code: string; otherComment?: string | null }[];
  activeProblems: { id: string; labelEn: string; labelAr?: string | null; icd10Code?: string | null; onsetDate?: string | null; createdAt: string }[];
  currentMedications: { drugName: string; dosage?: string | null; frequency?: string | null; encounterId: string; asOf: string }[];
  lastVitals: null | {
    at: string;
    heartRate?: number | null;
    spo2?: number | null;
    bpSystolic?: number | null;
    bpDiastolic?: number | null;
    temperature?: number | null;
    weightKg?: number | null;
    heightCm?: number | null;
  };
}

export interface ClinicTimelineItem {
  type: string;
  at: string;
  encounterId?: string;
  operationId?: string;
  documentId?: string;
  photoId?: string;
  description?: string | null;
  fileName?: string | null;
  caption?: string | null;
}

export interface ClinicSources {
  tenantId: string;
  patientId: string;
  patient: ClinicPatient;
  /** Absent when the request failed: the affected capabilities are reported as errors, never as empty. */
  summary?: ClinicSummary;
  timeline?: ClinicTimelineItem[];
  locale: "en" | "ar";
  now: string;
}

const TEXT = {
  en: { mrn: "MRN", dob: "Date of birth", gender: "Gender", allergies: "Allergies", VISIT: "Visit", OPERATION: "Operation", DOCUMENT: "Document", male: "Male", female: "Female", hr: "Heart rate", spo2: "Oxygen saturation", bp: "Blood pressure", temp: "Temperature", weight: "Weight", height: "Height" },
  ar: { mrn: "رقم الملف", dob: "تاريخ الميلاد", gender: "الجنس", allergies: "الحساسية", VISIT: "زيارة", OPERATION: "عملية", DOCUMENT: "مستند", male: "ذكر", female: "أنثى", hr: "معدل النبض", spo2: "تشبع الأكسجين", bp: "ضغط الدم", temp: "درجة الحرارة", weight: "الوزن", height: "الطول" },
};

export function clinicSnapshot(s: ClinicSources): PatientHealthSnapshot {
  const t = TEXT[s.locale];
  const ar = s.locale === "ar";
  const scoped = { tenantId: s.tenantId, patientId: s.patientId };
  const from = (recordType: string, recordId: string, effectiveAt: string, recordedAt = effectiveAt): Provenance => ({
    recordType,
    recordId,
    sourceSystem: "Kiorly Clinic",
    effectiveAt,
    recordedAt,
  });

  const v = s.summary?.lastVitals;
  const vitals = v
    ? (
        [
          [t.hr, v.heartRate, "bpm"],
          [t.spo2, v.spo2, "%"],
          [t.bp, v.bpSystolic != null && v.bpDiastolic != null ? `${v.bpSystolic}/${v.bpDiastolic}` : null, "mmHg"],
          [t.temp, v.temperature, "°C"],
          [t.weight, v.weightKg, "kg"],
          [t.height, v.heightCm, "cm"],
        ] as const
      ).flatMap(([label, value, unit], i) => (value == null ? [] : [{ ...scoped, ...from("vitals", `vitals-${i}`, v.at), label, value, unit }]))
    : [];

  const medications = (s.summary?.currentMedications ?? []).map((m, i) => ({
    ...scoped,
    ...from("medication", `${m.encounterId}-${i}`, m.asOf),
    label: m.drugName,
    value: [m.dosage, m.frequency].filter(Boolean).join(" · ") || "—",
  }));

  const findings = (s.summary?.activeProblems ?? []).map((p) => ({
    ...scoped,
    ...from("active-problem", p.id, p.onsetDate ?? p.createdAt, p.createdAt),
    title: (ar && p.labelAr) || p.labelEn,
    status: "attention" as const,
    ...(p.icd10Code ? { codes: [{ system: "icd-10", code: p.icd10Code }] } : {}),
  }));

  // Money and messaging entries are not clinical and are left out.
  const timeline = (s.timeline ?? []).flatMap((e, i) => {
    if (e.type !== "VISIT" && e.type !== "OPERATION" && e.type !== "DOCUMENT") return [];
    const detail = e.description || e.caption || e.fileName;
    const id = e.encounterId ?? e.operationId ?? e.documentId ?? e.photoId ?? `timeline-${i}`;
    return [{ ...scoped, ...from(e.type.toLowerCase(), id, e.at), kind: e.type.toLowerCase(), title: detail ? `${t[e.type]} · ${detail}` : t[e.type] }];
  });

  const state = (source: unknown, rows: number): CapabilityState => (source === undefined ? "error" : rows ? "ok" : "empty");
  const capabilities: Record<CapabilityId, CapabilityState> = {
    profile: "ok",
    vitals: state(s.summary, vitals.length),
    conditions: state(s.summary, findings.length),
    allergies: state(s.summary, s.summary?.allergies.length ?? 0),
    medications: state(s.summary, medications.length),
    timeline: state(s.timeline, timeline.length),
    labs: "unavailable",
    imaging: "unavailable",
    procedures: "unavailable",
    dental: "unavailable",
    nursing: "unavailable",
    appointments: "unavailable",
    "ai-explanations": "unavailable",
    "marketplace-actions": "unavailable",
  };

  const p = s.patient;
  const allergies = (s.summary?.allergies ?? []).map((a) => a.otherComment || a.code.replace(/_/g, " ").toLowerCase());
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    ...scoped,
    asOf: s.now,
    generatedAt: s.now,
    header: {
      displayName: ar && p.firstNameAr ? `${p.firstNameAr} ${p.lastNameAr ?? ""}`.trim() : `${p.firstNameEn} ${p.lastNameEn}`,
      fields: [
        { label: t.mrn, value: p.mrn },
        ...(p.dob ? [{ label: t.dob, value: p.dob.slice(0, 10).replace(/-/g, "\u2011") }] : []),
        ...(p.gender ? [{ label: t.gender, value: p.gender === "male" || p.gender === "female" ? t[p.gender] : p.gender }] : []),
        ...(allergies.length ? [{ label: t.allergies, value: allergies.join(", ") }] : []),
      ],
    },
    capabilities,
    observations: [...vitals, ...medications],
    findings,
    studies: [],
    timeline,
    links: [],
  };
}
