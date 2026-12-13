/**
 * What a clinic still owes or is owed when it stops being connected to the Kiorly marketplace (Depth Master 07/T11). Pure: no I/O.
 * Disconnecting never deletes records and never settles money by itself: the clinic keeps working standalone, and everything below stays open
 * until it is closed by the normal flow. This only lists it, with counts (never patient names) and the exports that already exist.
 */
export interface DisconnectFacts {
  /** Upcoming appointments booked through the marketplace (SCHEDULED or CONFIRMED, starting now or later). */
  upcomingMarketplaceAppointments: number;
  /** Commission charges Kiorly has not finished with: PENDING, CONFIRMED or DISPUTED. */
  openCommissionCharges: number;
  /** Deposits collected through Kiorly Pay and still held for the clinic. */
  heldKiorlyPayDeposits: number;
  /** Listings that are visible or waiting for review (LIVE, PAUSED, PENDING_VERIFICATION). */
  listingsToWithdraw: number;
}
export type ObligationKey = "upcoming_appointments" | "commission_charges" | "held_deposits" | "listings";
export interface Obligation { key: ObligationKey; count: number; action: string }
export interface DisconnectSummary {
  obligations: Obligation[];
  /** True when nothing is open: the clinic can disconnect with nothing left behind. */
  clean: boolean;
  /** Existing exports, by route; the clinic's own records are never removed by disconnecting. */
  exports: Array<{ key: string; route: string; roles: string }>;
  recordsKept: true;
}
export const DISCONNECT_EXPORTS: DisconnectSummary["exports"] = [
  { key: "commission_statement", route: "GET /billing/kiorex-commissions/statement/:period/export.csv", roles: "billing" },
  { key: "commission_views", route: "GET /billing/kiorex-commissions/export/:view.csv", roles: "billing" },
  { key: "organisation_backup", route: "GET /admin/org-backup (admin only)", roles: "admin" },
];
export function summariseDisconnect(f: DisconnectFacts): DisconnectSummary {
  const o: Obligation[] = [
    { key: "upcoming_appointments", count: f.upcomingMarketplaceAppointments, action: "keep_or_reschedule" },
    { key: "commission_charges", count: f.openCommissionCharges, action: "settle_or_dispute" },
    { key: "held_deposits", count: f.heldKiorlyPayDeposits, action: "apply_or_release" },
    { key: "listings", count: f.listingsToWithdraw, action: "pause_or_withdraw" },
  ].map((x) => ({ ...x, count: Math.max(0, Math.trunc(x.count)) } as Obligation)).filter((x) => x.count > 0);
  return { obligations: o, clean: o.length === 0, exports: DISCONNECT_EXPORTS, recordsKept: true };
}

/** The open-obligations list as a CSV the clinic can keep: counts and next actions only, no patient data. */
export function disconnectSummaryCsv(s: DisconnectSummary, at: Date): string {
  const cell = (v: string | number) => { const t = String(v); return /^[=+\-@\t\r]/.test(t) || /[",\n]/.test(t) ? `"${(/^[=+\-@\t\r]/.test(t) ? "'" : "") + t.replace(/"/g, '""')}"` : t; };
  const rows: Array<Array<string | number>> = [["generated_at", "obligation", "open_count", "next_action"]];
  if (s.obligations.length === 0) rows.push([at.toISOString(), "none", 0, "nothing_open"]);
  for (const o of s.obligations) rows.push([at.toISOString(), o.key, o.count, o.action]);
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
