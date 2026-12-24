import { type CaptureMode } from "@kiorly/document-capture";
import { LegacyDocumentCameraCaptureDialog } from "@/components/document-camera-capture-dialog-legacy";
import { DocumentCameraSdkDialog } from "@/components/document-camera-sdk-dialog";
import { DEFAULT_CLINICAL_MODE } from "@/lib/document-capture/capture-mode-map";
import { isDocumentCaptureSdkEnabled } from "@/lib/document-capture/sdk-kill-switch";

export type DocumentCameraCaptureDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (file: File) => void;
  /**
   * SDK capture mode of the section that opened the camera (`captureModeForDocumentCategory`). Defaults to the clinical original mode: kept exactly as
   * captured, never enhanced. Only paper-document modes get the Clinic post step.
   */
  mode?: CaptureMode;
};

const SDK_ENABLED = isDocumentCaptureSdkEnabled(import.meta.env.VITE_DOCUMENT_CAPTURE_SDK);

/** Camera dialog for CW-01 (used by CW-03 and CW-04). SDK dialog by default; `VITE_DOCUMENT_CAPTURE_SDK=0` selects the previous dialog (kill switch). */
export function DocumentCameraCaptureDialog({ mode = DEFAULT_CLINICAL_MODE, ...rest }: DocumentCameraCaptureDialogProps) {
  return SDK_ENABLED ? <DocumentCameraSdkDialog mode={mode} {...rest} /> : <LegacyDocumentCameraCaptureDialog {...rest} />;
}
