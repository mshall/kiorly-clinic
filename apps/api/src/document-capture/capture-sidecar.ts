import { ADAPTER_IDS, COMPRESSION_PROFILES, DOCUMENT_MODE_POLICIES, TRANSFORM_OPERATIONS, isDocumentCaptureMode, type CaptureMode } from "./capture-modes";
import { isSha256Hex, reject } from "./capture-inspect";

/**
 * Processing-metadata sidecar (what the on-device SDK did), stored next to the upload. Rebuilt field by field from an allowlist: every string is an enum value,
 * a version token or a hash, so no free text, file name, EXIF, GPS, device id or document content can ride along. Unknown fields are dropped and only COUNTED.
 * The shape follows `ProcessingMetadata` of the SDK contract (v0.1.0) plus an optional `qualityState`.
 */
export interface CaptureSidecar {
  readonly sdkVersion: string;
  readonly adapterId: (typeof ADAPTER_IDS)[number];
  readonly mode: CaptureMode;
  readonly pageCount: number;
  readonly transforms: readonly { op: (typeof TRANSFORM_OPERATIONS)[number]; by: "NATIVE_SCANNER" | "SDK_OPTIMISER" | "SDK_PDF" }[];
  readonly originalRetained: boolean;
  readonly byteSizeBefore: number;
  readonly byteSizeAfter: number;
  readonly compressionProfile: (typeof COMPRESSION_PROFILES)[number];
  readonly durationMs: number;
  readonly onDevice: true;
  readonly contentSha256?: string;
  readonly qualityState?: "ACCEPTABLE" | "WARNING" | "UNACCEPTABLE" | "UNSUPPORTED";
}

const KNOWN_KEYS = new Set(["sdkVersion", "adapterId", "mode", "pageCount", "transforms", "originalRetained", "byteSizeBefore", "byteSizeAfter", "compressionProfile", "durationMs", "onDevice", "contentSha256", "qualityState"]);
const BY = new Set(["NATIVE_SCANNER", "SDK_OPTIMISER", "SDK_PDF"]);
const QUALITY = new Set(["ACCEPTABLE", "WARNING", "UNACCEPTABLE", "UNSUPPORTED"]);
const bad = (why: string) => reject(422, "SIDECAR_INVALID", `The processing metadata is not valid: ${why}`);
const int = (v: unknown, min: number, max: number, field: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw bad(field);
  return v;
};

export function sanitiseCaptureSidecar(raw: unknown, mode: CaptureMode): { sidecar: CaptureSidecar; droppedFieldCount: number } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw bad("an object is required");
  const r = raw as Record<string, unknown>;
  const droppedFieldCount = Object.keys(r).filter((k) => !KNOWN_KEYS.has(k)).length;
  if (typeof r.sdkVersion !== "string" || !/^\d{1,3}\.\d{1,3}\.\d{1,3}(-[A-Za-z0-9.]{1,16})?$/.test(r.sdkVersion)) throw bad("sdkVersion");
  if (!(ADAPTER_IDS as readonly string[]).includes(r.adapterId as string)) throw bad("adapterId");
  if (r.mode !== mode) throw bad("mode does not match the upload");
  if (r.onDevice !== true) throw bad("document processing must be on the device");
  if (typeof r.originalRetained !== "boolean") throw bad("originalRetained");
  if (!(COMPRESSION_PROFILES as readonly string[]).includes(r.compressionProfile as string)) throw bad("compressionProfile");
  if (!Array.isArray(r.transforms) || r.transforms.length > TRANSFORM_OPERATIONS.length * 3) throw bad("transforms");
  const transforms = r.transforms.map((t) => {
    const o = (t ?? {}) as Record<string, unknown>;
    if (!(TRANSFORM_OPERATIONS as readonly string[]).includes(o.op as string) || !BY.has(o.by as string)) throw bad("transforms");
    return { op: o.op as CaptureSidecar["transforms"][number]["op"], by: o.by as CaptureSidecar["transforms"][number]["by"] };
  });
  // Integrity rule mirrored from the SDK: a mode whose bytes the SDK never touches cannot report a transformation or a compression profile.
  const declarable = isDocumentCaptureMode(mode) && DOCUMENT_MODE_POLICIES[mode].transformsDeclarable;
  if (!declarable && (transforms.length > 0 || r.compressionProfile !== "NONE")) throw reject(422, "TRANSFORMATION_FORBIDDEN", "This mode never reports a transformation");
  const sidecar: CaptureSidecar = {
    sdkVersion: r.sdkVersion,
    adapterId: r.adapterId as CaptureSidecar["adapterId"],
    mode,
    pageCount: int(r.pageCount, 1, 1000, "pageCount"),
    transforms,
    originalRetained: r.originalRetained,
    byteSizeBefore: int(r.byteSizeBefore, 0, 2_147_483_647, "byteSizeBefore"),
    byteSizeAfter: int(r.byteSizeAfter, 0, 2_147_483_647, "byteSizeAfter"),
    compressionProfile: r.compressionProfile as CaptureSidecar["compressionProfile"],
    durationMs: int(r.durationMs, 0, 86_400_000, "durationMs"),
    onDevice: true,
    ...(r.contentSha256 === undefined ? {} : isSha256Hex(r.contentSha256) ? { contentSha256: r.contentSha256 } : (() => { throw bad("contentSha256"); })()),
    ...(r.qualityState === undefined ? {} : QUALITY.has(r.qualityState as string) ? { qualityState: r.qualityState as NonNullable<CaptureSidecar["qualityState"]> } : (() => { throw bad("qualityState"); })()),
  };
  return { sidecar, droppedFieldCount };
}
