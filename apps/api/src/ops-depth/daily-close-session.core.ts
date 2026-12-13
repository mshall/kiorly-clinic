/**
 * Depth Master 12.2 (slice L → V4 wire): daily close is allowed only when the accountant export reconciles to the ledger
 * and the close figures have no blocking ledger problems. Reopen uses an explicit reason; retries with the same fingerprint are idempotent.
 */
import {
  buildDailyClose,
  closeDay,
  reconcileExport,
  reopenWithCorrection,
  type CloseRecord,
  type DailyClose,
  type ExportRow,
  type LedgerEntry,
  type Problem,
  type VisitFact,
} from "./daily-close.core";

export type CloseAttemptResult =
  | { ok: true; record: CloseRecord; idempotent: boolean }
  | { ok: false; code: "EXPORT_MISMATCH"; reconciliation: ReturnType<typeof reconcileExport> }
  | { ok: false; code: "LEDGER_PROBLEMS"; problems: Problem[] }
  | { ok: false; code: "REOPEN_REQUIRED"; message: string }
  | { ok: false; code: "REASON_REQUIRED"; message: string };

/** Rows for export are derived from the ledger when the caller does not supply them. */
export function ledgerToExportRows(ledger: readonly LedgerEntry[]): ExportRow[] {
  return ledger.map((e) => ({ entryId: e.id, type: e.type, amountMinor: e.amountMinor, branchId: e.branchId }));
}

export function attemptClose(params: {
  prev: CloseRecord | undefined;
  day: string;
  currency: string;
  ledger: readonly LedgerEntry[];
  exportRows: readonly ExportRow[];
  visits: readonly VisitFact[];
  splitTotals?: Record<string, number>;
  by: string;
  at: Date;
}): CloseAttemptResult {
  const close = buildDailyClose(params.day, params.currency, params.ledger, params.visits, params.splitTotals ?? {});
  const recon = reconcileExport(params.ledger, params.exportRows);
  if (!recon.ok) return { ok: false, code: "EXPORT_MISMATCH", reconciliation: recon };
  if (close.problems.length) return { ok: false, code: "LEDGER_PROBLEMS", problems: close.problems };
  try {
    const before = params.prev?.fingerprint;
    const record = closeDay(params.prev, close, params.by, params.at);
    return { ok: true, record, idempotent: before === close.fingerprint };
  } catch (e) {
    return { ok: false, code: "REOPEN_REQUIRED", message: e instanceof Error ? e.message : String(e) };
  }
}

export function reopenAndClose(params: {
  prev: CloseRecord;
  day: string;
  currency: string;
  ledger: readonly LedgerEntry[];
  exportRows: readonly ExportRow[];
  visits: readonly VisitFact[];
  splitTotals?: Record<string, number>;
  reason: string;
  by: string;
  at: Date;
}): CloseAttemptResult {
  if (!params.reason.trim()) return { ok: false, code: "REASON_REQUIRED", message: "REASON_REQUIRED" };
  const corrected = buildDailyClose(params.day, params.currency, params.ledger, params.visits, params.splitTotals ?? {});
  const recon = reconcileExport(params.ledger, params.exportRows);
  if (!recon.ok) return { ok: false, code: "EXPORT_MISMATCH", reconciliation: recon };
  if (corrected.problems.length) return { ok: false, code: "LEDGER_PROBLEMS", problems: corrected.problems };
  try {
    const record = reopenWithCorrection(params.prev, corrected, params.reason, params.by, params.at);
    return { ok: true, record, idempotent: record.fingerprint === params.prev.fingerprint };
  } catch (e) {
    return { ok: false, code: "REOPEN_REQUIRED", message: e instanceof Error ? e.message : String(e) };
  }
}