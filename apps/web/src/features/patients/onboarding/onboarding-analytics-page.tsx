import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isFlagOn, useEffectiveFlags } from "@/features/flags/use-effective-flags";
import { useClinicsQuery } from "@/lib/api-hooks";
import { nativeSelectClassName } from "@/lib/form-control-styles";
import { localeForLanguage } from "@/lib/locale-display";
import { FLAG_ONBOARDING_ANALYTICS, getAnalytics } from "./onb-api";
import "./onboarding-i18n";

const day = (d: Date) => d.toISOString().slice(0, 10);

function fmtPct(v: number | null, lang: string) {
  return v === null ? "-" : new Intl.NumberFormat(localeForLanguage(lang), { style: "percent", maximumFractionDigits: 1 }).format(v);
}
function fmtMs(v: number | null) {
  if (v === null) return "-";
  const s = Math.round(v / 1000);
  return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`;
}

function Tile({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId: string }) {
  return (
    <div className="rounded-xl border bg-card p-4" data-testid={testId}>
      <p className="text-xs text-foreground/80">{label}</p>
      <p className="text-2xl font-semibold ltr-nums">{value}</p>
      {hint ? <p className="text-xs text-foreground/80">{hint}</p> : null}
    </div>
  );
}

/** One accent hue, direct value labels, bars anchored to the baseline. The same numbers are in the table below, so colour never carries meaning alone. */
function Bars({ title, rows, testId, emptyLabel }: { title: string; rows: Array<{ label: string; value: number }>; testId: string; emptyLabel: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="rounded-xl border bg-card p-4" data-testid={testId}>
      <figcaption className="mb-3 text-sm font-semibold">{title}</figcaption>
      {rows.length === 0 || rows.every((r) => r.value === 0) ? <p className="text-sm text-foreground/80">{emptyLabel}</p> : (
        <ul className="space-y-2" role="list">
          {rows.map((r) => (
            <li key={r.label} className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate text-foreground/80">{r.label}</span>
              <span className="h-3 rounded-e-sm bg-muted" aria-hidden>
                <span className="block h-3 rounded-e-sm" style={{ width: `${(r.value / max) * 100}%`, background: "var(--kx-chart-1)" }} />
              </span>
              <span className="ltr-nums font-medium">{r.value.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

/** Aggregates only. No patient is ever listed. */
export function OnboardingAnalyticsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { data: flags, isPending: flagsPending } = useEffectiveFlags();
  const { data: clinics = [] } = useClinicsQuery();
  const [from, setFrom] = useState(() => day(new Date(Date.now() - 29 * 86_400_000)));
  const [to, setTo] = useState(() => day(new Date()));
  const [clinicId, setClinicId] = useState("");
  const on = isFlagOn(flags, FLAG_ONBOARDING_ANALYTICS);
  const q = useQuery({ queryKey: ["onboarding-analytics", from, to, clinicId], queryFn: () => getAnalytics({ from, to, clinicId: clinicId || undefined }), enabled: on, retry: false });
  const a = q.data;
  const ch = (c: string) => t(`onb.analytics.channels.${c}`, { defaultValue: c });

  return (
    <div className="space-y-6" data-testid="onboarding-analytics-page">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("onb.analytics.title")}</h1>
        <p className="text-foreground/80">{t("onb.analytics.subtitle")}</p>
      </div>
      {!flagsPending && !on ? <p className="text-sm text-foreground/80" role="status" data-testid="analytics-flag-off">{t("onb.analytics.flagOff")}</p> : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5"><Label htmlFor="an-from">{t("onb.analytics.from")}</Label><Input id="an-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="an-to">{t("onb.analytics.to")}</Label><Input id="an-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="an-branch">{t("onb.analytics.branch")}</Label>
          <select id="an-branch" className={nativeSelectClassName} value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
            <option value="">{t("onb.analytics.allBranches")}</option>
            {clinics.map((c) => <option key={c.id} value={c.id}>{lang.startsWith("ar") && c.nameAr ? c.nameAr : c.nameEn}</option>)}
          </select>
        </div>
      </div>
      {q.isError ? <p className="text-sm text-destructive" role="alert">{t("onb.analytics.loadError")}</p> : null}
      {a ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile testId="kpi-registrations" label={t("onb.analytics.kpi.registrations")} value={a.registrations.toLocaleString()} hint={t("onb.analytics.kpiHint.registrations")} />
            <Tile testId="kpi-completion" label={t("onb.analytics.kpi.completion")} value={fmtPct(a.completionRate, lang)} hint={t("onb.analytics.kpiHint.completion")} />
            <Tile testId="kpi-abandonment" label={t("onb.analytics.kpi.abandonment")} value={fmtPct(a.abandonmentRate, lang)} hint={t("onb.analytics.kpiHint.abandonment")} />
            <Tile testId="kpi-duration" label={t("onb.analytics.kpi.duration")} value={fmtMs(a.duration.p50Ms)} hint={t("onb.analytics.kpiHint.duration", { p95: fmtMs(a.duration.p95Ms) })} />
            <Tile testId="kpi-duplicate" label={t("onb.analytics.kpi.duplicate")} value={fmtPct(a.duplicateDetection.rate, lang)} hint={t("onb.analytics.kpiHint.duplicate")} />
            <Tile testId="kpi-confirmed" label={t("onb.analytics.kpi.confirmed")} value={fmtPct(a.duplicateDetection.confirmedRate, lang)} hint={t("onb.analytics.kpiHint.confirmed")} />
            <Tile testId="kpi-correction" label={t("onb.analytics.kpi.correction")} value={fmtPct(a.correction.rate, lang)} hint={t("onb.analytics.kpiHint.correction")} />
            <Tile testId="kpi-qr" label={t("onb.analytics.kpi.qr")} value={fmtPct(a.qr.completionRate, lang)} hint={t("onb.analytics.kpiHint.qr", { done: a.qr.completed, started: a.qr.started })} />
            <Tile testId="kpi-whatsapp" label={t("onb.analytics.kpi.whatsapp")} value={fmtPct(a.whatsapp.conversionRate, lang)} hint={t("onb.analytics.kpiHint.whatsapp", { done: a.whatsapp.completed, sent: a.whatsapp.invitesCreated })} />
            <Tile testId="kpi-import" label={t("onb.analytics.kpi.importSuccess")} value={fmtPct(a.import.successRate, lang)} hint={t("onb.analytics.kpiHint.importSuccess", { failed: a.import.failed })} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Bars testId="chart-channel" title={t("onb.analytics.charts.channel")} emptyLabel={t("onb.analytics.noData")} rows={a.byChannel.map((c) => ({ label: ch(c.channel), value: c.created }))} />
            <Bars testId="chart-branch" title={t("onb.analytics.charts.branch")} emptyLabel={t("onb.analytics.noData")} rows={a.byBranch.map((b) => ({ label: b.name ?? "-", value: b.created }))} />
            <Bars testId="chart-funnel" title={t("onb.analytics.charts.funnel")} emptyLabel={t("onb.analytics.noData")} rows={[
              { label: t("onb.analytics.funnel.started"), value: a.totals.started }, { label: t("onb.analytics.funnel.completed"), value: a.totals.completed },
              { label: t("onb.analytics.funnel.created"), value: a.totals.createdPatients }, { label: t("onb.analytics.funnel.abandoned"), value: a.totals.abandoned }, { label: t("onb.analytics.funnel.failed"), value: a.totals.failed },
            ]} />
            <Bars testId="chart-origin" title={t("onb.analytics.charts.origin")} emptyLabel={t("onb.analytics.noData")} rows={[
              { label: t("onb.analytics.origin.kiorly"), value: a.origin.kiorly }, { label: t("onb.analytics.origin.standalone"), value: a.origin.standalone }, { label: t("onb.analytics.origin.unknown"), value: a.origin.unknown },
            ]} />
            <Bars testId="chart-invites" title={t("onb.analytics.charts.invites")} emptyLabel={t("onb.analytics.noData")} rows={(["invitesCreated", "sent", "delivered", "opened", "completed", "expired", "failed"] as const).map((k) => ({ label: t(`onb.analytics.invites.${k}`), value: a.whatsapp[k] }))} />
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">{t("onb.analytics.table")}</CardTitle><CardDescription>{t("onb.analytics.tableHint")}</CardDescription></CardHeader>
            <CardContent>
              <Table data-testid="analytics-table">
                <TableHeader><TableRow>
                  <TableHead>{t("onb.analytics.channel")}</TableHead><TableHead>{t("onb.analytics.started")}</TableHead><TableHead>{t("onb.analytics.completed")}</TableHead><TableHead>{t("onb.analytics.created")}</TableHead><TableHead>{t("onb.analytics.rate")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {a.byChannel.length === 0 ? <TableRow><TableCell colSpan={5} className="text-foreground/80">{t("onb.analytics.noData")}</TableCell></TableRow> : a.byChannel.map((c) => (
                    <TableRow key={c.channel}><TableCell>{ch(c.channel)}</TableCell><TableCell className="ltr-nums">{c.started}</TableCell><TableCell className="ltr-nums">{c.completed}</TableCell><TableCell className="ltr-nums">{c.created}</TableCell><TableCell className="ltr-nums">{fmtPct(c.completionRate, lang)}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="mt-3 text-xs text-foreground/80">{t("onb.analytics.definitions")} {t("onb.analytics.estimated")}</p>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
