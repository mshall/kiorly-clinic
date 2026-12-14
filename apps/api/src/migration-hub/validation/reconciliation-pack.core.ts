/**
 * Reconciliation pack statuses: DRAFT vs VERIFIED.
 * VERIFIED requires checksum + row counts + reviewerUserId; blocked by open criticals.
 * Pure core — no I/O; fixtures use DEMO-* ids.
 */

export type ReconciliationPackStatus = "DRAFT" | "VERIFIED";

export type ReconciliationRowCounts = {
  source: number;
  target: number;
  matched: number;
  unmatchedSource: number;
  unmatchedTarget: number;
};

export type ReconciliationPack = {
  id: string;
  status: ReconciliationPackStatus;
  checksum: string | null;
  rowCounts: ReconciliationRowCounts | null;
  reviewerUserId: string | null;
  criticalFailuresOpen: number;
  createdAtIso: string;
  verifiedAtIso: string | null;
};

export type VerifyReconciliationResult = {
  ok: boolean;
  blockers: string[];
  pack: ReconciliationPack;
};

function assertDemoSafeId(id: string): void {
  if (!id.startsWith("DEMO-")) {
    throw new Error("reconciliation_pack_id_must_be_demo_prefixed");
  }
}

export function createDraftReconciliationPack(input: {
  id: string;
  checksum?: string | null;
  rowCounts?: ReconciliationRowCounts | null;
  criticalFailuresOpen?: number;
  createdAtIso?: string;
}): ReconciliationPack {
  assertDemoSafeId(input.id);
  return {
    id: input.id,
    status: "DRAFT",
    checksum: input.checksum ?? null,
    rowCounts: input.rowCounts ?? null,
    reviewerUserId: null,
    criticalFailuresOpen: Math.max(0, Math.trunc(input.criticalFailuresOpen ?? 0)),
    createdAtIso: input.createdAtIso ?? new Date(0).toISOString(),
    verifiedAtIso: null,
  };
}

/** Preconditions for promoting DRAFT → VERIFIED. */
export function evaluateVerifyReconciliationPack(
  pack: ReconciliationPack,
  opts: { reviewerUserId: string; verifiedAtIso?: string },
): VerifyReconciliationResult {
  const blockers: string[] = [];

  if (pack.status === "VERIFIED") {
    blockers.push("already_verified");
  }
  if (!pack.checksum || !String(pack.checksum).trim()) {
    blockers.push("checksum_required");
  }
  if (!pack.rowCounts) {
    blockers.push("row_counts_required");
  } else {
    const rc = pack.rowCounts;
    for (const key of ["source", "target", "matched", "unmatchedSource", "unmatchedTarget"] as const) {
      if (!Number.isFinite(rc[key]) || rc[key] < 0) {
        blockers.push(`row_counts_invalid:${key}`);
      }
    }
  }
  if (!opts.reviewerUserId || !String(opts.reviewerUserId).trim()) {
    blockers.push("reviewer_user_id_required");
  }
  if (pack.criticalFailuresOpen > 0) {
    blockers.push(`open_critical_failures:${pack.criticalFailuresOpen}`);
  }

  if (blockers.length > 0) {
    return { ok: false, blockers, pack };
  }

  const verified: ReconciliationPack = {
    ...pack,
    status: "VERIFIED",
    reviewerUserId: opts.reviewerUserId.trim(),
    verifiedAtIso: opts.verifiedAtIso ?? new Date(0).toISOString(),
  };
  return { ok: true, blockers: [], pack: verified };
}

/**
 * Promote to VERIFIED or throw with joined blockers.
 * Caller JSON alone must remain DRAFT — only this path yields VERIFIED.
 */
export function promoteReconciliationPackToVerified(
  pack: ReconciliationPack,
  opts: { reviewerUserId: string; verifiedAtIso?: string },
): ReconciliationPack {
  const result = evaluateVerifyReconciliationPack(pack, opts);
  if (!result.ok) {
    throw new Error(`reconciliation_verify_blocked:${result.blockers.join(",")}`);
  }
  return result.pack;
}

export function isVerifiedReconciliationEvidence(pack: ReconciliationPack): boolean {
  return (
    pack.status === "VERIFIED" &&
    !!pack.checksum &&
    !!pack.rowCounts &&
    !!pack.reviewerUserId &&
    pack.criticalFailuresOpen === 0
  );
}
