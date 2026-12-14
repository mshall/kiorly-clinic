export function toModalityWorklistItem(input: { referralId: string; patientMrn: string; patientName: string; modality: string; procedureDescription: string; scheduledAt: string; accessionNumber: string }) {
  return { maturity: "ADAPTER_DESIGNED" as const, patientID: input.patientMrn, patientName: input.patientName, accessionNumber: input.accessionNumber, scheduledProcedureStepSequence: [{ modality: input.modality, scheduledProcedureStepDescription: input.procedureDescription }] };
}
