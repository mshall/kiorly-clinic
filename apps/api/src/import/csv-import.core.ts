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
  /** Set when the record is structurally unsafe (column count / quotation syntax). Never accepted. */
  structuralError?: CsvStructuralError;
};

export type CsvStructuralError = {
  kind: "COLUMN_COUNT" | "MALFORMED_QUOTE";
  message: string;
  /** Raw record text (best effort) for operator feedback. */
  raw: string;
};

export type CsvRecord = {
  cells: string[];
  /** 1-based physical line where the record starts. */
  line: number;
  /** Raw source text of the record. */
  raw: string;
  quoteError?: string;
};

export type ImportRowError = {
  row: number;
  column: string;
  category:
    | "REQUIRED"
    | "INVALID_AMOUNT"
    | "MISSING_AMOUNT"
    | "FORMULA"
    | "NEGATIVE_AMOUNT"
    | "COLUMN_COUNT"
    | "MALFORMED_QUOTE";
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
 *
 * Structural safety (R05–R07): every data record must have exactly as many columns as the
 * header (extra columns are never silently dropped — e.g. `1,A,500,000` is a 4-column row
 * in a 3-column schema, not amount 500), and quotation syntax is validated strictly
 * (`3,B,500"` is rejected, not accepted as 500).
 */
export function parseCsv(text: string): ImportRow[] {
  const records = parseCsvRecordsDetailed(text);
  if (records.length === 0) return [];
  const header = records[0]!.cells.map((h) => h.trim().toLowerCase());
  const iSource = header.indexOf("sourceid");
  const iName = header.indexOf("name");
  const iAmount = header.indexOf("amountminor");
  // No positional fallback: person,city,fee must never be treated as sourceId/name/amountMinor.
  if (iSource < 0 || iName < 0 || iAmount < 0) {
    throw Object.assign(
      new Error(
        `CSV_HEADER_REQUIRED: expected columns sourceId,name,amountMinor (found: ${header.join(",") || "(empty)"})`,
      ),
      { code: "CSV_HEADER_REQUIRED", header },
    );
  }
  const expectedColumns = header.length;

  const out: ImportRow[] = [];
  for (let r = 1; r < records.length; r++) {
    const rec = records[r]!;
    const cols = rec.cells;
    const line = rec.line;
    const sourceId = (cols[iSource] ?? "").trim();
    const name = (cols[iName] ?? "").trim();

    if (rec.quoteError) {
      out.push({
        sourceId,
        name,
        line,
        structuralError: { kind: "MALFORMED_QUOTE", message: rec.quoteError, raw: rec.raw },
      });
      continue;
    }
    if (cols.every((c) => c.trim() === "")) continue;
    if (cols.length !== expectedColumns) {
      out.push({
        sourceId,
        name,
        line,
        structuralError: {
          kind: "COLUMN_COUNT",
          message: `Expected ${expectedColumns} columns but found ${cols.length}.`,
          raw: rec.raw,
        },
      });
      continue;
    }
    const amountRaw = cols[iAmount];
    const parsed = parseAmountMinor(amountRaw);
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

/**
 * Strict RFC4180-style record parser with quote validation and physical line tracking.
 * A quote may only open a field (first char) and must be closed before the next delimiter
 * or record end; a bare quote inside an unquoted field, text after a closing quote, or an
 * unterminated quoted field marks the record with `quoteError`.
 */
export function parseCsvRecordsDetailed(text: string): CsvRecord[] {
  const src = text.replace(/^\uFEFF/, "");
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let cur = "";
  /** none: unquoted field; quoted: inside quotes; closed: after closing quote awaiting delimiter. */
  let state: "plain" | "quoted" | "closed" = "plain";
  let fieldStart = true;
  let quoteError: string | undefined;
  let physicalLine = 1;
  let recLine = 1;
  let recStart = 0;

  const endRecord = (endIdx: number) => {
    cells.push(cur);
    const raw = src.slice(recStart, endIdx);
    if (state === "quoted" && !quoteError) quoteError = "Unterminated quoted field.";
    records.push({ cells, line: recLine, raw, ...(quoteError ? { quoteError } : {}) });
    cells = [];
    cur = "";
    state = "plain";
    fieldStart = true;
    quoteError = undefined;
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (state === "quoted") {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        state = "closed";
      } else {
        if (ch === "\n") physicalLine++;
        cur += ch;
      }
      continue;
    }
    if (ch === "," ) {
      cells.push(cur);
      cur = "";
      state = "plain";
      fieldStart = true;
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      const endIdx = i;
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRecord(endIdx);
      physicalLine++;
      recLine = physicalLine;
      recStart = i + 1;
      continue;
    }
    if (ch === '"') {
      if (state === "plain" && fieldStart && cur === "") {
        state = "quoted";
        fieldStart = false;
      } else if (state === "closed") {
        quoteError ??= "Unexpected quote after closing quote.";
        cur += ch;
      } else {
        quoteError ??= "Unexpected quote inside unquoted field.";
        cur += ch;
      }
      continue;
    }
    if (state === "closed") {
      quoteError ??= "Unexpected characters after closing quote.";
    }
    fieldStart = false;
    cur += ch;
  }
  if (recStart < src.length || cur.length > 0 || cells.length > 0 || state === "quoted") {
    endRecord(src.length);
  }
  return records.filter((r) => !(r.cells.length === 1 && r.cells[0] === "" && !r.quoteError));
}

/** Full-document CSV parse with quoted newlines (lenient cell view; use parseCsvRecordsDetailed for validation). */
export function parseCsvRecords(text: string): string[][] {
  return parseCsvRecordsDetailed(text).map((r) => r.cells);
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
    if (r.structuralError) {
      invalid.push(r.sourceId || `(line ${r.line})`);
      const isQuote = r.structuralError.kind === "MALFORMED_QUOTE";
      errors.push({
        row: r.line,
        column: isQuote ? "(row)" : "(columns)",
        category: isQuote ? "MALFORMED_QUOTE" : "COLUMN_COUNT",
        message: r.structuralError.message,
        suggestion: isQuote
          ? 'Fix quotation: wrap fields containing commas/quotes in double quotes and escape inner quotes as "".'
          : "Quote any field containing a comma and ensure every row has the same columns as the header.",
        rawValue: r.structuralError.raw,
      });
      continue;
    }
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
    if (!r.name) {
      invalid.push(r.sourceId);
      errors.push({
        row: r.line,
        column: "name",
        category: "REQUIRED",
        message: "Name is required.",
        suggestion: "Provide the account / patient name.",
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
