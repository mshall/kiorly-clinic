import type { PatientRow } from "../fhir/fhir-r4.mapper";
export function buildAdtA04Message(patient: PatientRow): string {
  const ts = new Date().toISOString().replace(/[-:]/g, "").slice(0, 14);
  const dob = patient.dob ? patient.dob.toISOString().slice(0, 10).replace(/-/g, "") : "";
  return [`MSH|^~\\&|KIORLY|CLINIC|EXTERNAL|FACILITY|${ts}||ADT^A04|${patient.id}|P|2.5`, `EVN|A04|${ts}`, `PID|1||${patient.mrn}^^^KIORLY^MR||${patient.lastNameEn}^${patient.firstNameEn}||${dob}|${patient.gender}|||`].join("\r");
}
