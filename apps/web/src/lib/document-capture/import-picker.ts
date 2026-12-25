import { createDomWebHost, type DomEnv } from "@kiorly/document-capture/web";
import { enhanceImageFile } from "@/lib/enhance-image";
import { importDocumentFiles, type ImportFilesRequest, type ImportFilesResult } from "./import-files";
import { isDocumentCaptureSdkEnabled } from "./sdk-kill-switch";

const SDK_ENABLED = isDocumentCaptureSdkEnabled(import.meta.env.VITE_DOCUMENT_CAPTURE_SDK);

/**
 * Browser entry for the Clinic upload pickers (CW-03, CW-04, CW-06): the SDK chooser behind the same build-time kill switch as the camera dialog.
 * Call it directly from the click handler; the chooser must open inside the user gesture.
 */
export function pickDocumentFiles(req: Omit<ImportFilesRequest, "sdkEnabled">): Promise<ImportFilesResult> {
  const host = createDomWebHost({ document, URL, Blob, cameraCapture: false } as unknown as DomEnv);
  return importDocumentFiles({ ...req, sdkEnabled: SDK_ENABLED }, { host, enhance: (f) => enhanceImageFile(f, "document") });
}
