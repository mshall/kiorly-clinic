// Test-only harness (W330): mounts the REAL ImageCropDialog with a synthetic image and no API, so a browser test can drive react-image-crop.
// Query: ?lng=ar for Arabic (RTL). Results of "Apply crop" are exposed on window.__cropResult for the spec to read.
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import i18n, { ensureLocale } from "@/lib/i18n";
import { LOCALE_DIR, HTML_LANG, toLocaleId } from "@/lib/locales";
import { ImageCropDialog } from "@/components/image-crop-dialog";
import "@/styles/globals.css";

declare global {
  interface Window {
    __cropResult?: { name: string; type: string; size: number; width: number; height: number; crop: { x: number; y: number; width: number; height: number } };
  }
}

/** Synthetic 800x600 image drawn client-side (no patient data): a flat field with a coloured quadrant grid so mirroring would be visible. */
function syntheticImageUrl(): string {
  const c = document.createElement("canvas");
  c.width = 800;
  c.height = 600;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e5e7eb";
  g.fillRect(0, 0, 800, 600);
  g.fillStyle = "#dc2626"; // red top-left marker: must stay top-left in RTL
  g.fillRect(0, 0, 200, 150);
  g.fillStyle = "#2563eb";
  g.fillRect(600, 450, 200, 150);
  return c.toDataURL("image/png");
}

const lng = new URLSearchParams(location.search).get("lng") ?? "en";
const url = syntheticImageUrl();

// eslint-disable-next-line react-refresh/only-export-components -- test-only harness entry, not a hot-reloaded module
function App() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" data-testid="reopen" onClick={() => setOpen(true)}>reopen</button>
      <ImageCropDialog
        open={open}
        onOpenChange={setOpen}
        imageUrl={url}
        fileName="synthetic-photo.png"
        contentType="image/png"
        onApply={async (file, crop) => {
          const bmp = await createImageBitmap(file);
          window.__cropResult = { name: file.name, type: file.type, size: file.size, width: bmp.width, height: bmp.height, crop: { x: crop.x, y: crop.y, width: crop.width, height: crop.height } };
          setOpen(false);
        }}
      />
    </>
  );
}

void (async () => {
  await ensureLocale(lng);
  await i18n.changeLanguage(lng);
  const id = toLocaleId(lng) ?? "en";
  document.documentElement.dir = LOCALE_DIR[id];
  document.documentElement.lang = HTML_LANG[id];
  createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
})();
