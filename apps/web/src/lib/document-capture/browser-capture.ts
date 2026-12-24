import {
  createDomWebHost, createLiveCameraPort, createWebCapture,
  type DomEnv, type LiveCameraController, type LiveCameraEnv, type WebCapture, type WebHost,
} from "@kiorly/document-capture/web";
import { shouldUseNativeCameraPicker } from "@/lib/platform";

/**
 * Builds the SDK web capture for this browser. Phones keep the OS camera (file input, `cameraCapture` true); desktop browsers get the SDK live camera,
 * shown by the dialog through `present`. Nothing here encodes or edits an image.
 */
export function createClinicWebCapture(present: (controller: LiveCameraController) => void): WebCapture {
  const base = createDomWebHost({ document, URL, Blob, cameraCapture: shouldUseNativeCameraPicker() } as unknown as DomEnv);
  const liveEnv: LiveCameraEnv = {
    mediaDevices: navigator.mediaDevices as unknown as LiveCameraEnv["mediaDevices"],
    ImageCapture: (window as unknown as { ImageCapture?: LiveCameraEnv["ImageCapture"] }).ImageCapture,
    createCanvas: () => document.createElement("canvas") as unknown as ReturnType<LiveCameraEnv["createCanvas"]>,
  };
  const host: WebHost = { ...base, liveCamera: createLiveCameraPort({ env: liveEnv, host: base, present }) };
  return createWebCapture({ host, random: { bytes: (n) => crypto.getRandomValues(new Uint8Array(n)) } });
}
