/** ADR-212 rule 3: read-only reconciliation of a closed day against the ledger as it stands now. Pure, no I/O. */
export type RecEntry = {
  id: string;
  appointmentId: string | null;
  category: string;
  currency: string;
  netMinor: number;
  status: string;
  createdAt: Date;
};

export type ClosedDayReconciliation = {
  closed: boolean;
  /** The ledger now differs from what the close recorded (late arrival, void, or edit). The closed record itself is never changed by this. */
  drift: boolean;
  /** Entries dated into the closed day but created after the close, per currency; these need a dated adjustment in the open period. */
  lateArrivals: { id: string; currency: string; netMinor: number; createdAt: string }[];
  lateTotalsMinorByCurrency: Record<string, number>;
  /** Same appointment, category, currency and amount more than once: candidates for a reversal adjustment (never auto-deleted). */
  duplicateCandidates: { appointmentId: string; category: string; currency: string; netMinor: number; entryIds: string[] }[];
  action: "NONE" | "POST_ADJUSTMENT" | "NOT_CLOSED";
};

export function reconcileClosedDay(input: {
  closedAt: Date | null;
  closedFingerprint: string | null;
  currentFingerprint: string;
  entries: readonly RecEntry[];
}): ClosedDayReconciliation {
  if (!input.closedAt || !input.closedFingerprint) {
    return { closed: false, drift: false, lateArrivals: [], lateTotalsMinorByCurrency: {}, duplicateCandidates: [], action: "NOT_CLOSED" };
  }
  const closedAt = input.closedAt.getTime();
  const late = input.entries.filter((e) => e.createdAt.getTime() > closedAt && e.status !== "VOID");
  const lateTotals: Record<string, number> = {};
  for (const e of late) lateTotals[e.currency] = (lateTotals[e.currency] ?? 0) + e.netMinor;
  const groups = new Map<string, RecEntry[]>();
  for (const e of input.entries) {
    if (!e.appointmentId || e.status === "VOID") continue;
    const k = JSON.stringify([e.appointmentId, e.category, e.currency, e.netMinor]);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const duplicateCandidates = [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ appointmentId: g[0].appointmentId!, category: g[0].category, currency: g[0].currency, netMinor: g[0].netMinor, entryIds: g.map((x) => x.id).sort() }));
  const drift = input.currentFingerprint !== input.closedFingerprint;
  return {
    closed: true,
    drift,
    lateArrivals: late.map((e) => ({ id: e.id, currency: e.currency, netMinor: e.netMinor, createdAt: e.createdAt.toISOString() })),
    lateTotalsMinorByCurrency: lateTotals,
    duplicateCandidates,
    action: drift || late.length || duplicateCandidates.length ? "POST_ADJUSTMENT" : "NONE",
  };
}
