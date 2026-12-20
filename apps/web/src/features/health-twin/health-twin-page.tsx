/* Health Twin 3D (shared engine E51) for one patient. Registered only when VITE_HEALTH_TWIN=1; off by default. */
import manifest from "@kiorly/health-twin/assets/sagitta-classic-v1.nowasm.manifest.json";
// The WebAssembly-free variant: this app's CSP does not allow 'wasm-unsafe-eval' and is not loosened for it.
import glbUrl from "@kiorly/health-twin/assets/sagitta-classic-v1.nowasm.glb?url";
import { validateManifest, type ModelManifest } from "@kiorly/health-twin/contracts";
import { resolveAssets } from "@kiorly/health-twin/core";
import { AnatomyExplorer, BRAIN_ASSET_NOWASM, brainPlugin, catalogPlugins, createSpecialtyRegistry, modelFromSnapshots, SDK_VERSION, specialtyFlag } from "@kiorly/health-twin/react";
import "@kiorly/health-twin/styles.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { apiDelete, apiGet, apiPost } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";
import { isDarkTheme, useThemeStore } from "@/stores/theme-store";
import { clinicSnapshot, type ClinicPatient, type ClinicSummary, type ClinicTimelineItem } from "./clinic-snapshot";
import { applyMarks, clinicalMarks, marksFor, MODE_TEXT, viewMode, type TwinMarks } from "./marks";
import { RecordList } from "./record-list";

const VIEW_TEXT = { en: { body: "3D view", list: "List view", link: "Link a record here" }, ar: { body: "عرض ثلاثي الأبعاد", list: "عرض القائمة", link: "اربط سجلاً بهذا الموضع" } };
const hasWebGl = () => Boolean(document.createElement("canvas").getContext("webgl2"));

const classic = manifest as unknown as ModelManifest;

// Specialty modules are off unless listed here at build time, e.g. "brain,cardiology". Generic anatomy only: no
// patient imaging is passed to them.
const SPECIALTY_FLAGS = String(import.meta.env.VITE_HEALTH_TWIN_SPECIALTIES ?? "")
  .split(",")
  .filter(Boolean)
  .map((id) => specialtyFlag(id));
const registry = createSpecialtyRegistry();
[brainPlugin(() => () => {}), ...catalogPlugins(() => () => {})].forEach((p) => registry.register(p));
const environment = { coreVersion: SDK_VERSION, enabledFlags: SPECIALTY_FLAGS, permissions: [] };
const assets = `${import.meta.env.BASE_URL}health-twin/`;

export function HealthTwinPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith("ar") ? "ar" : "en";
  const tenantId = useAuthStore((s) => s.user?.tenantId ?? null);
  const providerSpecialty = useAuthStore((s) => s.user?.clinicalSpecialty ?? null);
  const themeId = useThemeStore((s) => s.themeId);

  const patient = useQuery({ queryKey: ["health-twin", id, "patient"], queryFn: () => apiGet<ClinicPatient>(`/api/v1/patients/${id}`) });
  const summary = useQuery({ queryKey: ["health-twin", id, "summary"], queryFn: () => apiGet<ClinicSummary>(`/api/v1/patients/${id}/summary`) });
  const timeline = useQuery({
    queryKey: ["health-twin", id, "timeline"],
    queryFn: () => apiGet<{ items: ClinicTimelineItem[] }>(`/api/v1/patients/${id}/timeline?types=VISIT,OPERATION,DOCUMENT&limit=40`),
  });

  // Off (403), no consent or no clinical role: the view stays reference anatomy plus the record list.
  const marksKey = ["health-twin", tenantId, id, "marks"];
  const marksQuery = useQuery({
    queryKey: marksKey,
    queryFn: () => apiGet<TwinMarks>(`/api/v1/patients/${id}/health-twin/marks`),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const authorized = tenantId && !marksQuery.isError ? marksFor(marksQuery.data, tenantId, id) : undefined;
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: marksKey });
  const confirm = useMutation({ mutationFn: (body: object) => apiPost(`/api/v1/patients/${id}/health-twin/confirmations`, body), onSuccess: refresh });
  const withdraw = useMutation({ mutationFn: (confirmationId: string) => apiDelete(`/api/v1/patients/${id}/health-twin/confirmations/${confirmationId}`), onSuccess: refresh });
  const [webGl] = useState(hasWebGl);
  const [view, setView] = useState<{ patient: string; list: boolean; structureId?: string }>({ patient: id, list: !webGl });
  // A patient switch starts again: nothing picked on one patient carries to the next.
  if (view.patient !== id) setView({ patient: id, list: !webGl });

  const asset = useMemo(() => resolveAssets(classic, { classic: glbUrl }, window.location.href), []);
  const model = useMemo(() => {
    if (!patient.data || !tenantId || summary.isPending || timeline.isPending) return null;
    const snapshot = clinicSnapshot({
      tenantId,
      patientId: id,
      patient: patient.data,
      summary: summary.data,
      timeline: timeline.data?.items,
      locale,
      now: new Date().toISOString(),
    });
    const known = new Set(asset.manifest.structures.map((s) => s.anatomyId));
    const marked = authorized ? applyMarks(snapshot, authorized.marks, known, locale) : snapshot;
    return { snapshot: marked, dashboard: modelFromSnapshots([marked], asset.manifest, locale) };
  }, [patient.data, summary.data, summary.isPending, timeline.data, timeline.isPending, tenantId, id, locale, asset, authorized]);
  const structures = useMemo(
    () => asset.manifest.structures.map((s) => ({ id: s.anatomyId, name: (locale === "ar" && s.name.ar) || s.name.en })).sort((a, b) => a.name.localeCompare(b.name, locale)),
    [asset, locale],
  );

  if (patient.isError || validateManifest(asset.manifest).length)
    return (
      <p role="alert" className="p-6 text-sm text-red-700">
        {t("common.error", { defaultValue: "Something went wrong" })}
      </p>
    );
  if (!model || !tenantId) return <p className="p-6 text-sm opacity-70">{t("common.loading", { defaultValue: "Loading…" })}</p>;

  const canConfirm = authorized?.canConfirm === true;
  const failed = confirm.isError || withdraw.isError;
  return (
    <div className="flex flex-col" style={{ height: "calc(100dvh - 7rem)", minHeight: 560 }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 text-xs" dir={locale === "ar" ? "rtl" : "ltr"}>
        <p role="status" data-testid="health-twin-mode">{MODE_TEXT[locale][viewMode(model.snapshot)]}</p>
        {webGl ? (
          <button type="button" className="rounded border px-2 py-0.5" onClick={() => setView({ patient: id, list: !view.list })}>
            {view.list ? VIEW_TEXT[locale].body : VIEW_TEXT[locale].list}
          </button>
        ) : null}
      </div>
      {failed ? <p role="alert" className="px-3 text-xs text-red-700">{t("common.error", { defaultValue: "Something went wrong" })}</p> : null}
      <div className="min-h-0 flex-1">
        {view.list ? (
          <RecordList
            key={`${tenantId}:${id}`}
            snapshot={model.snapshot}
            marks={authorized?.marks ?? []}
            locale={locale}
            structures={structures}
            structureId={view.structureId}
            onConfirm={canConfirm ? (record) => confirm.mutate(record) : undefined}
            onWithdraw={canConfirm ? (confirmationId) => withdraw.mutate(confirmationId) : undefined}
            busy={confirm.isPending || withdraw.isPending}
          />
        ) : (
          <AnatomyExplorer
            contextKey={`${tenantId}:${id}`}
            specialty={providerSpecialty}
            registry={registry}
            environment={environment}
            specialtyBaseUrl={`${assets}specialties/`}
            brain={{ assetBaseUrl: `${assets}models/`, asset: BRAIN_ASSET_NOWASM }}
            clinical={authorized ? clinicalMarks(authorized, locale) : undefined}
            body={{
              manifest: asset.manifest,
              assetBaseUrl: asset.assetBaseUrl,
              model: model.dashboard,
              config: { locale, theme: isDarkTheme(themeId) ? "dark" : "light" },
              actions: {
                onBack: () => navigate(`/patients/${id}`),
                ...(canConfirm
                  ? { structureActions: (structureId: string) => [{ label: VIEW_TEXT[locale].link, onSelect: () => setView({ patient: id, list: true, structureId }) }] }
                  : {}),
              },
            }}
          />
        )}
      </div>
      <p className="px-3 py-1 text-xs opacity-70" dir="ltr">
        Anatomy: BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International.
      </p>
    </div>
  );
}
