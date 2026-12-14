/**
 * P2.38 — purpose-limited family delegation (administrative access control).
 */

export type DataType = "BOOKING" | "RESULTS" | "INVOICES" | "PRIVATE_NOTES";

export type Delegation = {
  id: string;
  patientId: string;
  delegateUserId: string;
  purposes: readonly DataType[];
  expiresAtMs: number;
  revokedAtMs: number | null;
};

export function isDelegationActive(d: Delegation, nowMs: number): boolean {
  if (d.revokedAtMs != null && d.revokedAtMs <= nowMs) return false;
  if (d.expiresAtMs <= nowMs) return false;
  return true;
}

export function canAccess(
  d: Delegation | null,
  dataType: DataType,
  nowMs: number,
): { ok: true } | { ok: false; code: "NO_DELEGATION" | "EXPIRED" | "REVOKED" | "PURPOSE_DENIED" } {
  if (!d) return { ok: false, code: "NO_DELEGATION" };
  if (d.revokedAtMs != null && d.revokedAtMs <= nowMs) return { ok: false, code: "REVOKED" };
  if (d.expiresAtMs <= nowMs) return { ok: false, code: "EXPIRED" };
  if (!d.purposes.includes(dataType)) return { ok: false, code: "PURPOSE_DENIED" };
  // Private notes never granted via family scope in this policy.
  if (dataType === "PRIVATE_NOTES") return { ok: false, code: "PURPOSE_DENIED" };
  return { ok: true };
}

export function revoke(d: Delegation, atMs: number): Delegation {
  return { ...d, revokedAtMs: atMs };
}
