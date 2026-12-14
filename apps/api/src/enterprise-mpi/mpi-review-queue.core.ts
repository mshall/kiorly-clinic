export type MpiReviewQueueItem =
  | { kind: "DUPLICATE_CLUSTER"; reason: string; matchKey: string; patientIds: string[]; safeToAutoMerge: boolean; priority: "HIGH" | "MEDIUM" }
  | { kind: "IMPORT_REVIEW"; pendingRows: number; jobIds: string[]; priority: "MEDIUM" }
  | { kind: "INTAKE_FLAGGED"; auditId: string; resourceId: string; action: string; createdAt: string; priority: "LOW" | "MEDIUM" };

export function mpiReviewQueueSummary(items: readonly MpiReviewQueueItem[]) {
  const byKind = { DUPLICATE_CLUSTER: 0, IMPORT_REVIEW: 0, INTAKE_FLAGGED: 0 };
  for (const i of items) byKind[i.kind] += 1;
  return { total: items.length, byKind, unsafeDuplicateClusters: items.filter((i) => i.kind === "DUPLICATE_CLUSTER" && !i.safeToAutoMerge).length };
}
