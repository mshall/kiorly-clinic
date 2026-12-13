/**
 * Tenant-scoped CSV import preview / dry-run / idempotent reimport (synthetic, no I/O).
 */
export type ImportRow = { sourceId: string; name: string; amountMinor: number };
export type ImportReport = {
  accepted: ImportRow[];
  duplicates: string[];
  invalid: string[];
  totalMinor: number;
};

const FORMULA_RE = /^[=+\-@]/;

export function parseCsv(text: string): ImportRow[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1)
    .map((line) => {
      const [sourceId, name, amount] = line.split(",").map((s) => s.trim());
      return { sourceId: sourceId ?? "", name: name ?? "", amountMinor: Number(amount) || 0 };
    });
}

export function preview(rows: ImportRow[], existingSourceIds: Set<string>): ImportReport {
  const accepted: ImportRow[] = [];
  const duplicates: string[] = [];
  const invalid: string[] = [];
  for (const r of rows) {
    if (!r.sourceId || FORMULA_RE.test(r.name) || !Number.isInteger(r.amountMinor) || r.amountMinor < 0) {
      invalid.push(r.sourceId || "(blank)");
      continue;
    }
    if (existingSourceIds.has(r.sourceId)) {
      duplicates.push(r.sourceId);
      continue;
    }
    accepted.push(r);
    existingSourceIds.add(r.sourceId);
  }
  return { accepted, duplicates, invalid, totalMinor: accepted.reduce((s, r) => s + r.amountMinor, 0) };
}

export function dryRunEqualsCommit(a: ImportReport, b: ImportReport): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
