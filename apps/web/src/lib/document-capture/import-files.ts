import { CaptureError, type CaptureLocale, type CaptureMode } from "@kiorly/document-capture";
import { createWebCapture, type WebFileLike, type WebHost } from "@kiorly/document-capture/web";
import { captureModeForDocumentCategory, isPaperDocumentMode, shouldApplyClinicEnhance } from "./capture-mode-map";

/**
 * DC-10 slice 2: upload pickers on the Document Capture SDK import path.
 *
 * The SDK web adapter opens the chooser and hands the bytes through its temp store without reading names or changing a byte. Clinic keeps the original
 * file name, type and modified time as UI metadata: this module records the files the chooser returned (same order as the SDK pages) and rebuilds each
 * File from the untouched store bytes. Only paper-document modes may then run the Clinic post step (25 MB cap re-encode, HEIC fallback); clinical
 * originals, keep-original paper modes (consent, historical) and generic imports are returned exactly as picked.
 */

/** The accept list the Clinic pickers used before the SDK (also the kill-switch path). */
export const LEGACY_PICKER_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/gif,text/plain";

/** Upper bound on files per chooser run (the SDK page limit). */
const MAX_FILES_PER_PICK = 100;

/**
 * Import mode of a document section. Paper sections use their paper mode (same map as the camera). Radiology, "Other", an unselected row and anything
 * unknown use GENERIC_FILE_IMPORT: no transformation of any kind, any file type, so PDFs and DICOM-adjacent files still upload (ambiguous = original).
 */
export function importModeForDocumentCategory(category: string | null | undefined): CaptureMode {
  const mode = captureModeForDocumentCategory(category);
  return isPaperDocumentMode(mode) ? mode : "GENERIC_FILE_IMPORT";
}

export type ImportFilesRequest = {
  mode: CaptureMode;
  multiple: boolean;
  locale: CaptureLocale;
  /** false = kill switch (`VITE_DOCUMENT_CAPTURE_SDK=0`): previous behaviour, the adapter and mode policy are not used. */
  sdkEnabled: boolean;
  /** accept list for the kill-switch path only; defaults to the previous Clinic list */
  legacyAccept?: string;
};
export type ImportFilesResult = { ok: true; files: File[] } | { ok: false; cancelled: boolean; code: string | null };
export type ImportDeps = { host: WebHost; enhance: (file: File) => Promise<File> };

type NamedFile = WebFileLike & { name?: string; lastModified?: number };

function extensionFor(mime: string): string {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" } as Record<string, string>)[mime] ?? "bin";
}

/**
 * Opens the chooser (must be called inside the click handler: nothing is awaited before the chooser opens) and returns the picked files.
 * Never throws: failures are returned as an SDK error code for `captureErrorText`.
 */
export function importDocumentFiles(req: ImportFilesRequest, deps: ImportDeps): Promise<ImportFilesResult> {
  if (!req.sdkEnabled) return legacyPick(req, deps.host);
  const picked: NamedFile[] = [];
  const recording: WebHost = {
    ...deps.host,
    pickFiles: async (r, s) => {
      const files = await deps.host.pickFiles(r, s);
      if (files) picked.push(...(files as readonly NamedFile[]));
      return files;
    },
  };
  const cap = createWebCapture({ host: recording, random: { bytes: (n) => crypto.getRandomValues(new Uint8Array(n)) } });
  const requestId = crypto.randomUUID();
  const run = cap.adapter.importFiles({ requestId, mode: req.mode, maxPages: req.multiple ? MAX_FILES_PER_PICK : 1, allowGalleryImport: true, locale: req.locale });
  return (async (): Promise<ImportFilesResult> => {
    try {
      const outcome = await run;
      if (outcome.status === "CANCELLED") return { ok: false, cancelled: true, code: null };
      if (outcome.status === "FAILED") return { ok: false, cancelled: outcome.error.code === "CANCELLED_BY_USER", code: outcome.error.code };
      const files: File[] = [];
      for (const [i, page] of outcome.pages.entries()) {
        const data = await cap.store.read(page.file, 0, page.byteSize);
        const src = outcome.pages.length === picked.length ? picked[i] : undefined;
        const type = src?.type || page.mime;
        const name = src?.name || `upload-${i + 1}.${extensionFor(page.mime)}`;
        files.push(new File([data as BlobPart], name, { type, lastModified: src?.lastModified ?? Date.now() }));
      }
      if (!shouldApplyClinicEnhance(req.mode)) return { ok: true, files };
      return { ok: true, files: await Promise.all(files.map((f) => deps.enhance(f))) };
    } catch (e) {
      return { ok: false, cancelled: false, code: e instanceof CaptureError ? e.code : "INTERNAL" };
    } finally {
      await cap.adapter.release(requestId);
    }
  })();
}

async function legacyPick(req: ImportFilesRequest, host: WebHost): Promise<ImportFilesResult> {
  try {
    const files = await host.pickFiles({ accept: req.legacyAccept ?? LEGACY_PICKER_ACCEPT, multiple: req.multiple });
    if (!files || files.length === 0) return { ok: false, cancelled: true, code: null };
    return { ok: true, files: [...files] as unknown as File[] };
  } catch {
    return { ok: false, cancelled: false, code: "INTERNAL" };
  }
}
