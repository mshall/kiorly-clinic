/**
 * Minimal RFC 4180 CSV parser for Migration Hub extract adapters (UTF-8 BOM, CRLF).
 * Self-contained — does not import onboarding modules.
 */

export type CsvGrid = string[][];

/** Strip UTF-8 BOM and parse CSV; auto-detects `;` when header has no commas. */
export function parseCsvUtf8(text: string): CsvGrid {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = !firstLine.includes(",") && firstLine.includes(";") ? ";" : ",";
  const rows: CsvGrid = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function gridToObjects(grid: CsvGrid): Array<Record<string, string>> {
  if (grid.length === 0) return [];
  const headers = grid[0].map((h) => h.trim());
  const out: Array<Record<string, string>> = [];
  for (let i = 1; i < grid.length; i++) {
    const row = grid[i];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      obj[h] = (row[idx] ?? "").trim();
    });
    if (Object.values(obj).some((v) => v !== "")) out.push(obj);
  }
  return out;
}
