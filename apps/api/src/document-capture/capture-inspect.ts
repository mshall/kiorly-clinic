import { createHash } from "node:crypto";
import { HttpException } from "@nestjs/common";
import { objectStore } from "@kiorly/engines";
import sharp from "sharp";
import { CAPTURE_MIME_ALLOWLIST, type CaptureLimits, type CaptureMime } from "./capture-modes";

/** Structured rejection: `code` is stable for the SDK and the UI (messageKey `documentCapture.error.<CODE>`); the message never carries content, names or paths. */
export class CaptureRejection extends HttpException {
  constructor(status: number, readonly code: string, message: string, extra: Record<string, unknown> = {}) {
    super({ code, messageKey: `documentCapture.error.${code}`, message, ...extra }, status);
  }
}
export const reject = (status: number, code: string, message: string, extra?: Record<string, unknown>) => new CaptureRejection(status, code, message, extra);

export const sha256Hex = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
export const isSha256Hex = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);

export interface InspectedPart {
  readonly mime: CaptureMime;
  readonly sizeBytes: number;
  readonly sha256: string;
  /** Images are 1. PDFs: counted from the page objects, or null when the file hides them in compressed object streams (limit then enforced by size only). */
  readonly pageCount: number | null;
  readonly width: number | null;
  readonly height: number | null;
}

/**
 * PDF tokens that make a document active. A scanned paper document never needs them; the existing storage processor (`pdf-processor.ts`) refuses the first two.
 * LIMITS OF THIS CHECK (honest): the tokens are searched in the file text; a name hidden inside a compressed object stream is not seen here. The malware scan on the
 * storage write and the downstream processors stay in force, and no consumer of these bytes executes anything.
 */
const PDF_ACTIVE_TOKENS = [/\/JavaScript\b/, /\/JS\b/, /\/Launch\b/, /\/EmbeddedFiles?\b/, /\/RichMedia\b/, /\/SubmitForm\b/, /\/ImportData\b/];

function inspectPdf(bytes: Buffer, limits: CaptureLimits): { pageCount: number | null } {
  const text = bytes.toString("latin1");
  if (!/^%PDF-[12]\.\d/.test(text.slice(0, 16))) throw reject(422, "PDF_MALFORMED", "The PDF header is not valid");
  if (!text.slice(-2048).includes("%%EOF")) throw reject(422, "PDF_MALFORMED", "The PDF is truncated");
  for (const t of PDF_ACTIVE_TOKENS) if (t.test(text)) throw reject(422, "PDF_ACTIVE_CONTENT", "The PDF contains active content, which documents do not need");
  const objects = (text.match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length;
  let counted = objects;
  // Page tree root count: the largest /Count within 300 characters of a /Type /Pages node. Covers files whose page objects sit in compressed object streams.
  for (const m of text.matchAll(/\/Type\s*\/Pages\b/g)) {
    const around = text.slice(Math.max(0, m.index! - 300), m.index! + 300);
    for (const c of around.matchAll(/\/Count\s+(\d{1,6})/g)) counted = Math.max(counted, Number(c[1]));
  }
  if (counted > limits.maxPdfPages) throw reject(422, "PDF_TOO_MANY_PAGES", `The PDF has more than ${limits.maxPdfPages} pages`, { maxPages: limits.maxPdfPages });
  if (counted === 0) {
    if (/\/ObjStm\b/.test(text)) return { pageCount: null };
    throw reject(422, "PDF_MALFORMED", "The PDF has no pages");
  }
  return { pageCount: counted };
}

async function inspectImage(bytes: Buffer, limits: CaptureLimits): Promise<{ width: number; height: number }> {
  let width: number | undefined;
  let height: number | undefined;
  try {
    // Header only (no pixel decode), then OUR pixel and dimension caps below; a file over them is refused here, so no consumer ever decodes it.
    const m = await sharp(bytes, { failOn: "error" }).metadata();
    width = m.width;
    height = m.height;
  } catch {
    throw reject(422, "IMAGE_UNREADABLE", "The image could not be read");
  }
  if (!width || !height || width < 1 || height < 1) throw reject(422, "IMAGE_UNREADABLE", "The image has no usable size");
  if (width > limits.maxDimension || height > limits.maxDimension || width * height > limits.maxPixels) {
    throw reject(422, "IMAGE_TOO_LARGE_DIMENSIONS", "The image dimensions exceed the allowed size", { maxPixels: limits.maxPixels, maxDimension: limits.maxDimension });
  }
  return { width, height };
}

/**
 * The server-side authority for one part: type from the first bytes (the client's MIME and file name are hints), declared MIME must agree, size, and the
 * format limits (image dimensions, PDF pages and active content). Pure apart from the sharp header read. Never returns or logs content.
 */
export async function inspectCapturePart(bytes: Buffer, o: { declaredMime?: string; limits: CaptureLimits }): Promise<InspectedPart> {
  if (!bytes.length) throw reject(400, "UPLOAD_EMPTY", "The file is empty");
  if (bytes.length > o.limits.maxPartBytes) throw reject(413, "UPLOAD_TOO_LARGE", `The file is larger than ${Math.floor(o.limits.maxPartBytes / (1024 * 1024))} MB`, { maxBytes: o.limits.maxPartBytes });
  const sniffed = objectStore.sniffType(bytes);
  if (!sniffed || !(CAPTURE_MIME_ALLOWLIST as readonly string[]).includes(sniffed)) throw reject(415, "UPLOAD_TYPE_NOT_ALLOWED", "Only PDF, JPEG, PNG or WEBP documents are accepted");
  const declared = (o.declaredMime ?? "").split(";")[0]!.trim().toLowerCase();
  if (declared && declared !== "application/octet-stream" && declared !== sniffed && !(sniffed === "image/jpeg" && declared === "image/jpg")) {
    throw reject(415, "UPLOAD_TYPE_MISMATCH", "The declared file type does not match the file content");
  }
  const mime = sniffed as CaptureMime;
  const sha256 = sha256Hex(bytes);
  if (mime === "application/pdf") {
    const { pageCount } = inspectPdf(bytes, o.limits);
    return { mime, sizeBytes: bytes.length, sha256, pageCount, width: null, height: null };
  }
  const { width, height } = await inspectImage(bytes, o.limits);
  return { mime, sizeBytes: bytes.length, sha256, pageCount: 1, width, height };
}
