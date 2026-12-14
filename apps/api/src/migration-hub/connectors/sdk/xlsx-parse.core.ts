/**
 * Minimal XLSX (OOXML) first-sheet parser using existing `fflate` dependency.
 * Shared strings + inline strings + numeric cells only. No formula evaluation.
 */

import { strFromU8, unzipSync } from "fflate";
import type { CsvGrid } from "./csv-parse.core";

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

function textRuns(xml: string): string {
  let out = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += decodeXml(m[1]);
  return out;
}

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** First worksheet of an .xlsx workbook as a string grid. */
export function parseXlsxBasic(buf: Uint8Array): CsvGrid {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(buf);
  } catch {
    throw new Error("INVALID_XLSX");
  }
  const shared: string[] = [];
  const sst = files["xl/sharedStrings.xml"];
  if (sst) {
    for (const m of strFromU8(sst).matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(textRuns(m[1]));
  }
  const sheetName =
    Object.keys(files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort()[0] ?? "xl/worksheets/sheet1.xml";
  const sheet = files[sheetName];
  if (!sheet) throw new Error("INVALID_XLSX_NO_SHEET");

  const rows = new Map<number, Map<number, string>>();
  let maxCol = 0;
  for (const rowMatch of strFromU8(sheet).matchAll(/<row[^>]*?(?:\sr="(\d+)")?[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowNum = Number(rowMatch[1] ?? 0) || rows.size + 1;
    const cells = new Map<number, string>();
    for (const cellMatch of rowMatch[2].matchAll(/<c\s([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "";
      const col = ref ? columnIndex(ref) : cells.size;
      const t = /\bt="([^"]+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? "";
      let value = "";
      if (t === "s") value = shared[Number(v)] ?? "";
      else if (t === "inlineStr") value = textRuns(body);
      else value = decodeXml(v);
      cells.set(col, value);
      if (col > maxCol) maxCol = col;
    }
    rows.set(rowNum, cells);
  }

  const sortedRowNums = [...rows.keys()].sort((a, b) => a - b);
  const grid: CsvGrid = [];
  for (const rn of sortedRowNums) {
    const cells = rows.get(rn)!;
    const line: string[] = [];
    for (let c = 0; c <= maxCol; c++) line.push(cells.get(c) ?? "");
    if (line.some((x) => x.trim() !== "")) grid.push(line);
  }
  return grid;
}
