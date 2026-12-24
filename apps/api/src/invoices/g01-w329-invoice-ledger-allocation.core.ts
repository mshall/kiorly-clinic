/**
 * G01 S05 / pay-finance: pure planning of invoice-line to revenue-ledger-entry references. Integer minor units only (1.00 = 100), no clock, no DB.
 *
 * One ledger entry is spread across the lines of the invoice(s) of its visit/operation in proportion to the line amounts (largest remainder, deterministic
 * tie-break by line order then id), so the shares add up to the entry to the cent. The reference table is append-only: a changed expectation is a signed
 * ADJUSTMENT row, never an update, and the current allocation of a (line, entry) pair is the SUM of its rows.
 */
export type AllocLine = { id: string; weightMinor: number; order: number };
export type ExistingPair = { sumMinor: number; count: number };
export type PlannedLinkRow = { invoiceLineId: string; revenueEntryId: string; allocatedMinor: number; source: "SYNC" | "ADJUSTMENT"; linkKey: string };

/** Share of `totalMinor` per line, or null when no line has a positive weight (nothing is invented). Sign follows the total (refunds are negative). */
export function allocateAcrossLines(totalMinor: number, lines: readonly AllocLine[]): Map<string, number> | null {
  const weighted = lines.filter((l) => l.weightMinor > 0).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  if (!weighted.length) return null;
  const sign = totalMinor < 0 ? -1n : 1n;
  const abs = (totalMinor < 0 ? -BigInt(totalMinor) : BigInt(totalMinor));
  const sumW = weighted.reduce((s, l) => s + BigInt(l.weightMinor), 0n);
  const parts = weighted.map((l) => {
    const num = abs * BigInt(l.weightMinor);
    return { id: l.id, floor: num / sumW, frac: num % sumW };
  });
  let rest = abs - parts.reduce((s, p) => s + p.floor, 0n);
  const byFraction = [...parts].sort((a, b) => (a.frac === b.frac ? 0 : a.frac > b.frac ? -1 : 1));
  for (const p of byFraction) {
    if (rest <= 0n) break;
    p.floor += 1n;
    rest -= 1n;
  }
  const out = new Map<string, number>();
  for (const l of lines) out.set(l.id, 0);
  for (const p of parts) out.set(p.id, Number(sign * p.floor));
  return out;
}

/** What a ledger entry contributes to the invoice side: collected rows only (POSTED and not a rejected transfer); receivables, voids and rejected transfers are zero. */
export function expectedEntryMinor(e: { status: string; netMinor: number; transferRejected: boolean }): number {
  return e.status === "POSTED" && !e.transferRejected ? e.netMinor : 0;
}

/** The rows to append for one entry so the per-line sums equal the expected allocation. Nothing planned when the books already agree (idempotent). */
export function plannedLinkRows(p: { entryId: string; expectedMinor: number; lines: readonly AllocLine[]; existing: ReadonlyMap<string, ExistingPair> }): PlannedLinkRow[] {
  const alloc = allocateAcrossLines(p.expectedMinor, p.lines);
  if (!alloc) return [];
  const rows: PlannedLinkRow[] = [];
  for (const l of [...p.lines].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))) {
    const want = alloc.get(l.id) ?? 0;
    const have = p.existing.get(l.id) ?? { sumMinor: 0, count: 0 };
    const delta = want - have.sumMinor;
    if (delta === 0) continue;
    rows.push({ invoiceLineId: l.id, revenueEntryId: p.entryId, allocatedMinor: delta, source: have.count === 0 ? "SYNC" : "ADJUSTMENT", linkKey: `${l.id}:${p.entryId}:${have.count}` });
  }
  return rows;
}
