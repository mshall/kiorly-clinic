import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, apiGet } from "@/lib/http";
import { PortalView, type PublicPortal } from "./passport-portal-page";
import { asPortalLocale, PORTAL_LOCALES, LOCALE_LABEL, type PortalLocale } from "./portal-strings";

interface PreviewResponse { preview: true; noindex: true; status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | null; published: boolean; portal: PublicPortal | null; emptyState: { missingFields: string[] } | null }

/** Staff "Preview my page": the real public page component fed by the read-only draft preview endpoint. Never publishes, never writes. */
export function PortalPreviewPage() {
  const { t, i18n } = useTranslation();
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [dark, setDark] = useState(false);
  const [lang, setLang] = useState<PortalLocale>(() => asPortalLocale(i18n.language));
  const q = useQuery({ queryKey: ["passport-portal", "preview"], queryFn: () => apiGet<PreviewResponse>("/api/v1/passport-portal/portal/preview"), retry: false, staleTime: 0, gcTime: 0 });
  const status = q.error instanceof ApiError ? q.error.status : undefined;
  const btn = (on: boolean) => `min-h-11 rounded-md border px-3 text-sm ${on ? "bg-primary text-primary-foreground" : ""}`;
  const missing = q.data?.emptyState?.missingFields ?? [];

  return (
    <div className="space-y-4 p-4" data-testid="portal-preview-page">
      <h1 className="text-xl font-semibold">{t("portalPreview.title")}</h1>
      <div role="alert" className="rounded-md border-2 border-amber-500 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900" data-testid="portal-preview-banner">{t("portalPreview.banner")}</div>
      {q.isPending && <p role="status">…</p>}
      {status === 404 && <p role="status" data-testid="portal-preview-off">{t("portalPreview.off")}</p>}
      {status === 403 && <p role="status" data-testid="portal-preview-denied">{t("portalPreview.denied")}</p>}
      {q.data && (
        <>
          <p className="text-sm" data-testid="portal-preview-status">{q.data.status === null ? "" : q.data.published ? t("portalPreview.published") : t("portalPreview.unpublished")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label={t("portalPreview.device")} className="flex gap-1">
              <button type="button" className={btn(device === "mobile")} aria-pressed={device === "mobile"} onClick={() => setDevice("mobile")}>{t("portalPreview.mobile")}</button>
              <button type="button" className={btn(device === "desktop")} aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>{t("portalPreview.desktop")}</button>
            </div>
            <div role="group" aria-label={t("portalPreview.theme")} className="flex gap-1">
              <button type="button" className={btn(!dark)} aria-pressed={!dark} onClick={() => setDark(false)}>{t("portalPreview.light")}</button>
              <button type="button" className={btn(dark)} aria-pressed={dark} onClick={() => setDark(true)}>{t("portalPreview.dark")}</button>
            </div>
            <div role="group" aria-label={t("portalPreview.language")} className="flex gap-1">
              {PORTAL_LOCALES.map((l) => <button key={l} type="button" lang={l} className={btn(l === lang)} aria-pressed={l === lang} onClick={() => setLang(l)}>{LOCALE_LABEL[l]}</button>)}
            </div>
          </div>
          {q.data.portal === null && (
            <div className="rounded-md border px-3 py-3" data-testid="portal-preview-empty">
              <p className="mb-2 text-sm">{t("portalPreview.empty")}</p>
              <ul className="list-disc ps-5 text-sm">{missing.map((f) => <li key={f}>{t(`portalPreview.f_${f}`, { defaultValue: f })}</li>)}</ul>
            </div>
          )}
          {q.data.portal && missing.length > 0 && <p className="text-xs text-muted-foreground">{t("portalPreview.missing")}: {missing.map((f) => t(`portalPreview.f_${f}`, { defaultValue: f })).join("، ")}</p>}
          {q.data.portal && (
            <div className={`mx-auto overflow-hidden rounded-lg border ${dark ? "dark" : ""}`} style={{ width: device === "mobile" ? 390 : "100%", maxWidth: "100%" }} data-testid="portal-preview-frame">
              <div className="bg-background text-foreground">
                <PortalView key={lang} state="ready" data={q.data.portal} previewMode initialLocale={lang} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
