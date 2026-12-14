/**
 * Migration Center CSV scaffold (V5 P1). Pure, tenant-scoped, no I/O, no AI.
 * Preview / dry-run never mutate. Commit is idempotent on a stable row fingerprint.
 * Writes stay behind clinic.ops_depth_v4 (launch-locked OFF).
 */

import { parseAmountMinor, parseCsvRecordsDetailed } from "../import/csv-import.core";

export const V5_MIGRATION_RECOVERY_FLAG = "clinic.ops_depth_v4";

export type ImportMode = "PREVIEW" | "DRY_RUN" | "COMMIT";
export type ImportRowAction = "WOULD_CREATE" | "SKIP_EXISTING" | "SKIP_IN_FILE" | "REJECT";

export interface CsvParsedRow {
  line: number;
  cells: Record<string, string>;
  fingerprint: string;
  openingBalanceMinor?: number;
  /** Structural CSV defect (column count / quotation syntax); row is always rejected. */
  structuralError?: "COLUMN_COUNT_MISMATCH" | "MALFORMED_QUOTE";
}

export interface TenantImportState {
  tenantId: string;
  /** Fingerprints already committed for this tenant. */
  committed: ReadonlySet<string>;
}

export interface ImportPlanRow {
  line: number;
  fingerprint: string;
  action: ImportRowAction;
  reason?: string;
  openingBalanceMinor?: number;
}

export interface ImportPlan {
  tenantId: string;
  mode: ImportMode;
  headers: string[];
  rowsRead: number;
  rows: ImportPlanRow[];
  wouldCreate: number;
  skippedExisting: number;
  skippedInFile: number;
  rejected: number;
  totalOpeningBalanceMinor: number;
}

const REQUIRED = ["phone", "firstNameEn"] as const;

const HEADER_ALIASES: Record<string, string> = {
  mobile: "phone",
  name: "firstNameEn",
  openingbalance: "openingBalanceMinor",
  openingbalanceminor: "openingBalanceMinor",
  amountminor: "openingBalanceMinor",
};

function normalizeHeader(h: string): string {
  const key = h.trim().toLowerCase().replace(/\s+/g, "");
  return HEADER_ALIASES[key] ?? h.trim();
}

export function parseSyntheticCsv(text: string): { headers: string[]; rows: CsvParsedRow[]; hasMoneyColumn: boolean } {
  const records = parseCsvRecordsDetailed(text);
  if (records.length === 0) return { headers: [], rows: [], hasMoneyColumn: false };
  const rawHeaders = records[0]!.cells.map((h) => h.trim());
  const headers = rawHeaders.map((h) => normalizeHeader(h));
  const hasMoneyColumn = headers.some((h) => h === "openingBalanceMinor");
  const rows: CsvParsedRow[] = [];
  for (let i = 1; i < records.length; i++) {
    const rec = records[i]!;
    const cols = rec.cells;
    if (!rec.quoteError && cols.every((c) => c.trim() === "")) continue;
    const cells: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) cells[h] = (cols[idx] ?? "").trim();
    });
    const line = rec.line;
    const fp = fingerprint(cells);
    const structuralError = rec.quoteError
      ? "MALFORMED_QUOTE"
      : cols.length !== headers.length
        ? "COLUMN_COUNT_MISMATCH"
        : undefined;
    if (structuralError) {
      rows.push({ line, cells, fingerprint: fp, structuralError });
      continue;
    }
    if (hasMoneyColumn) {
      const parsed = parseAmountMinor(cells.openingBalanceMinor ?? "");
      if (parsed.kind === "ok") rows.push({ line, cells, fingerprint: fp, openingBalanceMinor: parsed.minor });
      else rows.push({ line, cells, fingerprint: fp });
    } else {
      rows.push({ line, cells, fingerprint: fp });
    }
  }
  return { headers: rawHeaders, rows, hasMoneyColumn };
}

/** Same person on reimport: phone + nationalId + given name, tenant-agnostic until scoped. */
export function fingerprint(cells: Record<string, string>): string {
  const phone = (cells.phone ?? cells.mobile ?? "").replace(/\D/g, "");
  const nid = (cells.nationalId ?? "").replace(/\s/g, "");
  const name = (cells.firstNameEn ?? cells.name ?? "").trim().toLowerCase();
  return `${phone}|${nid}|${name}`;
}

export function previewImport(tenantId: string, csv: string): ImportPlan {
  return planImport(tenantId, csv, { tenantId, committed: new Set() }, "PREVIEW");
}

export function dryRunImport(tenantId: string, csv: string, state: TenantImportState): ImportPlan {
  assertTenant(tenantId, state.tenantId);
  return planImport(tenantId, csv, state, "DRY_RUN");
}

export function commitImport(tenantId: string, csv: string, state: TenantImportState, flagEnabled: boolean): { plan: ImportPlan; next: TenantImportState } {
  assertTenant(tenantId, state.tenantId);
  if (!flagEnabled) throw Object.assign(new Error("FEATURE_DISABLED"), { code: "FEATURE_DISABLED", key: V5_MIGRATION_RECOVERY_FLAG });
  const plan = planImport(tenantId, csv, state, "COMMIT");
  const next = new Set(state.committed);
  for (const r of plan.rows) if (r.action === "WOULD_CREATE") next.add(r.fingerprint);
  return { plan, next: { tenantId, committed: next } };
}

function planImport(tenantId: string, csv: string, state: TenantImportState, mode: ImportMode): ImportPlan {
  const { headers, rows, hasMoneyColumn } = parseSyntheticCsv(csv);
  const seen = new Set<string>();
  const planned: ImportPlanRow[] = [];
  for (const row of rows) {
    if (row.structuralError) {
      planned.push({ line: row.line, fingerprint: row.fingerprint, action: "REJECT", reason: row.structuralError });
      continue;
    }
    if (hasMoneyColumn && row.openingBalanceMinor === undefined) {
      const parsed = parseAmountMinor(row.cells.openingBalanceMinor ?? "");
      const reason = parsed.kind === "missing" ? "OPENING_BALANCE_REQUIRED" : "INVALID_OPENING_BALANCE";
      planned.push({ line: row.line, fingerprint: row.fingerprint, action: "REJECT", reason });
      continue;
    }
    if (!row.cells.phone && !row.cells.mobile) {
      planned.push({ line: row.line, fingerprint: row.fingerprint, action: "REJECT", reason: "PHONE_REQUIRED" });
      continue;
    }
    if (REQUIRED.every((k) => !(row.cells[k] ?? "").trim()) && !(row.cells.name ?? "").trim()) {
      planned.push({ line: row.line, fingerprint: row.fingerprint, action: "REJECT", reason: "NAME_REQUIRED" });
      continue;
    }
    if (seen.has(row.fingerprint)) {
      planned.push({ line: row.line, fingerprint: row.fingerprint, action: "SKIP_IN_FILE", reason: "DUPLICATE_IN_FILE" });
      continue;
    }
    seen.add(row.fingerprint);
    if (state.committed.has(row.fingerprint)) {
      planned.push({
        line: row.line,
        fingerprint: row.fingerprint,
        action: "SKIP_EXISTING",
        reason: "IDEMPOTENT_REIMPORT",
        ...(row.openingBalanceMinor !== undefined ? { openingBalanceMinor: row.openingBalanceMinor } : {}),
      });
      continue;
    }
    planned.push({
      line: row.line,
      fingerprint: row.fingerprint,
      action: "WOULD_CREATE",
      ...(row.openingBalanceMinor !== undefined ? { openingBalanceMinor: row.openingBalanceMinor } : {}),
    });
  }
  const count = (a: ImportRowAction) => planned.filter((r) => r.action === a).length;
  const totalOpeningBalanceMinor = planned
    .filter((r) => r.action === "WOULD_CREATE" && r.openingBalanceMinor !== undefined)
    .reduce((s, r) => s + (r.openingBalanceMinor ?? 0), 0);
  return {
    tenantId,
    mode,
    headers,
    rowsRead: rows.length,
    rows: planned,
    wouldCreate: count("WOULD_CREATE"),
    skippedExisting: count("SKIP_EXISTING"),
    skippedInFile: count("SKIP_IN_FILE"),
    rejected: count("REJECT"),
    totalOpeningBalanceMinor,
  };
}

function assertTenant(a: string, b: string) {
  if (a !== b) throw Object.assign(new Error("TENANT_MISMATCH"), { code: "TENANT_MISMATCH" });
}

export function scopeToTenant<T extends { tenantId: string }>(tenantId: string, items: readonly T[]): T[] {
  return items.filter((i) => i.tenantId === tenantId);
}
