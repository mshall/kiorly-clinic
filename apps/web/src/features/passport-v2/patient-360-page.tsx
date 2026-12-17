import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { ApiError, apiDownload, apiGet } from "@/lib/http";
import { useClinicsQuery } from "@/lib/api-hooks";
import { asP360Locale, fieldLabel, fieldValue, HIDDEN_FIELDS, p360IsRtl, P360_LOCALES, P360_REVIEW_PENDING, P360_STRINGS, type P360Locale, type P360Strings } from "./patient-360-strings";

interface Overview {
  overview: {
    roleGroup: string; navigation: (keyof P360Strings)[];
    sections: Record<string, { items: Record<string, unknown>[]; provenanceCounts: Record<string, number>; lastUpdate: string | null } | undefined>;
  };
  patient: { id: string; mrn: string; name: string };
}

/**
 * Staff Patient 360 at /passport-v2/patient360/:patientId?clinicId=. Everything shown is what the server returned for this role and facility; the page
 * never decides visibility. Refresh re-reads from the server (read-back). Export downloads the same projection, print prints this page.
 */
export function Patient360Page() {
  const { patientId = "" } = useParams();
  const [sp, setSp] = useSearchParams();
  const clinicId = sp.get("clinicId") ?? "";
  const [locale, setLocale] = useState<P360Locale>(() => asP360Locale(typeof navigator === "undefined" ? "en" : navigator.language));
  const s = P360_STRINGS[locale];
  const clinics = useClinicsQuery();
  const q = useQuery({ queryKey: ["passport-v2-360", patientId, clinicId], queryFn: () => apiGet<Overview>(`/api/v1/passport-v2-g2/patient360/${encodeURIComponent(patientId)}?clinicId=${encodeURIComponent(clinicId)}`), enabled: Boolean(patientId && clinicId), retry: false });
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = p360IsRtl(locale) ? "rtl" : "ltr"; }, [locale]);
  const denied = q.error instanceof ApiError && (q.error.status === 403 || q.error.status === 404);

  return (
    <main id="p360-main" className="mx-auto max-w-4xl px-4 py-6" dir={p360IsRtl(locale) ? "rtl" : "ltr"} data-testid="patient-360-page">
      <a href="#p360-content" className="sr-only focus:not-sr-only focus:underline">{s.skip}</a>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-xl font-semibold">{s.title}</h1>
        <div role="group" aria-label={s.language} className="flex gap-1">
          {P360_LOCALES.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => setLocale(l)} className="min-h-11 min-w-11 rounded-md border px-3 text-sm">{l.toUpperCase()}</button>)}
        </div>
      </header>
      {P360_REVIEW_PENDING.includes(locale) && <p className="mb-2 text-xs text-slate-600 print:hidden" lang="en">Machine translation, review pending.</p>}
      <div className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col text-sm">{s.facility}
          <select className="min-h-11 rounded-md border px-2" value={clinicId} onChange={(e) => setSp(e.target.value ? { clinicId: e.target.value } : {})}>
            <option value="">{s.choose}</option>
            {(clinics.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
          </select>
        </label>
        <button type="button" className="min-h-11 rounded-md border px-3" disabled={!clinicId} onClick={() => void q.refetch()}>{s.refresh}</button>
        <button type="button" className="min-h-11 rounded-md border px-3" disabled={!q.data} onClick={() => void apiDownload(`/api/v1/passport-v2-g2/patient360/${encodeURIComponent(patientId)}/export?clinicId=${encodeURIComponent(clinicId)}`, "patient-360.json")}>{s.export}</button>
        <button type="button" className="min-h-11 rounded-md border px-3" disabled={!q.data} onClick={() => window.print()}>{s.print}</button>
      </div>
      <div id="p360-content" aria-live="polite">
        {!clinicId ? <p>{s.choose}</p> : q.isLoading ? <p>{s.loading}</p> : denied ? <p role="alert">{s.denied}</p> : q.isError ? <p role="alert">{s.error}</p> : q.data ? (
          <>
            <p className="mb-1 font-medium">{q.data.patient.name} ({q.data.patient.mrn})</p>
            <p className="mb-3 text-sm text-slate-700">{s.role}: {q.data.overview.roleGroup}. {s.hiddenNote}</p>
            {q.data.overview.navigation.map((sec) => {
              const d = q.data.overview.sections[sec];
              return (
                <section key={sec} aria-labelledby={`p360-${sec}`} className="mb-4 rounded-md border p-3">
                  <h2 id={`p360-${sec}`} className="font-medium">{s[sec]}</h2>
                  {d?.lastUpdate && <p className="text-xs text-slate-600">{s.lastUpdate}: {d.lastUpdate}</p>}
                  {!d || d.items.length === 0 ? <p className="text-sm">{s.empty}</p> : (
                    <ul className="mt-2 space-y-2">
                      {d.items.map((it) => (
                        <li key={String(it.id)} className="text-sm">
                          <strong>{String(it.label ?? "")}</strong> <span className="text-xs">({s.provenance}: {s[it.provenance as "SELF_REPORTED"] ?? String(it.provenance)}, {String(it.source ?? "")})</span>
                          <dl className="grid grid-cols-[max-content_1fr] gap-x-3">
                            {Object.entries(it).filter(([k]) => !HIDDEN_FIELDS.has(k) && !["label", "provenance", "source", "updatedAt"].includes(k)).map(([k, v]) => (<><dt key={`${k}-t`} className="text-slate-600">{fieldLabel(k)}</dt><dd key={`${k}-d`}>{fieldValue(v)}</dd></>))}
                          </dl>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </>
        ) : null}
      </div>
    </main>
  );
}
