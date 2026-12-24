import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { qrSvg } from "../../growth/provider-links/qr-svg";
import { qrOps } from "../../billing-platform/bilingual-pdf";
import { goldenPayloads, sha256 } from "./payloads.test";

/**
 * W392 golden symbol test. `golden.json` holds SHA-256 hashes generated from the OLD encoder path (`qrcode` 1.5.x `toString(..., svg, M, margin 4)`
 * for `qrSvg`, `QRCode.create(..., M)` for the bilingual PDF `qrOps`) BEFORE the swap to `@kiorly/barcode`. The test proves the product code still
 * produces those exact bytes. Synthetic payload shapes only (see payloads.test.ts).
 */
const golden = JSON.parse(readFileSync(join(__dirname, "golden.json"), "utf8")) as { svg: string[]; svgColors: string; ops: string[] };
const payloads = goldenPayloads();

describe("QR golden symbols (W392)", () => {
  it("corpus size is pinned", () => {
    assert.equal(payloads.length, golden.svg.length);
    assert.equal(payloads.length, golden.ops.length);
    assert.ok(payloads.length >= 100);
  });
  it("qrSvg bytes equal the pre-swap library output for every payload", async () => {
    for (let i = 0; i < payloads.length; i += 1) assert.equal(sha256(await qrSvg(payloads[i]!)), golden.svg[i], `svg #${i} ${payloads[i]}`);
  });
  it("qrSvg with custom colours equals the pre-swap output", async () => {
    const h = sha256(
      (await Promise.all(payloads.slice(0, 20).map((p) => qrSvg(p, { color: "#1e1b4b", background: "#f8fafc" })))).join("\n"),
    );
    assert.equal(h, golden.svgColors);
  });
  it("bilingual PDF qrOps equals the pre-swap drawing ops for every payload", () => {
    for (let i = 0; i < payloads.length; i += 1) assert.equal(sha256(qrOps(payloads[i]!, 10, 20, 110)), golden.ops[i], `ops #${i} ${payloads[i]}`);
  });
});
