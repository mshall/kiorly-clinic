/**
 * Tenant-scoped CSV import preview / dry-run helpers (pure, no I/O).
 * V6 P0: RFC4180-style parse, strict money, side-effect-free preview.
 */

export type AmountParseKind = "ok" | "missing" | "invalid" | "negative_disallowed";

export type ParsedAmount =
  | { kind: "ok"; minor: number }
  | { kind: "missing" }
  | { kind: "invalid"; raw: string }
  | { kind: "negative_disallowed"; raw: string };

export type ImportRow = {
  sourceId: string;
  name: string;
  /** Present only when amount parsed successfully (including legitimate zero). */
  amountMinor?: number;
  amountError?: Exclude<AmountParseKind, "ok">;
  amountRaw?: string;
  line: number;
};

export type ImportRowError = {
  row: number;
  column: string;
  category: "REQUIRED" | "INVALID_AMOUNT" | "MISSING_AMOUNT" | "FORMULA" | "NEGATIVE_AMOUNT";
  message: string;
  suggestion: string;
  rawValue: string;
};

export type ImportReport = {
  accepted: ImportRow[];
  duplicates: string[];
  invalid: string[];
  errors: ImportRowError[];
  totalMinor: number;
};

const FORMULA_RE = /^[=+\-@]/;

/** Arabic-Indic (Eastern Arabic) digits → ASCII. */
const ARABIC_INDIC: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

export function normalizeDigits(raw: string): string {
  return [...raw].map((ch) => ARABIC_INDIC[ch] ?? ch).join("");
}

/**
 * Parse minor currency units from an import cell.
 * Never coerces invalid or missing values to zero.
 */
export function parseAmountMinor(
  raw: string | undefined | null,
  opts: { allowNegative?: boolean } = {},
): ParsedAmount {
  if (raw == null) return { kind: "missing" };
  const trimmed = normalizeDigits(String(raw)).trim();
  if (trimmed === "") return { kind: "missing" };

  // Reject major-unit decimals / thousands ambiguity in minor-unit column.
  if (/[.,]/.test(trimmed) && !/^-?\d+$/.test(trimmed)) {
    return { kind: "invalid", raw: trimmed };
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return { kind: "invalid", raw: trimmed };
  }

  let n: number;
  try {
    n = Number(trimmed);
  } catch {
    return { kind: "invalid", raw: trimmed };
  }
  if (!Number.isSafeInteger(n)) {
    return { kind: "invalid", raw: trimmed };
  }
  if (n < 0 && !opts.allowNegative) {
    return { kind: "negative_disallowed", raw: trimmed };
  }
  return { kind: "ok", minor: n };
}

/** RFC4180-style CSV line split (quoted commas, escaped quotes). */
export function splitCsvLine(line: string): string[] {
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

/**
 * Parse opening-balance style CSV: sourceId,name,amountMinor
 * Supports UTF-8 BOM, quoted fields, Arabic names, newlines inside quotes.
 */
export function parseCsv(text: string): ImportRow[] {
  const rows = parseCsvRecords(text);
  if (rows.length === 0) return [];
  const header = rows[0]!.map((h) => h.trim().toLowerCase());
  const iSource = header.indexOf("sourceid") >= 0 ? header.indexOf("sourceid") : 0;
  const iName = header.indexOf("name") >= 0 ? header.indexOf("name") : 1;
  const iAmount = header.indexOf("amountminor") >= 0 ? header.indexOf("amountminor") : 2;

  const out: ImportRow[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r]!;
    if (cols.every((c) => c.trim() === "")) continue;
    const sourceId = (cols[iSource] ?? "").trim();
    const name = (cols[iName] ?? "").trim();
    const amountRaw = cols[iAmount];
    const parsed = parseAmountMinor(amountRaw);
    const line = r + 1;
    if (parsed.kind === "ok") {
      out.push({ sourceId, name, amountMinor: parsed.minor, line });
    } else {
      out.push({
        sourceId,
        name,
        amountError: parsed.kind,
        amountRaw: parsed.kind === "missing" ? "" : parsed.raw,
        line,
      });
    }
  }
  return out;
}

/** Full-document CSV parse with quoted newlines. */
export function parseCsvRecords(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (q) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') {
      q = true;
    } else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || (ch === "\r" && src[i + 1] === "\n")) {
      if (ch === "\r") i++;
      row.push(cur);
      records.push(row);
      row = [];
      cur = "";
    } else if (ch === "\r") {
      row.push(cur);
      records.push(row);
      row = [];
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    records.push(row);
  }
  return records.filter((r) => !(r.length === 1 && r[0] === ""));
}

/**
 * Preview must be side-effect free: never mutate caller-owned existingSourceIds.
 */
export function preview(rows: ImportRow[], existingSourceIds: ReadonlySet<string>): ImportReport {
  const known = new Set(existingSourceIds);
  const accepted: ImportRow[] = [];
  const duplicates: string[] = [];
  const invalid: string[] = [];
  const errors: ImportRowError[] = [];

  for (const r of rows) {
    if (!r.sourceId) {
      invalid.push("(blank)");
      errors.push({
        row: r.line,
        column: "sourceId",
        category: "REQUIRED",
        message: "Source identifier is required.",
        suggestion: "Provide a stable sourceId from the exporting system.",
        rawValue: "",
      });
      continue;
    }
    if (FORMULA_RE.test(r.name)) {
      invalid.push(r.sourceId);
      errors.push({
        row: r.line,
        column: "name",
        category: "FORMULA",
        message: "Name looks like a spreadsheet formula.",
        suggestion: "Export values only; strip leading = + - @.",
        rawValue: r.name,
      });
      continue;
    }
    if (r.amountError === "missing") {
      invalid.push(r.sourceId);
      errors.push({
        row: r.line,
        column: "amountMinor",
        category: "MISSING_AMOUNT",
        message: "Amount is required.",
        suggestion: "Provide amount in minor currency units (integer).",
        rawValue: r.amountRaw ?? "",
      });
      continue;
    }
    if (r.amountError === "invalid") {
      invalid.push(r.sourceId);
      errors.push({
        row: r.line,
        column: "amountMinor",
        category: "INVALID_AMOUNT",
        message: "Amount is not a valid integer minor-unit value.",
        suggestion: "Use digits only (e.g. 50000). Do not leave blank or use words.",
        rawValue: r.amountRaw ?? "",
      });
      continue;
    }
    if (r.amountError === "negative_disallowed") {
      invalid.push(r.sourceId);
      errors.push({
        row: r.line,
        column: "amountMinor",
        category: "NEGATIVE_AMOUNT",
        message: "Negative amounts are not allowed for this import.",
        suggestion: "Use a non-negative minor-unit integer.",
        rawValue: r.amountRaw ?? "",
      });
      continue;
    }
    if (r.amountMinor === undefined || !Number.isInteger(r.amountMinor) || r.amountMinor < 0) {
      invalid.push(r.sourceId);
      errors.push({
        row: r.line,
        column: "amountMinor",
        category: "INVALID_AMOUNT",
        message: "Amount is not a valid non-negative integer.",
        suggestion: "Provide amount in minor currency units.",
        rawValue: String(r.amountMinor ?? ""),
      });
      continue;
    }
    if (known.has(r.sourceId)) {
      duplicates.push(r.sourceId);
      continue;
    }
    accepted.push(r);
    known.add(r.sourceId);
  }

  return {
    accepted,
    duplicates,
    invalid,
    errors,
    totalMinor: accepted.reduce((s, row) => s + (row.amountMinor ?? 0), 0),
  };
}

export function dryRunEqualsCommit(a: ImportReport, b: ImportReport): boolean {
  return (
    JSON.stringify({
      accepted: a.accepted,
      duplicates: a.duplicates,
      invalid: a.invalid,
      totalMinor: a.totalMinor,
    }) ===
    JSON.stringify({
      accepted: b.accepted,
      duplicates: b.duplicates,
      invalid: b.invalid,
      totalMinor: b.totalMinor,
    })
  );
}
