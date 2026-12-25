/**
 * Kill switch for the SDK camera dialog (default ON). Build-time: set `VITE_DOCUMENT_CAPTURE_SDK=0` (or `false`, `off`) to fall back to the previous dialog
 * on the next build; unset or any other value keeps the SDK dialog. The server upload kill switch (`DOCUMENT_CAPTURE_UPLOADS`) is separate.
 */
export function isDocumentCaptureSdkEnabled(raw: unknown): boolean {
  if (typeof raw !== "string") return true;
  const v = raw.trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "off" || v === "no");
}
