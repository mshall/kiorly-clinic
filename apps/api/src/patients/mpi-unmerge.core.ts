import { mpiClinicalMovedTotal, type MpiClinicalMoveCounts } from "./mpi-clinical-move-counts";

export function mpiUnmergeEligibility(counts: MpiClinicalMoveCounts, unmergedAt: Date | null): {
  eligible: boolean;
  code?: "ALREADY_UNMERGED" | "CLINICAL_ROWS_MOVED";
} {
  if (unmergedAt) return { eligible: false, code: "ALREADY_UNMERGED" };
  if (mpiClinicalMovedTotal(counts) > 0) return { eligible: false, code: "CLINICAL_ROWS_MOVED" };
  return { eligible: true };
}
