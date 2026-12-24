/**
 * G01 S05/S15: pure helpers for the invoice <-> ledger <-> statement reconcile on real data. Integer minor units, no clock, no DB.
 * The three-way matching itself is `three-way-reconcile.core.ts` (PR 569); this file only decides what a difference MEANS and what an invoice's
 * collection state is, so an owner sees "expected vs collected" and never a silent net-off.
 */
export type CollectionState = "NOT_BILLED" | "UNPAID" | "PARTIAL" | "PAID" | "OVERPAID";

/** Expected (invoice) vs collected (ledger references): outstanding never goes negative, an excess is reported as such. */
export function collectionState(totalMinor: number, collectedMinor: number): { totalMinor: number; collectedMinor: number; outstandingMinor: number; excessMinor: number; state: CollectionState } {
  const outstandingMinor = Math.max(totalMinor - Math.max(collectedMinor, 0), 0);
  const excessMinor = Math.max(collectedMinor - totalMinor, 0);
  let state: CollectionState;
  if (totalMinor <= 0) state = collectedMinor > 0 ? "OVERPAID" : "NOT_BILLED";
  else if (collectedMinor <= 0) state = "UNPAID";
  else if (collectedMinor < totalMinor) state = "PARTIAL";
  else if (collectedMinor === totalMinor) state = "PAID";
  else state = "OVERPAID";
  return { totalMinor, collectedMinor, outstandingMinor, excessMinor, state };
}

export type UnlinkedReason =
  /** The ledger row is not tied to a visit or operation (for example a deposit or a package sale): no invoice can exist for it. */
  | "NO_VISIT_REFERENCE"
  /** The visit or operation has no invoice: the invoice side is legitimately empty until one is issued. */
  | "VISIT_HAS_NO_INVOICE"
  /** An invoice exists but no reference row yet: run the sync (a derived-data gap, not a money difference). */
  | "NOT_LINKED_YET";

export function classifyUnlinked(e: { hasVisitReference: boolean; invoiceCountForVisit: number }): UnlinkedReason {
  if (!e.hasVisitReference) return "NO_VISIT_REFERENCE";
  return e.invoiceCountForVisit === 0 ? "VISIT_HAS_NO_INVOICE" : "NOT_LINKED_YET";
}
