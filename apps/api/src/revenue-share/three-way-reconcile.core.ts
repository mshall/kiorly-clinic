/**
 * S05-R056 three-way reconciliation core: practitioner statement lines, invoice lines and ledger (revenue) entries are matched by a shared line reference
 * and compared in integer minor units. Pure and dependency-free (no clock, no DB), so it can be fixture-tested against hand-calculated figures.
 *
 * "Reconciled" means: the same set of references in all three sources, equal amounts per reference, equal counts and equal totals, and no
 * unexplained difference. Anything else is returned as an explicit difference (never silently netted off).
 */
export type ReconSource = "statement" | "invoice" | "ledger";
export type ReconLine = { ref: string; minor: number };
export type ThreeWayInput = Record<ReconSource, readonly ReconLine[]>;

export type ReconIssue = "MISSING_IN_STATEMENT" | "MISSING_IN_INVOICE" | "MISSING_IN_LEDGER" | "AMOUNT_MISMATCH" | "DUPLICATE_REF";

export type ReconDifference = {
  ref: string;
  statementMinor: number | null;
  invoiceMinor: number | null;
  ledgerMinor: number | null;
  issues: ReconIssue[];
};

export type ThreeWayResult = {
  counts: Record<ReconSource, number>;
  totalsMinor: Record<ReconSource, number>;
  /** invoice minus ledger, statement minus ledger: both zero when the books agree. */
  netDifferenceMinor: { invoiceVsLedger: number; statementVsLedger: number };
  differences: ReconDifference[];
  reconciled: boolean;
};

/** Convert a decimal amount (as stored: two decimals) to integer minor units without float drift. */
export const toMinor = (amount: number): number => Math.round(amount * 100);

const SOURCES: ReconSource[] = ["statement", "invoice", "ledger"];
const MISSING: Record<ReconSource, ReconIssue> = { statement: "MISSING_IN_STATEMENT", invoice: "MISSING_IN_INVOICE", ledger: "MISSING_IN_LEDGER" };

export function reconcileThreeWay(input: ThreeWayInput): ThreeWayResult {
  const sums = new Map<string, Partial<Record<ReconSource, number>>>();
  const dup = new Set<string>();
  const counts = { statement: 0, invoice: 0, ledger: 0 } as Record<ReconSource, number>;
  const totalsMinor = { statement: 0, invoice: 0, ledger: 0 } as Record<ReconSource, number>;
  for (const s of SOURCES) {
    for (const l of input[s]) {
      const row = sums.get(l.ref) ?? {};
      if (row[s] !== undefined) dup.add(l.ref);
      row[s] = (row[s] ?? 0) + l.minor;
      sums.set(l.ref, row);
      counts[s] += 1;
      totalsMinor[s] += l.minor;
    }
  }
  const differences: ReconDifference[] = [];
  for (const [ref, row] of [...sums.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const issues: ReconIssue[] = [];
    for (const s of SOURCES) if (row[s] === undefined) issues.push(MISSING[s]);
    const present = SOURCES.map((s) => row[s]).filter((v): v is number => v !== undefined);
    if (present.length > 1 && new Set(present).size > 1) issues.push("AMOUNT_MISMATCH");
    if (dup.has(ref)) issues.push("DUPLICATE_REF");
    if (issues.length) differences.push({ ref, statementMinor: row.statement ?? null, invoiceMinor: row.invoice ?? null, ledgerMinor: row.ledger ?? null, issues });
  }
  const netDifferenceMinor = { invoiceVsLedger: totalsMinor.invoice - totalsMinor.ledger, statementVsLedger: totalsMinor.statement - totalsMinor.ledger };
  const sameCounts = counts.statement === counts.invoice && counts.invoice === counts.ledger;
  const reconciled = differences.length === 0 && sameCounts && netDifferenceMinor.invoiceVsLedger === 0 && netDifferenceMinor.statementVsLedger === 0;
  return { counts, totalsMinor, netDifferenceMinor, differences, reconciled };
}
