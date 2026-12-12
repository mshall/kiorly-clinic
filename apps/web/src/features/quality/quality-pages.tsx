import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/http";
import { EmptyBlock, ErrorBlock, Field, LoadingBlock, PageShell, PatientPicker, selectClass, StatusPill, type PatientLite } from "../nurse/nurse-shared";
import { fmtDate, fmtDateTime, useErrorText } from "../nurse/nurse-shared-utils";

/**
 * FC-WC (founder, 4 Dec 2026): pages for the shared rows opened to every clinic. New pages only; the API (`/clinic/wc/*`) decides who may see what.
 *  S08 quality: answers come from the Kiorly survey page (public feedback is collected once, by Kiorly); low scores open complaints for the manager.
 *  S12 credential expiry alerts. S19 patient data requests.
 */
const BASE = "/api/v1/clinic/wc";

type Ticket = { id: string; appointmentId: string; state: string; nps: number | null; comment: string | null; source: string; ackOverdue: boolean; resolveOverdue: boolean };
type Summary = { windowDays: number; nps: { n: number; nps: number | null }; csatBps: number | null; responses: { total: number; fromKiorexSurvey: number; lowScore: number }; openTickets: Ticket[] };

export function QualityPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const errText = useErrorText();
  const q = useQuery({ queryKey: ["clinic-wc", "feedback"], queryFn: () => apiGet<Summary>(`${BASE}/feedback/summary`) });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const move = useMutation({
    mutationFn: (x: { id: string; to: string }) => apiPost(`${BASE}/feedback/${x.id}/ticket`, { to: x.to, note: notes[x.id] || undefined }),
    onSuccess: () => { toast.success(t("quality.ticketMoved")); void qc.invalidateQueries({ queryKey: ["clinic-wc", "feedback"] }); },
    onError: (e) => toast.error(errText(e)),
  });
  return (
    <PageShell title={t("quality.title")} subtitle={t("quality.subtitle")} testId="quality-page">
      {q.isLoading ? <LoadingBlock /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => void q.refetch()} /> : q.data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label={t("quality.nps")} value={q.data.nps.nps == null ? "—" : String(q.data.nps.nps)} hint={t("quality.responses", { count: q.data.nps.n })} />
            <Stat label={t("quality.satisfaction")} value={q.data.csatBps == null ? "—" : `${Math.round(q.data.csatBps / 100)}%`} hint={t("quality.lastDays", { days: q.data.windowDays })} />
            <Stat label={t("quality.lowScores")} value={String(q.data.responses.lowScore)} hint={t("quality.fromKiorex", { count: q.data.responses.fromKiorexSurvey })} />
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">{t("quality.openComplaints")}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {q.data.openTickets.length === 0 ? <EmptyBlock message={t("quality.noComplaints")} /> : q.data.openTickets.map((tk) => (
                <div key={tk.id} className="space-y-2 rounded-xl border p-3" data-testid="quality-ticket">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={tk.state === "OPEN" ? "bad" : "warn"}>{t(`quality.state.${tk.state}`)}</StatusPill>
                    {tk.nps != null ? <span className="text-sm ltr-nums">{t("quality.score", { score: tk.nps })}</span> : null}
                    {tk.ackOverdue ? <StatusPill tone="bad">{t("quality.ackOverdue")}</StatusPill> : null}
                    {tk.resolveOverdue ? <StatusPill tone="bad">{t("quality.resolveOverdue")}</StatusPill> : null}
                  </div>
                  {tk.comment ? <p className="whitespace-pre-wrap text-sm" dir="auto">{tk.comment}</p> : null}
                  <Field label={t("quality.note")} htmlFor={`note-${tk.id}`}>
                    <Textarea id={`note-${tk.id}`} value={notes[tk.id] ?? ""} onChange={(e) => setNotes({ ...notes, [tk.id]: e.target.value })} rows={2} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {tk.state === "OPEN" ? <Button type="button" variant="outline" className="min-h-11" disabled={move.isPending} onClick={() => move.mutate({ id: tk.id, to: "ACKNOWLEDGED" })}>{t("quality.acknowledge")}</Button> : null}
                    <Button type="button" className="min-h-11" disabled={move.isPending || !(notes[tk.id] ?? "").trim()} onClick={() => move.mutate({ id: tk.id, to: "RESOLVED" })}>{t("quality.resolve")}</Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <InviteCard />
          <p className="text-xs text-muted-foreground">{t("quality.kiorexNote")}</p>
        </>
      ) : null}
    </PageShell>
  );
}

type Invitable = { appointmentId: string; startsAt: string; patientFirstName: string | null; patientFirstNameAr: string | null; clinician: string | null; invitedAt: string | null };

/** S08: finished visits of the last week; the invitation goes through the Kiorly hub with the review link (once per visit). */
function InviteCard() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const qc = useQueryClient();
  const errText = useErrorText();
  const q = useQuery({ queryKey: ["clinic-wc", "invitable"], queryFn: () => apiGet<{ items: Invitable[] }>(`${BASE}/feedback/invitable`) });
  const invite = useMutation({
    mutationFn: (id: string) => apiPost(`${BASE}/visits/${id}/feedback-invite`, { locale: ar ? "ar" : "en" }),
    onSuccess: () => { toast.success(t("quality.invited")); void qc.invalidateQueries({ queryKey: ["clinic-wc", "invitable"] }); },
    onError: (e) => toast.error(errText(e)),
  });
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("quality.invite")}</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {q.isLoading ? <LoadingBlock /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => void q.refetch()} /> : (q.data?.items.length ?? 0) === 0 ? <EmptyBlock message={t("quality.nothingToInvite")} /> : q.data!.items.map((v) => (
          <div key={v.appointmentId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm" data-testid="quality-invitable">
            <span>{(ar ? v.patientFirstNameAr || v.patientFirstName : v.patientFirstName) ?? "—"} · {fmtDateTime(v.startsAt)}{v.clinician ? ` · ${v.clinician}` : ""}</span>
            {v.invitedAt ? <StatusPill tone="muted">{t("quality.alreadyInvited")}</StatusPill> : <Button type="button" variant="outline" className="min-h-11" disabled={invite.isPending} onClick={() => invite.mutate(v.appointmentId)}>{t("quality.sendInvite")}</Button>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold ltr-nums">{value}</p>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

type Alert = { credentialId: string; staffRef: string; staffName: string | null; kind: string; expiresOn: string; daysLeft: number; threshold: number; level: "NOTICE" | "WARNING" | "EXPIRED" };

export function CredentialAlertsPage() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ["clinic-wc", "credentials"], queryFn: () => apiGet<{ items: Alert[] }>(`${BASE}/credentials/alerts`) });
  return (
    <PageShell title={t("credentialAlerts.title")} subtitle={t("credentialAlerts.subtitle")} testId="credential-alerts-page">
      {q.isLoading ? <LoadingBlock /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => void q.refetch()} /> : (q.data?.items.length ?? 0) === 0 ? <EmptyBlock message={t("credentialAlerts.none")} /> : (
        <ul className="space-y-2" aria-label={t("credentialAlerts.title")}>
          {q.data!.items.map((a) => (
            <li key={a.credentialId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3" data-testid="credential-alert">
              <div>
                <p className="font-medium">{a.staffName ?? t("credentialAlerts.unknownStaff")}</p>
                <p className="text-sm text-muted-foreground">{t("credentialAlerts.expiresOn", { date: fmtDate(a.expiresOn) })}</p>
              </div>
              <StatusPill tone={a.level === "NOTICE" ? "warn" : "bad"}>
                {a.level === "EXPIRED" ? t("credentialAlerts.expired") : t("credentialAlerts.daysLeft", { count: a.daysLeft })}
              </StatusPill>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{t("credentialAlerts.blockNote")}</p>
    </PageShell>
  );
}

type DataRequest = { requestId: string; subjectRef: string; kind: string; state: string; receivedAt: string; dueOn: string; extended: boolean; overdue: boolean };
const KINDS = ["ACCESS", "PORTABILITY", "CORRECTION", "ERASURE", "OBJECTION"] as const;

export function DataRequestsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const errText = useErrorText();
  const q = useQuery({ queryKey: ["clinic-wc", "data-requests"], queryFn: () => apiGet<{ items: DataRequest[] }>(`${BASE}/data-requests`) });
  const [patient, setPatient] = useState<PatientLite | null>(null);
  const [kind, setKind] = useState<string>("ACCESS");
  const refresh = () => void qc.invalidateQueries({ queryKey: ["clinic-wc", "data-requests"] });
  const create = useMutation({
    mutationFn: () => apiPost(`${BASE}/data-requests`, { patientId: patient!.id, kind }),
    onSuccess: () => { toast.success(t("dataRequests.logged")); setPatient(null); refresh(); },
    onError: (e) => toast.error(errText(e)),
  });
  const verify = useMutation({
    mutationFn: (id: string) => apiPost(`${BASE}/data-requests/${id}/move`, { to: "IDENTITY_VERIFIED", identityMethod: "NATIONAL_ID_SEEN" }),
    onSuccess: () => { toast.success(t("dataRequests.verified")); refresh(); },
    onError: (e) => toast.error(errText(e)),
  });
  return (
    <PageShell title={t("dataRequests.title")} subtitle={t("dataRequests.subtitle")} testId="data-requests-page">
      <Card>
        <CardHeader><CardTitle className="text-base">{t("dataRequests.new")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <PatientPicker value={patient} onChange={setPatient} label={t("dataRequests.patient")} id="dsr-patient" />
          <Field label={t("dataRequests.kind")} htmlFor="dsr-kind">
            <select id="dsr-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map((k) => <option key={k} value={k}>{t(`dataRequests.kinds.${k}`)}</option>)}
            </select>
          </Field>
          <Button type="button" className="min-h-11 w-full sm:w-auto" disabled={!patient || create.isPending} onClick={() => create.mutate()}>{t("dataRequests.log")}</Button>
        </CardContent>
      </Card>
      {q.isLoading ? <LoadingBlock /> : q.isError ? <ErrorBlock error={q.error} onRetry={() => void q.refetch()} /> : (q.data?.items.length ?? 0) === 0 ? <EmptyBlock message={t("dataRequests.none")} /> : (
        <ul className="space-y-2">
          {q.data!.items.map((r) => (
            <li key={r.requestId} className="space-y-2 rounded-xl border p-3" data-testid="data-request">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{t(`dataRequests.kinds.${r.kind}`)}</span>
                <StatusPill tone={r.overdue ? "bad" : r.state === "FULFILLED" || r.state === "CLOSED" ? "ok" : "muted"}>{t(`dataRequests.states.${r.state}`, r.state)}</StatusPill>
                {r.overdue ? <StatusPill tone="bad">{t("dataRequests.overdue")}</StatusPill> : null}
              </div>
              <p className="text-sm text-muted-foreground">{t("dataRequests.received", { date: fmtDateTime(r.receivedAt) })} · {t("dataRequests.due", { date: fmtDate(r.dueOn) })}{r.extended ? ` · ${t("dataRequests.extended")}` : ""}</p>
              {r.state === "RECEIVED" ? <Button type="button" variant="outline" className="min-h-11" disabled={verify.isPending} onClick={() => verify.mutate(r.requestId)}>{t("dataRequests.verifyIdentity")}</Button> : null}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">{t("dataRequests.counselNote")}</p>
    </PageShell>
  );
}

type Payer = { id: string; nameEn: string; nameAr: string };
type CatalogItem = { id: string; code: string; nameEn: string; nameAr: string };
type Elig = { checkId: string; status: string; coveragePercent?: number; payer: { payerRef: string; mode: string }; checkedAt: string; validUntil?: string; usableToday: boolean };
type Preauth = { preauthId: string; status: string; payer: { payerRef: string }; items: { serviceRef: string; amountMinor: number; approvedMinor?: number }[]; currency: string; payerReference?: string; updatedAt: string };
type Estimate = { contracted: boolean; reason?: string; priceMinor?: number; currency?: string; share?: { payerMinor: number; patientMinor: number } };
const money = (m: number | undefined, cur = "EGP") => (m == null ? "—" : `${(m / 100).toFixed(2)} ${cur}`);
const ELIG_STATUSES = ["ELIGIBLE", "PARTIAL", "NOT_ELIGIBLE", "UNKNOWN"] as const;

/** S06 (FC-WC): eligibility answers, share estimate and pre-authorisations, next to the existing claims workspace (MANUAL payers; live payers are off). */
export function InsurancePage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const errText = useErrorText();
  const ar = i18n.language.startsWith("ar");
  const [patient, setPatient] = useState<PatientLite | null>(null);
  const [payerId, setPayerId] = useState("");
  const [itemId, setItemId] = useState("");
  const [status, setStatus] = useState<string>("ELIGIBLE");
  const [coverage, setCoverage] = useState("80");
  const [amount, setAmount] = useState("");
  const [approve, setApprove] = useState<Record<string, string>>({});
  const payers = useQuery({ queryKey: ["claims", "payers"], queryFn: () => apiGet<Payer[]>("/api/v1/claims/payers") });
  const catalog = useQuery({ queryKey: ["billing", "catalog"], queryFn: () => apiGet<{ items: CatalogItem[] }>("/api/v1/billing/catalog") });
  const pid = patient?.id;
  const elig = useQuery({ queryKey: ["clinic-wc", "elig", pid], queryFn: () => apiGet<{ items: Elig[] }>(`${BASE}/insurance/patients/${pid}/eligibility`), enabled: Boolean(pid) });
  const pre = useQuery({ queryKey: ["clinic-wc", "preauths", pid], queryFn: () => apiGet<{ items: Preauth[] }>(`${BASE}/insurance/preauths?patientId=${encodeURIComponent(pid!)}`), enabled: Boolean(pid) });
  const est = useQuery({ queryKey: ["clinic-wc", "estimate", pid, payerId, itemId, elig.dataUpdatedAt], queryFn: () => apiPost<Estimate>(`${BASE}/insurance/estimate`, { patientId: pid, payerCompanyId: payerId, catalogItemId: itemId }), enabled: Boolean(pid && payerId && itemId) });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["clinic-wc"] });
  const record = useMutation({
    mutationFn: () => apiPost(`${BASE}/insurance/eligibility`, { patientId: pid, payerCompanyId: payerId, mode: "MANUAL", manual: { status, ...(status === "ELIGIBLE" || status === "PARTIAL" ? { coveragePercent: Number(coverage) } : {}) } }),
    onSuccess: () => { toast.success(t("insurance.recorded")); refresh(); },
    onError: (e) => toast.error(errText(e)),
  });
  const request = useMutation({
    mutationFn: () => apiPost(`${BASE}/insurance/preauths`, { patientId: pid, payerCompanyId: payerId, mode: "MANUAL", items: [{ catalogItemId: itemId, quantity: 1, amountMinor: Math.round(Number(amount) * 100) }], idempotencyKey: `pa-${pid}-${itemId}-${Date.now()}` }),
    onSuccess: () => { toast.success(t("insurance.preauthCreated")); setAmount(""); refresh(); },
    onError: (e) => toast.error(errText(e)),
  });
  const move = useMutation({
    mutationFn: (x: { id: string; to: string; approvedMinor?: number[] }) => apiPost(`${BASE}/insurance/preauths/${x.id}/move`, { to: x.to, ...(x.approvedMinor ? { approvedMinor: x.approvedMinor } : {}) }),
    onSuccess: () => { toast.success(t("insurance.preauthMoved")); refresh(); },
    onError: (e) => toast.error(errText(e)),
  });
  const payerName = (id: string) => { const p = payers.data?.find((x) => x.id === id); return p ? (ar && p.nameAr ? p.nameAr : p.nameEn) : id; };
  return (
    <PageShell title={t("insurance.title")} subtitle={t("insurance.subtitle")} testId="insurance-page">
      <Card>
        <CardContent className="space-y-3 pt-6">
          <PatientPicker value={patient} onChange={setPatient} label={t("dataRequests.patient")} id="ins-patient" />
          <Field label={t("insurance.payer")} htmlFor="ins-payer">
            <select id="ins-payer" className={selectClass} value={payerId} onChange={(e) => setPayerId(e.target.value)}>
              <option value="">{t("insurance.choose")}</option>
              {(payers.data ?? []).map((p) => <option key={p.id} value={p.id}>{ar && p.nameAr ? p.nameAr : p.nameEn}</option>)}
            </select>
          </Field>
          {payers.data && payers.data.length === 0 ? <p className="text-sm text-muted-foreground">{t("insurance.noPayers")}</p> : null}
        </CardContent>
      </Card>
      {pid && payerId ? (
        <>
          <Card>
            <CardHeader><CardTitle className="text-base">{t("insurance.eligibility")}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label={t("insurance.payerAnswer")} htmlFor="ins-status">
                  <select id="ins-status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
                    {ELIG_STATUSES.map((s) => <option key={s} value={s}>{t(`insurance.status.${s}`)}</option>)}
                  </select>
                </Field>
                {status === "ELIGIBLE" || status === "PARTIAL" ? (
                  <Field label={t("insurance.coverage")} htmlFor="ins-coverage">
                    <input id="ins-coverage" inputMode="numeric" className={selectClass} value={coverage} onChange={(e) => setCoverage(e.target.value.replace(/\D/g, "").slice(0, 3))} />
                  </Field>
                ) : null}
              </div>
              <Button type="button" className="min-h-11 w-full sm:w-auto" disabled={record.isPending} onClick={() => record.mutate()}>{t("insurance.record")}</Button>
              <ul className="space-y-2">
                {(elig.data?.items ?? []).map((e) => (
                  <li key={e.checkId} className="flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm" data-testid="ins-eligibility">
                    <StatusPill tone={e.usableToday ? "ok" : "muted"}>{t(`insurance.status.${e.status}`, e.status)}</StatusPill>
                    {e.coveragePercent != null ? <span className="ltr-nums">{e.coveragePercent}%</span> : null}
                    <span className="text-muted-foreground">{payerName(e.payer.payerRef)} · {fmtDateTime(e.checkedAt)} · {t(`insurance.mode.${e.payer.mode}`, e.payer.mode)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">{t("insurance.service")}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Field label={t("insurance.service")} htmlFor="ins-item">
                <select id="ins-item" className={selectClass} value={itemId} onChange={(e) => setItemId(e.target.value)}>
                  <option value="">{t("insurance.choose")}</option>
                  {(catalog.data?.items ?? []).map((c) => <option key={c.id} value={c.id}>{c.code} · {ar && c.nameAr ? c.nameAr : c.nameEn}</option>)}
                </select>
              </Field>
              {est.data ? (
                est.data.contracted ? (
                  <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3" data-testid="ins-estimate">
                    <p>{t("insurance.price")}: <span className="ltr-nums">{money(est.data.priceMinor, est.data.currency)}</span></p>
                    <p>{t("insurance.payerShare")}: <span className="ltr-nums">{money(est.data.share?.payerMinor, est.data.currency)}</span></p>
                    <p>{t("insurance.patientShare")}: <span className="ltr-nums">{money(est.data.share?.patientMinor, est.data.currency)}</span></p>
                    {est.data.reason ? <p className="text-muted-foreground sm:col-span-3">{t(`insurance.reason.${est.data.reason}`)}</p> : null}
                  </div>
                ) : <p className="text-sm text-muted-foreground">{t("insurance.reason.NO_CONTRACTED_PRICE")}</p>
              ) : null}
              {itemId ? (
                <div className="flex flex-wrap items-end gap-2">
                  <Field label={t("insurance.requestAmount")} htmlFor="ins-amount">
                    <input id="ins-amount" inputMode="decimal" className={selectClass} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />
                  </Field>
                  <Button type="button" variant="outline" className="min-h-11" disabled={!Number(amount) || request.isPending} onClick={() => request.mutate()}>{t("insurance.requestPreauth")}</Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">{t("insurance.preauths")}</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(pre.data?.items.length ?? 0) === 0 ? <EmptyBlock message={t("insurance.noPreauths")} /> : pre.data!.items.map((p) => {
                const total = p.items.reduce((s, i) => s + i.amountMinor, 0);
                const approved = p.items.some((i) => i.approvedMinor != null) ? p.items.reduce((s, i) => s + (i.approvedMinor ?? 0), 0) : null;
                return (
                  <div key={p.preauthId} className="space-y-2 rounded-xl border p-3" data-testid="ins-preauth">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <StatusPill tone={p.status === "APPROVED" ? "ok" : p.status === "REJECTED" ? "bad" : "muted"}>{t(`insurance.preauthStatus.${p.status}`, p.status)}</StatusPill>
                      <span className="ltr-nums">{money(total, p.currency)}</span>
                      {approved != null ? <span className="ltr-nums">{t("insurance.approved")}: {money(approved, p.currency)}</span> : null}
                      <span className="text-muted-foreground">{payerName(p.payer.payerRef)}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {p.status === "DRAFT" ? <Button type="button" variant="outline" className="min-h-11" onClick={() => move.mutate({ id: p.preauthId, to: "SUBMITTED" })}>{t("insurance.submitted")}</Button> : null}
                      {p.status === "SUBMITTED" || p.status === "IN_REVIEW" ? (
                        <>
                          <Button type="button" className="min-h-11" onClick={() => move.mutate({ id: p.preauthId, to: "APPROVED", approvedMinor: p.items.map((i) => i.amountMinor) })}>{t("insurance.approveAll")}</Button>
                          <input aria-label={t("insurance.approvedAmount")} inputMode="decimal" className={`${selectClass} max-w-40`} value={approve[p.preauthId] ?? ""} onChange={(e) => setApprove({ ...approve, [p.preauthId]: e.target.value.replace(/[^\d.]/g, "") })} />
                          <Button type="button" variant="outline" className="min-h-11" disabled={!Number(approve[p.preauthId]) || p.items.length !== 1} onClick={() => move.mutate({ id: p.preauthId, to: "PARTIALLY_APPROVED", approvedMinor: [Math.round(Number(approve[p.preauthId]) * 100)] })}>{t("insurance.approvePart")}</Button>
                          <Button type="button" variant="outline" className="min-h-11" onClick={() => move.mutate({ id: p.preauthId, to: "REJECTED" })}>{t("insurance.rejected")}</Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </>
      ) : null}
      <p className="text-xs text-muted-foreground">{t("insurance.manualNote")}</p>
    </PageShell>
  );
}
