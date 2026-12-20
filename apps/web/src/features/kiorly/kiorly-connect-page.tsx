import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Clock, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useClinicsQuery } from "@/lib/api-hooks";
import { ApiError, apiPost, apiPut } from "@/lib/http";
import { MarketplaceConnectPassportCard } from "./kiorly-connect-passport-card";
import { EnrolmentCodeField } from "./kx-enrolment-code";
import "./kiorly-connect-i18n";
import type { ConnectDto, ConnectStepDto, ConnectStepStatus } from "./kiorly-connect-types";
import { connectKey, useMarketplaceConnect } from "./kiorly-connect-hooks";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

const ICON: Record<ConnectStepStatus, typeof CheckCircle2> = { done: CheckCircle2, action_needed: AlertCircle, waiting_kiorly: Clock, blocked: Lock };
const TONE: Record<ConnectStepStatus, string> = { done: "text-emerald-700 dark:text-emerald-400", action_needed: "text-amber-700 dark:text-amber-400", waiting_kiorly: "text-sky-700 dark:text-sky-400", blocked: "text-muted-foreground" };


function detailText(t: TFunction, s: ConnectStepDto): string {
  const d = (s.detail ?? {}) as Record<string, number | string[]>;
  if (s.key === "credentials") {
    return [
      t("kiorlyConnect.detail.verified", d),
      Number(d.pending) > 0 ? t("kiorlyConnect.detail.pending", d) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (s.key === "appointment_types") return t("kiorlyConnect.detail.bookable", { withFee: d.withFee });
  if (s.key === "availability" || s.key === "profile") return t("kiorlyConnect.detail.doctors", d);
  if (s.key === "live") return t("kiorlyConnect.detail.live", d);
  return "";
}
function feeText(feeCard: ConnectDto["feeCard"], locale: string): string | null {
  const rows = (feeCard?.rates ?? feeCard?.items ?? (feeCard?.defaultRate ? [feeCard.defaultRate] : [])) as Array<{ specialty: string | null; feeType: string; amount: string | null; percent: string | null }>;
  const r = rows.find((x) => x.specialty == null) ?? rows[0];
  if (!r) return null;
  const cur = feeCard?.currency ?? "EGP";
  if (r.feeType === "PERCENT" && r.percent) return `${new Intl.NumberFormat(locale).format(Number(r.percent))}%`;
  if (r.amount) return `${cur} ${new Intl.NumberFormat(locale).format(Number(r.amount))}`;
  return null;
}

function TermsCard({ data, clinicId }: { data: ConnectDto; clinicId: string }) {
  const { t, i18n } = useTranslation(); const qc = useQueryClient(); const [ack, setAck] = useState(false);
  const fee = feeText(data.feeCard, i18n.language);
  const save = useMutation({
    mutationFn: () => apiPut<ConnectDto>("/api/v1/kiorly/connect/consent", { clinicId, termsVersion: data.termsVersion, feeAcknowledged: true }),
    onSuccess: (d) => { qc.setQueryData(connectKey(clinicId), d); toast.success(t("kiorlyConnect.terms.accepted")); },
    onError: (e) => toast.error(e instanceof ApiError ? t(`kiorlyConnect.err.${(e as ApiError & { code?: string }).code ?? ""}`, { defaultValue: e.message }) : String(e)),
  });
  return (
    <Card data-testid="connect-terms">
      <CardHeader className="space-y-1.5"><CardTitle className="text-base">{t("kiorlyConnect.terms.title")}</CardTitle><CardDescription>{t("kiorlyConnect.terms.body", { version: `\u2066${data.termsVersion.replace(/-/g, "\u2011")}\u2069` })}</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm" data-testid="connect-fee-text">{fee ? t("kiorlyConnect.terms.fee", { fee: `\u2066${fee}\u2069` }) : t("kiorlyConnect.terms.feeUnconfigured")}</p>
        {data.consent?.feeAcknowledged ? <p className="text-sm text-emerald-700 dark:text-emerald-400" data-testid="connect-consent-done">{t("kiorlyConnect.terms.accepted")} · {new Date(data.consent.at).toLocaleDateString(i18n.language)}</p> : (
          <>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="connect-ack" />{t("kiorlyConnect.terms.ack")}</label>
            <Button disabled={!ack || !fee || save.isPending} onClick={() => save.mutate()} data-testid="connect-accept">{t("kiorlyConnect.terms.accept")}</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Connect to Kiorly wizard (ADR-040, Clinic + Nurse edition): a checklist computed by the API from real state, one deep link per fix. */
export function MarketplaceConnectPage() {
  const { t, i18n } = useTranslation(); const qc = useQueryClient();
  const clinics = useClinicsQuery(); const [clinicId, setClinicId] = useState("");
  useSyncOnChange([clinicId, clinics.data?.[0]?.id], () => { if (!clinicId && clinics.data?.length) setClinicId(clinics.data[0]!.id); });
  const q = useMarketplaceConnect(clinicId); const [code, setCode] = useState("");
  const request = useMutation({
    mutationFn: () => apiPost<ConnectDto>("/api/v1/kiorly/connect/request", { clinicId, ...(code.trim() ? { enrolmentCode: code.trim() } : {}) }),
    onSuccess: (d) => { setCode(""); qc.setQueryData(connectKey(clinicId), d); toast.success(t("kiorlyConnect.requested")); },
    onError: (e) => toast.error(e instanceof ApiError ? t(`kiorlyConnect.err.${(e as ApiError & { code?: string }).code ?? ""}`, { defaultValue: e.message }) : String(e)),
  });
  const refresh = useMutation({ mutationFn: () => apiPost<ConnectDto>("/api/v1/kiorly/connect/refresh", { clinicId }), onSuccess: (d) => qc.setQueryData(connectKey(clinicId), d) });
  const pause = useMutation({
    mutationFn: (v: { id: string; paused: boolean }) => apiPost(`/api/v1/marketplace/listings/${v.id}/pause?paused=${v.paused}`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: connectKey(clinicId) }),
  });
  const d = q.data;
  const link = (s: ConnectStepDto) => {
    if (s.key === "profile") { const x = d?.doctors.find((y) => y.profilePercent < 80) ?? d?.doctors[0]; if (x) return `/clinics/${clinicId}/kiorly-listings/${x.listingId}/profile`; }
    return s.link ? s.link.replace(":clinicId", clinicId) : undefined;
  };
  return (
    <div className="space-y-6" data-testid="kiorly-connect">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl"><h1 className="text-2xl font-semibold tracking-tight">{t("kiorlyConnect.title")}</h1><p className="text-sm text-muted-foreground">{t("kiorlyConnect.subtitle")}</p></div>
        {clinics.data && clinics.data.length > 1 ? (
          <select aria-label={t("kiorlyTab.clinic", "Branch")} className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
            {clinics.data.map((c) => <option key={c.id} value={c.id}>{i18n.language.startsWith("ar") ? c.nameAr || c.nameEn : c.nameEn}</option>)}
          </select>
        ) : null}
      </div>
      {q.isError ? <p className="text-sm text-destructive">{t("kiorlyTab.loadError", "Kiorly settings are available to clinic owners and managers.")}</p> : null}
      {d?.legacy ? <p className="rounded-xl border p-4 text-sm" data-testid="connect-legacy">{t("kiorlyConnect.legacy")}</p> : null}
      {d && !d.legacy ? (
        <>
          <div role="progressbar" aria-valuenow={d.progress} aria-valuemin={0} aria-valuemax={100} aria-label={t("kiorlyConnect.progress")} data-testid="connect-progress">
            <div className="mb-1 flex items-center justify-between text-sm"><span>{t("kiorlyConnect.progress")} · <b data-testid="connect-status">{t(`kiorlyConnect.status.${d.status}`)}</b></span><b>{d.progress}%</b></div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${d.progress}%` }} /></div>
          </div>
          {["CHANGES_REQUESTED", "REJECTED", "PAUSED"].includes(d.status) ? <p role="status" className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm" data-testid="connect-decision">{t(`kiorlyConnect.decision.${d.status}`)}</p> : null}
          <ol className="space-y-3" data-testid="connect-steps">
            {d.steps.map((s, i) => {
              const Icon = ICON[s.status]; const href = link(s); const dt = detailText(t, s);
              const missing = s.key === "profile" ? ((s.detail?.missing ?? []) as string[]) : [];
              return (
                <li key={s.key} data-testid={`connect-step-${s.key}`} data-status={s.status} className="flex flex-wrap items-start gap-3 rounded-2xl border bg-card p-4">
                  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${TONE[s.status]}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><b>{i + 1}. {t(`kiorlyConnect.step.${s.key}.title`)}</b>{s.optional ? <span className="rounded-full border px-2 text-xs text-muted-foreground">{t("kiorlyConnect.optional")}</span> : null}<span className={`text-xs font-medium ${TONE[s.status]}`}>{t(`kiorlyConnect.state.${s.status}`)}</span></div>
                    <p className="text-sm text-muted-foreground">{t(`kiorlyConnect.step.${s.key}.hint`)}</p>
                    {dt ? <p className="mt-1 text-xs text-muted-foreground">{dt}</p> : null}
                    {missing.length && s.status !== "done" ? <p className="mt-1 text-xs">{t("kiorlyConnect.missingLabel")}: {missing.map((m) => t(`kiorlyConnect.missing.${m}`)).join(", ")}</p> : null}
                  </div>
                  {href && s.status !== "done" && s.status !== "waiting_kiorly" && s.key !== "request" ? <Button asChild size="sm" variant="outline"><Link to={href}>{t("kiorlyConnect.fix")}</Link></Button> : null}
                  {s.key === "request" && (s.status === "action_needed" || (s.status === "waiting_kiorly" && d.status !== "REQUESTED")) ? <Button size="sm" disabled={!d.canRequest || request.isPending || (!!d.enrolmentCodeRequired && !code.trim())} onClick={() => request.mutate()} data-testid="connect-request">{t("kiorlyConnect.request")}</Button> : null}
                  {s.key === "request" && d.enrolmentCodeRequired && d.canRequest ? <div className="basis-full ps-8"><EnrolmentCodeField value={code} onChange={setCode} /></div> : null}
                </li>
              );
            })}
          </ol>
          {d.steps.find((s) => s.key === "consent")?.status !== "done" || d.consent ? <TermsCard data={d} clinicId={clinicId} /> : null}
          <Card data-testid="connect-doctors">
            <CardHeader className="space-y-1.5"><CardTitle className="text-base">{t("kiorlyConnect.doctors")}</CardTitle><CardDescription>{t("kiorlyConnect.pauseTitle")}</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {d.doctors.map((x) => (
                <div key={x.listingId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm" data-testid={`connect-doctor-${x.listingId}`} data-ready={x.ready}>
                  <div className="min-w-0"><b dir="auto">{x.name}</b>
                    <div className="text-xs text-muted-foreground">{t("kiorlyConnect.doctor.verification")}: {t(`kiorlyConnect.doctor.verif.${x.verification}`, { defaultValue: x.verification })} · {t("kiorlyConnect.doctor.availability")}: {x.hasAvailability ? "✓" : "✗"} · {t("kiorlyConnect.doctor.profile")}: {x.profilePercent}% · {t("kiorlyConnect.doctor.status")}: {t(`kiorlyConnect.doctor.listing.${x.status}`, { defaultValue: x.status })}</div></div>
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline"><Link to={`/clinics/${clinicId}/kiorly-listings/${x.listingId}/profile`}>{t("kiorlyConnect.fix")}</Link></Button>
                    {x.status === "LIVE" ? <Button size="sm" variant="outline" disabled={pause.isPending} onClick={() => pause.mutate({ id: x.listingId, paused: true })}>{t("kiorlyConnect.pause")}</Button> : null}
                    {x.status === "PAUSED" && x.pausedReason === "owner" ? <Button size="sm" variant="outline" disabled={pause.isPending} onClick={() => pause.mutate({ id: x.listingId, paused: false })}>{t("kiorlyConnect.resume")}</Button> : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          {d.status === "APPROVED" && d.steps.find((s) => s.key === "live")?.status === "done" ? <MarketplaceConnectPassportCard /> : null}
          {["REQUESTED", "CHANGES_REQUESTED", "REJECTED", "PAUSED"].includes(d.status) ? <Button variant="ghost" size="sm" onClick={() => refresh.mutate()} disabled={refresh.isPending}><RefreshCw aria-hidden="true" />{t("kiorlyConnect.refresh")}</Button> : null}
        </>
      ) : null}
    </div>
  );
}
