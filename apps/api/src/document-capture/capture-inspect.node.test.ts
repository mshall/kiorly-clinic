import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_CAPTURE_LIMITS, type CaptureLimits } from "./capture-modes";
import { inspectCapturePart, sha256Hex } from "./capture-inspect";
import { bombPng, jpeg, pdf, png, webp } from "./capture-fixtures";

const L: CaptureLimits = DEFAULT_CAPTURE_LIMITS;
const codeOf = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return (e as { code?: string }).code ?? "ERR"; } };

describe("DC-07 server-side part inspection (type, size, format limits)", () => {
  it("accepts JPEG, PNG, WEBP and a PDF; type comes from the bytes, size and sha256 are computed here", async () => {
    for (const [b, mime] of [[await jpeg(80, 40), "image/jpeg"], [await png(), "image/png"], [await webp(), "image/webp"]] as const) {
      const r = await inspectCapturePart(b, { declaredMime: mime, limits: L });
      assert.equal(r.mime, mime); assert.equal(r.sizeBytes, b.length); assert.equal(r.sha256, sha256Hex(b)); assert.equal(r.pageCount, 1);
    }
    const j = await inspectCapturePart(await jpeg(80, 40), { limits: L });
    assert.deepEqual([j.width, j.height], [80, 40]);
    const p = await inspectCapturePart(pdf({ pages: 3 }), { declaredMime: "application/pdf", limits: L });
    assert.equal(p.mime, "application/pdf"); assert.equal(p.pageCount, 3); assert.equal(p.width, null);
  });
  it("empty, oversize, executable, text renamed as image, and a declared type that contradicts the bytes are all refused with stable codes", async () => {
    assert.equal(await codeOf(inspectCapturePart(Buffer.alloc(0), { limits: L })), "UPLOAD_EMPTY");
    assert.equal(await codeOf(inspectCapturePart(pdf(), { limits: { ...L, maxPartBytes: 50 } })), "UPLOAD_TOO_LARGE");
    assert.equal(await codeOf(inspectCapturePart(Buffer.from("MZ\x90\x00 not a document"), { declaredMime: "application/pdf", limits: L })), "UPLOAD_TYPE_NOT_ALLOWED");
    assert.equal(await codeOf(inspectCapturePart(Buffer.from("just text pretending to be a jpg"), { declaredMime: "image/jpeg", limits: L })), "UPLOAD_TYPE_NOT_ALLOWED");
    assert.equal(await codeOf(inspectCapturePart(await png(), { declaredMime: "application/pdf", limits: L })), "UPLOAD_TYPE_MISMATCH");
    assert.equal(await codeOf(inspectCapturePart(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from("garbage not a real jpeg")]), { limits: L })), "IMAGE_UNREADABLE");
  });
  it("PDF: truncated, no header page, active content (JavaScript, Launch, embedded file) and too many pages are refused", async () => {
    assert.equal(await codeOf(inspectCapturePart(pdf({ truncate: true }), { limits: L })), "PDF_MALFORMED");
    for (const tok of ["JavaScript(x)", "Launch", "EmbeddedFiles"]) assert.equal(await codeOf(inspectCapturePart(pdf({ extra: tok }), { limits: L })), "PDF_ACTIVE_CONTENT", tok);
    assert.equal(await codeOf(inspectCapturePart(pdf({ pages: 11 }), { limits: { ...L, maxPdfPages: 10 } })), "PDF_TOO_MANY_PAGES");
    assert.equal((await inspectCapturePart(pdf({ pages: 10 }), { limits: { ...L, maxPdfPages: 10 } })).pageCount, 10);
    // a page tree whose objects are hidden in a compressed stream but whose root /Count says 5000 is refused by the count
    const hidden = Buffer.from("%PDF-1.5\n1 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 5000>>\nendobj\n4 0 obj\n<</Type/ObjStm>>\nendobj\n%%EOF\n", "latin1");
    assert.equal(await codeOf(inspectCapturePart(hidden, { limits: L })), "PDF_TOO_MANY_PAGES");
    const noPages = Buffer.from("%PDF-1.4\n1 0 obj\n<</Type/Catalog>>\nendobj\n%%EOF\n", "latin1");
    assert.equal(await codeOf(inspectCapturePart(noPages, { limits: L })), "PDF_MALFORMED");
    const objStmOnly = Buffer.from("%PDF-1.5\n4 0 obj\n<</Type/ObjStm>>\nendobj\n%%EOF\n", "latin1");
    assert.equal((await inspectCapturePart(objStmOnly, { limits: L })).pageCount, null);
  });
  it("decompression bomb: an image that is small on disk but over the pixel or dimension cap is refused before any decode", async () => {
    const big = await bombPng(9000, 9000); // 81 MP, a few hundred KB on disk
    assert.ok(big.length < 2 * 1024 * 1024, `fixture should be small on disk, got ${big.length}`);
    const c = await codeOf(inspectCapturePart(big, { limits: L }));
    assert.ok(c === "IMAGE_TOO_LARGE_DIMENSIONS" || c === "IMAGE_UNREADABLE", String(c));
    assert.equal(await codeOf(inspectCapturePart(await png(300, 300), { limits: { ...L, maxPixels: 10_000 } })), "IMAGE_TOO_LARGE_DIMENSIONS");
    assert.equal(await codeOf(inspectCapturePart(await png(300, 20), { limits: { ...L, maxDimension: 200 } })), "IMAGE_TOO_LARGE_DIMENSIONS");
  });
  it("errors carry a messageKey and never the content or a file name", async () => {
    try { await inspectCapturePart(Buffer.from("SECRET-DOCUMENT-TEXT"), { limits: L }); assert.fail("must reject"); } catch (e) {
      const body = JSON.stringify((e as { getResponse(): unknown }).getResponse());
      assert.ok(body.includes("documentCapture.error.UPLOAD_TYPE_NOT_ALLOWED"));
      assert.ok(!body.includes("SECRET-DOCUMENT-TEXT"));
    }
  });
});
