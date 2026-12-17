import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FinancialVisibilityOverride, UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { DEFAULT_MONEY_VISIBILITY_OVERRIDES } from "../common/user-money-visibility";
import {
  buildReportPdf,
  buildSpreadsheetMl,
  isReportExportKey,
  MONEY_REPORT_KEYS,
} from "./report-export-format";
import { moneyExportBlockedByHideOverride, ReportsExportService } from "./reports-export.service";

/** Content streams of the (uncompressed) report PDF, in page order. */
function pdfStreams(pdf: Buffer): string[] {
  return [...pdf.toString("latin1").matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1]!);
}

/** Every xref offset must point at its object, and the page tree must list the real page objects. */
function assertPdfXrefResolves(pdf: Buffer): void {
  const raw = pdf.toString("latin1");
  const startxref = /startxref\n(\d+)\n%%EOF\s*$/.exec(raw);
  assert.ok(startxref, "startxref present");
  const xrefStart = Number(startxref[1]);
  assert.equal(raw.slice(xrefStart, xrefStart + 4), "xref");
  const header = /^xref\n0 (\d+)\n/.exec(raw.slice(xrefStart));
  assert.ok(header, "xref header present");
  const xrefBody = raw.slice(xrefStart + header[0].length);
  assert.equal(xrefBody.slice(0, 20), "0000000000 65535 f \n");
  const size = Number(header[1]);
  const xrefOffsetFor = (id: number): number =>
    Number(xrefBody.slice(20 + (id - 1) * 20, 30 + (id - 1) * 20));
  for (let id = 1; id < size; id++) {
    const entry = xrefBody.slice(20 + (id - 1) * 20, 40 + (id - 1) * 20);
    assert.match(entry, /^\d{10} 00000 n \n$/, `xref entry ${id} is a used object`);
    assert.ok(raw.startsWith(`${id} 0 obj\n`, xrefOffsetFor(id)), `xref entry ${id} points at its object`);
  }
  const pages = /\/Type \/Pages \/Kids \[([^\]]*)\] \/Count (\d+)/.exec(raw);
  assert.ok(pages, "page tree present");
  const kidIds = [...pages[1]!.matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));
  assert.equal(kidIds.length, Number(pages[2]), "/Count matches the number of kids");
  for (const id of kidIds) {
    assert.ok(raw.startsWith(`${id} 0 obj\n<< /Type /Page `, xrefOffsetFor(id)), `kid ${id} is a page object`);
  }
}

describe("RP-02 report export format & money visibility", () => {
  it("builds SpreadsheetML xlsx and PDF with expected magic / headers", () => {
    const rows = [
      { date: "2026-11-01", patient: "Ada", amount: 100, method: "CASH", reference: "r1" },
      { date: "2026-11-02", patient: "Bob", amount: 50.5, method: "CARD", reference: "" },
    ];
    const xls = buildSpreadsheetMl("payments", rows);
    const xml = xls.toString("utf8");
    assert.ok(xml.includes("Excel.Sheet"));
    assert.ok(xml.includes("Ada"));
    assert.ok(xml.includes("ss:Type=\"Number\""));

    const pdf = buildReportPdf("payments", rows);
    assert.ok(pdf.subarray(0, 5).toString("utf8").startsWith("%PDF"));
    assert.ok(pdf.length > 100);
  });

  it("PDF export keeps every row of a 41-row report on a second page (no silent 40-row cutoff)", () => {
    const rows = Array.from({ length: 41 }, (_, i) => ({ row: i + 1, patient: `Patient ${i + 1}` }));
    const pdf = buildReportPdf("Kiorly report: payments", rows);
    const raw = pdf.toString("latin1");
    assert.ok(raw.startsWith("%PDF-1.4"));
    assert.ok(raw.trimEnd().endsWith("%%EOF"));
    assert.match(raw, /\/Type \/Pages \/Kids \[4 0 R 6 0 R\] \/Count 2/);
    assert.equal((raw.match(/\/Type \/Page \/Parent 2 0 R/g) ?? []).length, 2);
    assert.equal((raw.match(/\(Kiorly report: payments\) Tj/g) ?? []).length, 2, "title repeats on each page");
    assert.ok(raw.includes("(Page 1 of 2) Tj"));
    assert.ok(raw.includes("(Page 2 of 2) Tj"));
    assert.ok(!raw.includes("more rows"), "no truncation notice when every row is rendered");
    for (let i = 1; i <= 41; i++) {
      assert.ok(raw.includes(`row=${i} | patient=Patient ${i}`), `row ${i} present`);
    }
    const streams = pdfStreams(pdf);
    assert.equal(streams.length, 2);
    assert.ok(streams[0]!.includes("row=40 | patient=Patient 40"));
    assert.ok(!streams[0]!.includes("row=41 |"));
    assert.ok(streams[1]!.includes("row=41 | patient=Patient 41"));
    assertPdfXrefResolves(pdf);
  });

  it("PDF export paginates a 100-row report into 3 pages with all rows and stable xref offsets", () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({
      row: i + 1,
      patient: `Patient ${i + 1}`,
      amount: i + 1,
    }));
    const pdf = buildReportPdf("Kiorly report: payments", rows);
    const raw = pdf.toString("latin1");
    assert.match(raw, /\/Type \/Pages \/Kids \[4 0 R 6 0 R 8 0 R\] \/Count 3/);
    assert.equal((raw.match(/\/Type \/Page \/Parent 2 0 R/g) ?? []).length, 3);
    assert.equal((raw.match(/\(Kiorly report: payments\) Tj/g) ?? []).length, 3, "title repeats on each page");
    for (let page = 1; page <= 3; page++) assert.ok(raw.includes(`(Page ${page} of 3) Tj`));
    for (let i = 1; i <= 100; i++) {
      assert.ok(raw.includes(`row=${i} | patient=Patient ${i} | amount=${i}`), `row ${i} present`);
    }
    const streams = pdfStreams(pdf);
    assert.equal(streams.length, 3);
    assert.ok(streams[0]!.includes("row=40 |") && !streams[0]!.includes("row=41 |"));
    assert.ok(streams[1]!.includes("row=41 |") && streams[1]!.includes("row=80 |"));
    assert.ok(!streams[1]!.includes("row=81 |"));
    assert.ok(streams[2]!.includes("row=81 |") && streams[2]!.includes("row=100 |"));
    assert.ok(!raw.includes("more rows"));
    assertPdfXrefResolves(pdf);
  });

  it("PDF export wraps long row values onto continuation lines instead of cutting them at 110 chars", () => {
    const tokens = Array.from({ length: 40 }, (_, i) => `token${i + 1}`);
    const longValue = `${tokens.join(" ")} TAIL_MARKER_42`;
    const rows = [
      { id: 1, note: longValue },
      { id: 2, note: "SECOND_ROW_MARKER" },
    ];
    const winAnsi = buildReportPdf("Long rows", rows);
    // The wrapped row is all ASCII, so every page stream is plain latin1 text.
    const raw = winAnsi.toString("latin1");
    assert.ok(raw.includes("id=1 | note=token1 token2"), "row starts with its header and first tokens");
    assert.ok(raw.includes("TAIL_MARKER_42"), "end of a >110-char value is still rendered");
    assert.ok(raw.includes("SECOND_ROW_MARKER"), "following row still rendered");
    for (const token of tokens) assert.ok(raw.includes(token), `${token} present`);
    const joined = pdfStreams(winAnsi).join(" ");
    assert.ok(joined.includes("note=token1"), "wrapped continuation lines belong to the one row");
  });

  it("PDF export honours an explicit smaller page size by adding pages", () => {
    const rows = [
      { row: 1, patient: "First" },
      { row: 2, patient: "Second" },
      { row: 3, patient: "Third" },
    ];
    const pdf = buildReportPdf("payments", rows, 2);
    const raw = pdf.toString("latin1");
    assert.match(raw, /\/Type \/Pages \/Kids \[4 0 R 6 0 R\] \/Count 2/);
    assert.ok(raw.includes("(Page 1 of 2) Tj") && raw.includes("(Page 2 of 2) Tj"));
    const streams = pdfStreams(pdf);
    assert.equal(streams.length, 2);
    assert.ok(streams[0]!.includes("row=1 | patient=First") && streams[0]!.includes("row=2 | patient=Second"));
    assert.ok(!streams[0]!.includes("row=3 |"));
    assert.ok(streams[1]!.includes("row=3 | patient=Third"));
    assertPdfXrefResolves(pdf);
  });

  it("accepts known export keys including payments", () => {
    assert.equal(isReportExportKey("payments"), true);
    assert.equal(isReportExportKey("operations"), true);
    assert.equal(isReportExportKey("unknown"), false);
    assert.ok(MONEY_REPORT_KEYS.has("payments"));
  });

  it("exports respect money visibility overrides (HIDE blocks finance export)", () => {
    assert.equal(moneyExportBlockedByHideOverride(), true);

    const owner = {
      userId: "u1",
      tenantId: "t1",
      email: "o@x.com",
      role: UserRole.GROUP_ADMIN,
      roles: [UserRole.GROUP_ADMIN],
    } as JwtUser;
    assert.equal(
      ReportsExportService.moneyVisibleForOverrides(owner, DEFAULT_MONEY_VISIBILITY_OVERRIDES),
      true,
    );
    assert.equal(
      ReportsExportService.moneyVisibleForOverrides(owner, {
        ...DEFAULT_MONEY_VISIBILITY_OVERRIDES,
        operations: FinancialVisibilityOverride.HIDE_VISIBILITY_AND_EDIT,
      }),
      false,
    );

    const receptionist = {
      userId: "u2",
      tenantId: "t1",
      email: "r@x.com",
      role: UserRole.RECEPTIONIST,
      roles: [UserRole.RECEPTIONIST],
    } as JwtUser;
    assert.equal(
      ReportsExportService.moneyVisibleForOverrides(receptionist, DEFAULT_MONEY_VISIBILITY_OVERRIDES),
      false,
    );
  });
});
