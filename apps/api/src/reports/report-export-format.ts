/** RP-02 — dependency-free xlsx (SpreadsheetML) + minimal PDF for report exports. */

import { needsWinAnsiPath, winAnsiPdfLiteral } from "../billing-platform";

export type ExportRow =Record<string, string | number | boolean | null | undefined>;

export const REPORT_EXPORT_KEYS = [
  "profit-loss",
  "performance",
  "operations",
  "payments",
  "clinic-breakdown",
  "monthly-series",
  "patient-acquisition",
  "operation-acquisition",
  "encounter-acquisition",
] as const;

export type ReportExportKey = (typeof REPORT_EXPORT_KEYS)[number];

export function isReportExportKey(key: string): key is ReportExportKey {
  return (REPORT_EXPORT_KEYS as readonly string[]).includes(key);
}

/** Money-bearing report keys — require money visibility. */
export const MONEY_REPORT_KEYS: ReadonlySet<ReportExportKey> = new Set([
  "profit-loss",
  "performance",
  "payments",
  "clinic-breakdown",
  "monthly-series",
  "operations",
  "operation-acquisition",
  "encounter-acquisition",
]);

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function cellValue(v: string | number | boolean | null | undefined): string {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "true" : "false";
  return String(v);
}

/** SpreadsheetML 2003 XML — Excel and LibreOffice open as a workbook. */
export function buildSpreadsheetMl(sheetName: string, rows: ExportRow[]): Buffer {
  const headers = rows.length > 0 ? Object.keys(rows[0]!) : ["empty"];
  const headerCells = headers.map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join("");
  const body = rows
    .map((row) => {
      const cells = headers
        .map((h) => {
          const raw = row[h];
          if (typeof raw === "number" && Number.isFinite(raw)) {
            return `<Cell><Data ss:Type="Number">${raw}</Data></Cell>`;
          }
          return `<Cell><Data ss:Type="String">${escapeXml(cellValue(raw))}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("\n");
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 31))}">
  <Table>
   <Row>${headerCells}</Row>
   ${body}
  </Table>
 </Worksheet>
</Workbook>`;
  return Buffer.from(xml, "utf8");
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Maximum width (in code points) of one drawn text line before it wraps. */
const REPORT_PDF_LINE_CHARS = 110;
/** 9pt text with 12pt leading from y=770: 60 lines end at y=62, inside the 792pt page. */
const REPORT_PDF_MAX_LINES_PER_PAGE = 58;

/**
 * Split one rendered row (or other text) into lines no wider than `width` code points. Long values are
 * wrapped onto continuation lines instead of being cut, so a row's content is never silently lost.
 */
function wrapReportPdfLine(line: string, width = REPORT_PDF_LINE_CHARS): string[] {
  const chars = Array.from(line);
  if (chars.length <= width) return [line];
  const out: string[] = [];
  let start = 0;
  while (start < chars.length) {
    let end = Math.min(start + width, chars.length);
    if (end < chars.length) {
      // Prefer the last space in the window so field/word boundaries stay readable; hard-wrap when absent.
      for (let i = end; i > start + Math.floor(width / 2); i--) {
        if (chars[i - 1] === " ") {
          end = i;
          break;
        }
      }
    }
    out.push(chars.slice(start, end).join("").trimEnd());
    start = end;
    while (start < chars.length && chars[start] === " ") start++;
  }
  return out.length > 0 ? out : [""];
}

/**
 * Minimal multi-page PDF listing rows (title + key: value lines).
 *
 * Every row is drawn. `maxLines` is the number of rendered text lines per page (default 40); rows past
 * that continue on the next page, which repeats the title and shows "Page X of Y". A long row wraps onto
 * additional lines rather than being cut.
 */
export function buildReportPdf(title: string, rows: ExportRow[], maxLines = 40): Buffer {
  const headers = rows.length > 0 ? Object.keys(rows[0]!) : [];
  const bodyLines: string[] = [];
  for (const row of rows) {
    const line = headers.map((h) => `${h}=${cellValue(row[h])}`).join(" | ");
    bodyLines.push(...wrapReportPdfLine(line));
  }
  const requestedPerPage = Number.isFinite(maxLines) ? Math.floor(maxLines) : 40;
  const bodyPerPage = Math.max(1, Math.min(requestedPerPage, REPORT_PDF_MAX_LINES_PER_PAGE));

  // Slice rendered lines into pages. An empty report still renders one page carrying its title.
  const pageBodies: string[][] = [];
  for (let i = 0; i < bodyLines.length; i += bodyPerPage) {
    pageBodies.push(bodyLines.slice(i, i + bodyPerPage));
  }
  if (pageBodies.length === 0) pageBodies.push([]);
  const totalPages = pageBodies.length;
  const pageLines = pageBodies.map((body, index) => [title, `Page ${index + 1} of ${totalPages}`, ...body]);
  const allLines = pageLines.flat();

  const winAnsi = needsWinAnsiPath(allLines);
  const lit = (t: string): string => (winAnsi ? winAnsiPdfLiteral(Array.from(t, (c) => c.codePointAt(0)!)) : `(${escapePdfText(t)})`);

  // Object ids: 1 catalog, 2 pages tree, 3 font, then a (page, content stream) pair per page from id 4.
  const pageIds = pageLines.map((_, index) => 4 + index * 2);
  const pageObjects: string[] = [];
  for (let p = 0; p < pageLines.length; p++) {
    const pageId = pageIds[p]!;
    const contentId = pageId + 1;
    const contentParts = ["BT", "/F1 9 Tf", "40 770 Td"];
    const lines = pageLines[p]!;
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) contentParts.push("0 -12 Td");
      contentParts.push(`${lit(lines[i]!)} Tj`);
    }
    contentParts.push("ET");
    const stream = contentParts.join("\n");
    const streamLen = Buffer.byteLength(stream, "utf8");
    pageObjects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 3 0 R >> >> >>\nendobj\n`,
      `${contentId} 0 obj\n<< /Length ${streamLen} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
  }

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>\nendobj\n`,
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${winAnsi ? " /Encoding /WinAnsiEncoding" : ""} >>\nendobj\n`,
    ...pageObjects,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}

export function flattenObjectRows(prefix: string, data: unknown): ExportRow[] {
  if (data == null) return [{ section: prefix, value: "" }];
  if (Array.isArray(data)) {
    if (data.length === 0) return [{ section: prefix, value: "(empty)" }];
    if (typeof data[0] === "object" && data[0] != null) {
      return data.map((item, i) => {
        const row: ExportRow = { section: prefix, index: i + 1 };
        for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
          row[k] = v == null || typeof v === "object" ? JSON.stringify(v) : (v as string | number | boolean);
        }
        return row;
      });
    }
    return data.map((v, i) => ({ section: prefix, index: i + 1, value: cellValue(v as string | number) }));
  }
  if (typeof data === "object") {
    const row: ExportRow = { section: prefix };
    for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
      if (v != null && typeof v === "object") {
        row[k] = JSON.stringify(v);
      } else {
        row[k] = v as string | number | boolean | null;
      }
    }
    return [row];
  }
  return [{ section: prefix, value: cellValue(data as string | number) }];
}
