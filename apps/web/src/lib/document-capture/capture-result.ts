import type { CaptureOutcome, TempFileStoreLike } from "./capture-types";

/** Extension for the file name Clinic gives a captured page. The SDK never supplies or reads a name; this one is Clinic UI metadata only. */
const EXTENSION: Readonly<Record<string, string>> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export type CaptureFileResult = { ok: true; file: File } | { ok: false; cancelled: boolean; code: string | null };

/**
 * Turns the SDK outcome of one capture into the File the Clinic forms already use. The name is `camera-capture-<time>.<ext>` exactly as before (Clinic
 * keeps naming and showing names; the SDK stays name-free). The bytes are read untouched from the SDK temp store, which is released afterwards.
 */
export async function outcomeToFile(outcome: CaptureOutcome, store: TempFileStoreLike, release: () => Promise<void>, now: () => number = Date.now): Promise<CaptureFileResult> {
  try {
    if (outcome.status === "CANCELLED") return { ok: false, cancelled: true, code: null };
    if (outcome.status === "FAILED") return { ok: false, cancelled: outcome.error.code === "CANCELLED_BY_USER", code: outcome.error.code };
    const page = outcome.pages[0];
    if (!page) return { ok: false, cancelled: false, code: "TEMP_FILE_MISSING" };
    const data = await store.read(page.file, 0, page.byteSize);
    const ext = EXTENSION[page.mime] ?? "bin";
    return { ok: true, file: new File([data as BlobPart], `camera-capture-${now()}.${ext}`, { type: page.mime }) };
  } finally {
    await release();
  }
}
