/**
 * CLOSE-020 — Clinic (+ Nurse) standalone workflow adoption aggregates (privacy-preserving).
 */

export type ClinicAdoptionVertical = "CLINIC" | "NURSING";

export interface OrgWorkflowAgg {
  tenantId: string;
  vertical: ClinicAdoptionVertical;
  workflowsInWindow: number;
  firstAt: Date | null;
  lastAt: Date | null;
}

export function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function assembleClinicAdoptionSnapshot(input: {
  market: string;
  windowDays: number;
  rows: readonly OrgWorkflowAgg[];
  asOf?: Date;
}) {
  const asOf = input.asOf ?? new Date();
  const w = input.windowDays;
  return {
    schema: "kiorly.adoption-signals-snapshot.v1" as const,
    asOf: asOf.toISOString(),
    market: input.market.toUpperCase(),
    windowDays: w,
    guards: { aggregateCountsOnly: true, noPatientOrStaffIdentifiers: true },
    signals: input.rows
      .filter((r) => r.workflowsInWindow > 0 && r.firstAt)
      .map((r) => ({
        schema: "kiorly.adoption-signal.v1" as const,
        canonicalOrgId: r.tenantId,
        localOrgId: r.tenantId,
        vertical: r.vertical,
        workflowKind:
          r.vertical === "NURSING" ? ("NURSE_COMPLETED_VISIT" as const) : ("CLINIC_COMPLETED_VISIT" as const),
        firstWorkflowOn: r.firstAt ? utcDay(r.firstAt) : null,
        lastWorkflowOn: r.lastAt ? utcDay(r.lastAt) : null,
        workflowsInWindow: r.workflowsInWindow,
        windowDays: w,
      })),
  };
}