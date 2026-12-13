/**
 * Migration Center CSV scaffold (V5 P1). Pure, tenant-scoped, no I/O, no AI.
 * Preview / dry-run never mutate. Commit is idempotent on a stable row fingerprint.
 * Writes stay behind clinic.ops_depth_v4 (launch-locked OFF).
 */

export const V5_MIGRATION_RECOVERY_FLAG = "clinic.ops_depth_v4";

export type ImportMode = "PREVIEW" | "DRY_RUN" | "COMMIT";
export type ImportRowAction = "WOULD_CREATE" | "SKIP_EXISTING" | "SKIP_IN_FILE" | "REJECT";

export interface CsvParsedRow {
  line: number;
  cells: Record<string, string>;
  fingerprint: string;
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
}

const REQUIRED = ["phone", "firstNameEn"] as const;

export function parseSyntheticCsv(text: string): { headers: string[]; rows: CsvParsedRow[] } {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = splitCsvLine(lines[0]!);
  const rows: CsvParsedRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]!);
    const cells: Record<string, string> = {};
    headers.forEach((h, idx) => {
      cells[h] = (cols[idx] ?? "").trim();
    });
    rows.push({ line: i + 1, cells, fingerprint: fingerprint(cells) });
  }
  return { headers, rows };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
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
  const { headers, rows } = parseSyntheticCsv(csv);
  const seen = new Set<string>();
  const planned: ImportPlanRow[] = [];
  for (const row of rows) {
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
      planned.push({ line: row.line, fingerprint: row.fingerprint, action: "SKIP_EXISTING", reason: "IDEMPOTENT_REIMPORT" });
      continue;
    }
    planned.push({ line: row.line, fingerprint: row.fingerprint, action: "WOULD_CREATE" });
  }
  const count = (a: ImportRowAction) => planned.filter((r) => r.action === a).length;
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
  };
}

function assertTenant(a: string, b: string) {
  if (a !== b) throw Object.assign(new Error("TENANT_MISMATCH"), { code: "TENANT_MISMATCH" });
}

export function scopeToTenant<T extends { tenantId: string }>(tenantId: string, items: readonly T[]): T[] {
  return items.filter((i) => i.tenantId === tenantId);
}
