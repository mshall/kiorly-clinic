import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiDownload, apiGet } from "@/lib/http";
import { useClinicsQuery } from "@/lib/api-hooks";
import { RateSection, ScrollTable, SettlementStatement, type RateView } from "./kiorly-commission-parts";

type Summary = { collection: { claims: string; collected: string; deductedFromPayouts: string; invoiced: string; invoicePaid: string; invoiceOpen: string }; openDisputes: number };
type LedgerRow = { id: string; attendedAt: string; clinician: string; amount: string; currency: string; status: string; decision: { kind: string; policyVersion: string; feeBasis: string | null; sponsoredDiscount: string | null; basisPolicyVersion: string | null } | null; collection: { id: string; periodKey: string; claimStatus?: string } | null; tender?: "CASH" | "ONLINE" | null; tenderMethod?: "CASH" | "CASH_TRANSFER" | null; tenderDetail?: string | null; disputeStatus?: string | null; disputeDeadline?: string | null; rateSource?: string | null; rateSnapshot?: { version?: number; source?: string } | null };
type Run = { id: string; periodKey: string; status: string; mode: string; modeRequested: string | null; fallbackReason: string | null; provider: string | null; currency: string; claims: string; collected: string; deducted: string; invoiced: string; paid: string; open: string; invoiceNo: string | null };
type RunDetail = Run & { balanced: boolean; timeline: Array<{ at: string; event: string }> };
type Ded = { payoutRef: string; paidAt: string; gross: string; cash: string; commissionDeducted: string; currency: string };
type Disp = { id: string; appointmentId: string; reason: string; status: string; resolution: string | null; amount: string; currency: string; createdAt: string };
const TABS = ["summary", "ledger", "collections", "deductions", "disputes", "rate", "settlement"] as const;
const B = "/api/v1/billing/kiorly-commissions";
const month = () => new Date().toISOString().slice(0, 7);

/** COM-1: Admin > Billing > Kiorly commissions. Finance (and owner / group admin, and administrators when the organization enables it); renders nothing for anyone else. */
export function AdminMarketplaceCommissionsPanel({ standalone = false }: { standalone?: boolean } = {}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<(typeof TABS)[number]>("summary");
  const [period, setPeriod] = useState(month());
  const [run, setRun] = useState<string | null>(null);
  const [chargeId, setChargeId] = useState<string | null>(null);
  const ownCurrency = useClinicsQuery().data?.[0]?.defaultCurrency;
  const access = useQuery({ queryKey: ["billing", "kiorly-com", "access"], queryFn: () => apiGet<{ canView: boolean }>(`${B}/access`) });
  const enabled = access.data?.canView === true;
  const useCom = <T,>(key: string, path: string) => useQuery({ queryKey: ["billing", "kiorly-com", key, period], queryFn: () => apiGet<T>(path), enabled: enabled && tab === (key as string) });
  const summary = useCom<Summary>("summary", `${B}/summary?period=${period}`);
  const ledger = useCom<{ items: LedgerRow[] }>("ledger", `${B}/ledger?period=${period}`);
  const cols = useCom<{ items: Run[] }>("collections", `${B}/collections`);
  const deds = useCom<{ items: Ded[] }>("deductions", `${B}/deductions`);
  const disp = useCom<{ items: Disp[] }>("disputes", `${B}/disputes`);
  const rate = useCom<RateView>("rate", `${B}/rate`);
  const detail = useQuery({ queryKey: ["billing", "kiorly-com", "run", run], queryFn: () => apiGet<RunDetail>(`${B}/collections/${run}`), enabled: enabled && !!run });
  const chargeTl = useQuery({ queryKey: ["billing", "kiorly-com", "charge-tl", chargeId], queryFn: () => apiGet<{ status: string; events: Array<{ at: string; source: string; event: string }> }>(`${B}/charges/${chargeId}/timeline`), enabled: enabled && !!chargeId });
  if (!enabled) return standalone && access.isFetched ? <p role="alert" className="text-sm text-muted-foreground" data-testid="kxc-no-access">{t("kiorlyCom.noAccess")}</p> : null;
  const st = (s: string) => <Badge variant={["CONFIRMED", "COLLECTED", "SETTLED", "PAID", "APPROVED"].includes(s) ? "default" : "secondary"}>{t(`kiorlyCom.status.${s}`, { defaultValue: s })}</Badge>;
  const fail = () => toast.error(t("common.error", { defaultValue: "Something went wrong" }));
  const csv = (view: string) => void apiDownload(`${B}/export/${view}.csv?period=${period}`, `kiorly-commissions-${view}.csv`).catch(fail);
  return (
    <Card data-testid="kiorly-commissions-panel">
      <CardHeader>
        <CardTitle>{t("kiorlyCom.title")}</CardTitle>
        <CardDescription>{t("kiorlyCom.description")}</CardDescription>
        <div className="flex flex-wrap items-end gap-3 pt-2">
          <div><Label htmlFor="kxc-period">{t("kiorlyCom.period")}</Label><Input id="kxc-period" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="w-44" /></div>
          <Button variant="outline" onClick={() => void apiDownload(`${B}/statement/${period}.pdf`, `kiorly-commissions-${period}.pdf`).catch(fail)} data-testid="kxc-pdf">{t("kiorlyCom.statement")}</Button>
          {tab !== "summary" && tab !== "rate" && tab !== "settlement" && <Button variant="outline" onClick={() => csv(tab === "collections" ? "collections" : tab === "deductions" ? "deductions" : tab === "disputes" ? "disputes" : "ledger")} data-testid="kxc-csv">{t("kiorlyCom.export")}</Button>}
        </div>
        <div role="tablist" aria-label={t("kiorlyCom.title")} className="flex flex-wrap gap-1.5 pt-2">
          {TABS.map((x) => <button key={x} role="tab" aria-selected={tab === x} data-testid={`kxc-tab-${x}`} onClick={() => { setTab(x); setRun(null); }} className={`min-h-11 rounded-md border px-3 text-sm ${tab === x ? "bg-primary text-primary-foreground" : "bg-background"}`}>{t(`kiorlyCom.tabs.${x}`)}</button>)}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {tab === "summary" && summary.data && (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="kxc-cards">
            {([["claims", summary.data.collection.claims], ["collected", summary.data.collection.collected], ["deducted", summary.data.collection.deductedFromPayouts], ["invoiced", summary.data.collection.invoiced], ["paid", summary.data.collection.invoicePaid], ["open", summary.data.collection.invoiceOpen], ["disputes", String(summary.data.openDisputes)]] as const).map(([k, v]) => <div key={k} className="rounded-lg border p-3"><dt className="text-xs text-muted-foreground">{t(`kiorlyCom.cards.${k}`)}</dt><dd className="text-lg font-semibold tabular-nums" dir="ltr">{v}</dd></div>)}
          </dl>
        )}
        {tab === "ledger" && (ledger.data?.items.length ? (
          <ScrollTable label={t("kiorlyCom.tabs.ledger")} minWidth="64rem"><TableHeader><TableRow><TableHead>{t("kiorlyCom.col.date")}</TableHead><TableHead>{t("kiorlyCom.col.doctor")}</TableHead><TableHead>{t("kiorlyCom.col.amount")}</TableHead><TableHead>{t("kiorlyCom.col.status")}</TableHead><TableHead>{t("kiorlyCom.col.basis")}</TableHead><TableHead>{t("kiorlyCom.col.sponsored")}</TableHead><TableHead>{t("kiorlyCom.col.policy")}</TableHead><TableHead>{t("kiorlyCom.col.collection")}</TableHead><TableHead>{t("kiorlyCom.col.tender")}</TableHead><TableHead>{t("kiorlyCom.col.dispute")}</TableHead><TableHead>{t("kiorlyCom.col.rateUsed")}</TableHead><TableHead><span className="sr-only">{t("kiorlyCom.timeline")}</span></TableHead></TableRow></TableHeader>
            <TableBody>{ledger.data.items.map((r) => <TableRow key={r.id}><TableCell>{r.attendedAt.slice(0, 10)}</TableCell><TableCell>{r.clinician}</TableCell><TableCell className="tabular-nums" dir="ltr">{r.amount} {r.currency}</TableCell><TableCell>{st(r.status)}</TableCell><TableCell dir="ltr">{r.decision?.feeBasis ?? "-"}</TableCell><TableCell dir="ltr">{r.decision?.sponsoredDiscount ?? "-"}</TableCell><TableCell dir="ltr" className="text-xs">{r.decision?.policyVersion ?? "-"}</TableCell><TableCell>{r.collection ? <button className="underline" onClick={() => { setTab("collections"); setRun(r.collection!.id); }}>{r.collection.periodKey} {r.collection.claimStatus ? t(`kiorlyCom.status.${r.collection.claimStatus}`, { defaultValue: r.collection.claimStatus }) : ""}</button> : "-"}</TableCell>
              <TableCell data-testid="kxc-ledger-tender">{r.tender === "CASH" && r.tenderMethod === "CASH_TRANSFER" ? <>{t("kiorlyCom.tender.CASH_TRANSFER")}{r.tenderDetail ? <span className="text-xs text-muted-foreground"> ({t(`kiorlyCom.tender.detail.${r.tenderDetail}`, { defaultValue: r.tenderDetail })})</span> : null}</> : r.tender ? t(`kiorlyCom.tender.${r.tender}`) : t("kiorlyCom.tender.NONE")}</TableCell>
              <TableCell data-testid="kxc-ledger-dispute">{r.disputeStatus ? <>{t(`kiorlyCom.status.${r.disputeStatus}`, { defaultValue: r.disputeStatus })}{r.disputeDeadline ? <span className="block text-xs text-muted-foreground" dir="ltr">{t("kiorlyCom.dispute.until", { date: r.disputeDeadline.slice(0, 10) })}</span> : null}</> : r.disputeDeadline ? <span className="text-xs text-muted-foreground" dir="ltr">{t("kiorlyCom.dispute.until", { date: r.disputeDeadline.slice(0, 10) })}</span> : "-"}</TableCell>
              <TableCell data-testid="kxc-ledger-rate" className="text-xs">{r.rateSource ? t(`kiorlyCom.rate.sourceCode.${r.rateSource}`, { defaultValue: r.rateSource }) : "-"}{r.rateSnapshot?.version != null ? <span dir="ltr"> v{r.rateSnapshot.version}</span> : null}</TableCell><TableCell><Button size="sm" variant="outline" onClick={() => setChargeId(chargeId === r.id ? null : r.id)} aria-expanded={chargeId === r.id} data-testid="kxc-charge-timeline-btn">{t("kiorlyCom.timeline")}</Button></TableCell></TableRow>)}</TableBody></ScrollTable>
        ) : <p className="text-sm text-muted-foreground">{t("kiorlyCom.empty")}</p>)}
        {tab === "ledger" && chargeId && chargeTl.data && (
          <section className="rounded-lg border p-4" data-testid="kxc-charge-timeline" aria-label={t("kiorlyCom.timeline")}>
            <h3 className="font-semibold">{t("kiorlyCom.timeline")} {st(chargeTl.data.status)}</h3>
            {chargeTl.data.events.length ? <ol className="mt-2 text-sm">{chargeTl.data.events.map((e, i) => <li key={`${e.at}${i}`}><span className="text-muted-foreground" dir="ltr">{e.at.slice(0, 16).replace("T", " ")}</span> {e.event}</li>)}</ol> : <p className="mt-2 text-sm text-muted-foreground">{t("kiorlyCom.empty")}</p>}
          </section>
        )}
        {tab === "collections" && (<>
          {cols.data?.items.length ? <Table><TableHeader><TableRow><TableHead>{t("kiorlyCom.col.period")}</TableHead><TableHead>{t("kiorlyCom.col.status")}</TableHead><TableHead>{t("kiorlyCom.col.mode")}</TableHead><TableHead>{t("kiorlyCom.col.provider")}</TableHead><TableHead>{t("kiorlyCom.cards.claims")}</TableHead><TableHead>{t("kiorlyCom.cards.collected")}</TableHead><TableHead>{t("kiorlyCom.cards.deducted")}</TableHead><TableHead>{t("kiorlyCom.cards.open")}</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{cols.data.items.map((r) => <TableRow key={r.id}><TableCell dir="ltr">{r.periodKey}</TableCell><TableCell>{st(r.status)}</TableCell><TableCell>{t(`kiorlyCom.modes.${r.mode}`, { defaultValue: r.mode })}</TableCell><TableCell>{r.provider ?? "-"}</TableCell><TableCell dir="ltr">{r.claims}</TableCell><TableCell dir="ltr">{r.collected}</TableCell><TableCell dir="ltr">{r.deducted}</TableCell><TableCell dir="ltr">{r.open}</TableCell><TableCell><Button size="sm" variant="outline" onClick={() => setRun(r.id)}>{t("kiorlyCom.detail")}</Button></TableCell></TableRow>)}</TableBody></Table> : <p className="text-sm text-muted-foreground">{t("kiorlyCom.empty")}</p>}
          {run && detail.data && (
            <section className="rounded-lg border p-4" data-testid="kxc-run-detail">
              <div className="flex items-center justify-between"><h3 className="font-semibold" dir="ltr">{detail.data.periodKey} {st(detail.data.status)}</h3><Button size="sm" variant="outline" onClick={() => setRun(null)}>{t("kiorlyCom.close")}</Button></div>
              {detail.data.fallbackReason && detail.data.modeRequested && <p className="mt-2 text-sm" data-testid="kxc-fallback">{t("kiorlyCom.fallbackNote", { requested: t(`kiorlyCom.modes.${detail.data.modeRequested}`, { defaultValue: detail.data.modeRequested }), reason: detail.data.fallbackReason })}</p>}
              {detail.data.balanced && <p className="mt-2 text-sm text-muted-foreground">{t("kiorlyCom.balanced")}</p>}
              <h4 className="mt-3 text-sm font-semibold">{t("kiorlyCom.timeline")}</h4>
              <ol className="text-sm" data-testid="kxc-timeline">{detail.data.timeline.map((e, i) => <li key={`${e.at}${i}`}><span className="text-muted-foreground" dir="ltr">{e.at.slice(0, 16).replace("T", " ")}</span> {e.event}</li>)}</ol>
            </section>
          )}
        </>)}
        {tab === "deductions" && (deds.data?.items.length ? <Table><TableHeader><TableRow><TableHead>{t("kiorlyCom.col.payout")}</TableHead><TableHead>{t("kiorlyCom.col.gross")}</TableHead><TableHead>{t("kiorlyCom.col.deducted")}</TableHead><TableHead>{t("kiorlyCom.col.cash")}</TableHead></TableRow></TableHeader><TableBody>{deds.data.items.map((r) => <TableRow key={r.payoutRef}><TableCell dir="ltr">{r.payoutRef}</TableCell><TableCell dir="ltr">{r.gross} {r.currency}</TableCell><TableCell dir="ltr">{r.commissionDeducted}</TableCell><TableCell dir="ltr">{r.cash}</TableCell></TableRow>)}</TableBody></Table> : <p className="text-sm text-muted-foreground">{t("kiorlyCom.empty")}</p>)}
        {tab === "rate" && rate.data && <RateSection rate={rate.data} currency={ownCurrency} />}
        {tab === "settlement" && <SettlementStatement base={B} period={period} />}
        {tab === "disputes" && (disp.data?.items.length ? <Table><TableHeader><TableRow><TableHead>{t("kiorlyCom.col.date")}</TableHead><TableHead>{t("kiorlyCom.col.reason")}</TableHead><TableHead>{t("kiorlyCom.col.status")}</TableHead><TableHead>{t("kiorlyCom.col.amount")}</TableHead><TableHead>{t("kiorlyCom.col.resolution")}</TableHead></TableRow></TableHeader><TableBody>{disp.data.items.map((r) => <TableRow key={r.id}><TableCell>{r.createdAt.slice(0, 10)}</TableCell><TableCell>{r.reason}</TableCell><TableCell>{st(r.status)}</TableCell><TableCell dir="ltr">{r.amount} {r.currency}</TableCell><TableCell>{r.resolution ?? "-"}</TableCell></TableRow>)}</TableBody></Table> : <p className="text-sm text-muted-foreground">{t("kiorlyCom.empty")}</p>)}
      </CardContent>
    </Card>
  );
}
