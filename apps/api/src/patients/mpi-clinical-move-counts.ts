import type { Prisma } from "@prisma/client";

export type MpiClinicalMoveCounts = {
  encounters: number;
  appointments: number;
  operations: number;
  documents: number;
  invoices: number;
};

export function mpiClinicalMovedTotal(counts: MpiClinicalMoveCounts): number {
  return counts.encounters + counts.appointments + counts.operations + counts.documents + counts.invoices;
}

export function mpiClinicalMoveCountsFromJson(raw: Prisma.JsonValue): MpiClinicalMoveCounts {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const n = (k: string) => (typeof o[k] === "number" && Number.isFinite(o[k]) ? (o[k] as number) : 0);
  return {
    encounters: n("encounters"),
    appointments: n("appointments"),
    operations: n("operations"),
    documents: n("documents"),
    invoices: n("invoices"),
  };
}
