import { randomBytes } from "node:crypto";
import sharp from "sharp";

/** Synthetic fixtures only (generated in memory; no real document, no real person). Shared by the unit and integration tests. */
export const jpeg = (w = 64, h = 64) => sharp({ create: { width: w, height: h, channels: 3, background: "#f4f1ea" } }).jpeg().toBuffer();
export const png = (w = 64, h = 64) => sharp({ create: { width: w, height: h, channels: 3, background: "#ffffff" } }).png().toBuffer();
export const webp = (w = 64, h = 64) => sharp({ create: { width: w, height: h, channels: 3, background: "#e8f0ff" } }).webp().toBuffer();
/** Grey 1-channel PNG that is tiny on disk but huge when decoded (a decompression-bomb shape). */
export const bombPng = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#000000" } }).png({ compressionLevel: 9 }).toBuffer();

export interface PdfOpts { pages?: number; padBytes?: number; extra?: string; truncate?: boolean }
/** Minimal synthetic PDF (readable structure, no real content). `padBytes` adds an incompressible comment so chunking has something to chunk. */
export function pdf(o: PdfOpts = {}): Buffer {
  const pages = o.pages ?? 1;
  const kids = Array.from({ length: pages }, (_, i) => `${10 + i} 0 R`).join(" ");
  const pageObjs = Array.from({ length: pages }, (_, i) => `${10 + i} 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>\nendobj\n`).join("");
  const pad = o.padBytes ? `%${randomBytes(Math.ceil(o.padBytes / 2)).toString("hex").slice(0, o.padBytes)}\n` : "";
  const body = `%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R${o.extra ? `/${o.extra}` : ""}>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[${kids}]/Count ${pages}>>\nendobj\n${pageObjs}${pad}trailer\n<</Root 1 0 R>>\n`;
  return Buffer.from(o.truncate ? body : `${body}%%EOF\n`, "latin1");
}

export const split = (b: Buffer, size: number): { offset: number; bytes: Buffer }[] => {
  const out: { offset: number; bytes: Buffer }[] = [];
  for (let o = 0; o < b.length; o += size) out.push({ offset: o, bytes: b.subarray(o, Math.min(o + size, b.length)) });
  return out;
};

/** Valid SDK `ProcessingMetadata` (document mode), synthetic. */
export const sidecarFor = (mode: string, over: Record<string, unknown> = {}) => ({
  sdkVersion: "0.2.0", adapterId: "android-mlkit", mode, pageCount: 1, transforms: [{ op: "CROP", by: "NATIVE_SCANNER" }, { op: "METADATA_STRIP", by: "SDK_OPTIMISER" }], originalRetained: false,
  byteSizeBefore: 1000, byteSizeAfter: 800, compressionProfile: "DOCUMENT_STANDARD", durationMs: 120, onDevice: true, ...over,
});
