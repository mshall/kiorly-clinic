import { type CaptureMode, type CaptureOutcome } from "@kiorly/document-capture";
import type { LiveCameraController, LiveCameraSnapshot, VideoLike } from "@kiorly/document-capture/web";
import { Camera, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createClinicWebCapture } from "@/lib/document-capture/browser-capture";
import { captureErrorText, captureLocaleFromLanguage, captureText } from "@/lib/document-capture/capture-locale";
import { isPaperDocumentMode, shouldApplyClinicEnhance } from "@/lib/document-capture/capture-mode-map";
import { outcomeToFile } from "@/lib/document-capture/capture-result";
import { useSyncOnChange } from "@/lib/use-sync-on-change";
import { enhanceCameraCaptureFile } from "@/lib/enhance-image";
import { shouldUseNativeCameraPicker } from "@/lib/platform";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; onCapture: (file: File) => void; mode: CaptureMode };

const IDLE_SNAPSHOT: LiveCameraSnapshot = { state: "IDLE", error: null, previewUrl: null };
const noopSubscribe = () => () => undefined;

/**
 * Camera dialog on the Document Capture SDK (DC-10 slice 1). The SDK owns the camera, permission handling, stream stop and the held still; this
 * component is the screen: it explains, shows the viewfinder and the review step, and hands the confirmed file to the caller. File names stay Clinic
 * UI metadata (`camera-capture-<time>.<ext>`). Paper-document modes may then run the Clinic enhance step; clinical originals are returned as captured.
 */
export function DocumentCameraSdkDialog({ open, onOpenChange, onCapture, mode }: Props) {
  const { i18n, t } = useTranslation();
  const locale = captureLocaleFromLanguage(i18n.language);
  const text = (k: Parameters<typeof captureText>[1]) => captureText(locale, k);
  const native = shouldUseNativeCameraPicker();
  const [controller, setController] = useState<LiveCameraController | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const runRef = useRef<AbortController | null>(null);
  // callers pass inline functions: keep them in a ref so a parent re-render never restarts the camera
  const callbacks = useRef({ onCapture, onOpenChange });
  useEffect(() => { callbacks.current = { onCapture, onOpenChange }; });
  const snap = useSyncExternalStore(controller ? controller.subscribe.bind(controller) : noopSubscribe, controller ? controller.getSnapshot.bind(controller) : () => IDLE_SNAPSHOT);

  const stop = useCallback(() => {
    runRef.current?.abort();
    runRef.current = null;
    setController(null);
  }, []);

  const start = useCallback(async () => {
    runRef.current?.abort(); // a second tap (blocked chooser) replaces the first attempt inside the new user gesture
    const ac = new AbortController();
    runRef.current = ac;
    setErrorCode(null);
    const requestId = crypto.randomUUID();
    const cap = createClinicWebCapture((c) => setController(c));
    let outcome: CaptureOutcome;
    try {
      outcome = await cap.adapter.captureRaw({ requestId, mode, maxPages: 1, allowGalleryImport: false, locale }, ac.signal);
    } finally {
      if (runRef.current === ac) setController(null);
    }
    const res = await outcomeToFile(outcome, cap.store, () => cap.adapter.release(requestId));
    if (runRef.current !== ac) return; // superseded or closed
    runRef.current = null;
    if (!res.ok) {
      if (!res.cancelled) setErrorCode(res.code ?? "INTERNAL");
      else if (!native) callbacks.current.onOpenChange(false);
      return;
    }
    setProcessing(true);
    try {
      const file = shouldApplyClinicEnhance(mode) ? await enhanceCameraCaptureFile(res.file) : res.file;
      callbacks.current.onCapture(file);
      callbacks.current.onOpenChange(false);
    } catch {
      setErrorCode("INTERNAL");
    } finally {
      setProcessing(false);
    }
  }, [locale, mode, native]);

  useSyncOnChange([open], () => {
    if (!open) {
      setController(null);
      setErrorCode(null);
      setProcessing(false);
    }
  });

  useEffect(() => {
    if (!open) return;
    // Desktop: open the camera now (the dialog text explains it). Phones: the OS camera is opened by the button; one automatic try keeps the old behaviour.
    const timer = window.setTimeout(() => void start(), native ? 150 : 0);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [open, native, start, stop]);

  const state = snap.state;
  const reviewing = state === "REVIEW";
  const showVideo = !native && controller !== null && (state === "REQUESTING" || state === "LIVE");
  const message = errorCode ? captureErrorText(locale, errorCode) : null;
  const originalNotice = !isPaperDocumentMode(mode);

  return (
    <Dialog open={open} onOpenChange={(next) => !processing && onOpenChange(next)}>
      <DialogContent className="max-w-lg" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{t("patients.captureDocument", "Capture document")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {originalNotice ? <p className="text-xs text-muted-foreground">{text("documentCapture.clinicalOriginalNotice")}</p> : null}
          <div aria-live="polite" role="status" className="min-h-5 text-sm text-muted-foreground">
            {state === "REQUESTING" ? text("documentCapture.camera.starting") : null}
            {reviewing ? text("documentCapture.camera.reviewHint") : null}
            {native && !message && !processing ? t("patients.nativeCameraHint", "Your device camera will open to take a photo. Tap below if it did not open automatically.") : null}
            {processing ? t("patients.enhancingCapture", "Enhancing photo quality…") : null}
          </div>
          {message ? <p role="alert" className="text-sm text-destructive">{message}</p> : null}
          {showVideo ? (
            <div className="overflow-hidden rounded-md border border-border bg-black">
              <video ref={(el) => controller?.attach(el as unknown as VideoLike | null)} className="aspect-4/3 w-full object-contain" playsInline muted aria-label={text("documentCapture.camera.title")} />
            </div>
          ) : null}
          {reviewing && snap.previewUrl ? (
            <div className="overflow-hidden rounded-md border border-border bg-black">
              <img src={snap.previewUrl} alt={text("documentCapture.preview")} className="aspect-4/3 w-full object-contain" />
            </div>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={processing} onClick={() => onOpenChange(false)}>
              {text("documentCapture.cancel")}
            </Button>
            {reviewing ? (
              <>
                <Button type="button" variant="outline" className="gap-1" onClick={() => void controller?.retake()}>
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  {text("documentCapture.retake")}
                </Button>
                <Button type="button" className="gap-1" onClick={() => controller?.confirm()}>
                  {text("documentCapture.camera.use")}
                </Button>
              </>
            ) : native || message ? (
              <Button type="button" disabled={processing} className="gap-1" onClick={() => void start()}>
                <Camera className="h-4 w-4" aria-hidden />
                {text("documentCapture.camera.take")}
              </Button>
            ) : (
              <Button type="button" disabled={state !== "LIVE" || processing} className="gap-1" onClick={() => void controller?.shoot()}>
                <Camera className="h-4 w-4" aria-hidden />
                {text("documentCapture.camera.take")}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
