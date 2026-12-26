import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Button, Dialog, EmptyState, KiorlyUIProvider, StatusPill, Table, Tabs, TextField,
  type TableColumn,
} from "@kiorly/ui-components/react";
import { createNotIntegratedPayRecoveryApi, UNINTEGRATED_EMPTY_SNAPSHOT } from "./pay-recovery-api-fixtures";
import {
  APPEAL_REASON_CODES, DISPUTE_REASON_CODES, NOT_INTEGRATED_CODE, appealReasonLabelKey, balanceCardsForCurrency,
  disputeReasonLabelKey, payoutNetConsistent, providerHoldView, providerViewsFlagOn, recoveryStateLabelKey,
  runAppealAttempt, runDisputeAttempt, runDownloadAttempt, formSubmitAvailability, dialogKeyAction, pickFocusReturnCandidate, formatMinorDisplay, type AttemptOutcome, type PayRecoveryApi,
  type ProviderFinanceSnapshot, type RecoveryScheduleRow, type ProviderHoldRow, type StatementRow, type ThreadMessageRow, type UpcomingPayoutRow,
} from "./pay-recovery-model";

export interface ProviderPayRecoveryPageProps {
  readonly snapshot?: ProviderFinanceSnapshot;
  readonly api?: PayRecoveryApi;
  readonly flagValue?: boolean | null;
  readonly initialTab?: string;
}

type Notice = { readonly tone: "status" | "alert"; readonly textKey: string; readonly code?: string } | null;

const DIALOG_FOCUSABLE_SELECTOR = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex=\"-1\"])";
const dialogFocusables = (d: HTMLElement | null): HTMLElement[] =>
  d ? Array.from(d.querySelectorAll<HTMLElement>(DIALOG_FOCUSABLE_SELECTOR)).filter((el) => el.tabIndex >= 0) : [];

function noticeFromAttempt(a: AttemptOutcome): Notice {
  if (a.state === "validation") return { tone: "alert", textKey: a.fieldErrorKey };
  return { tone: "status", textKey: a.ok ? "actionSuccess" : a.code === NOT_INTEGRATED_CODE ? "actionNotIntegrated" : "actionFailed", code: a.code };
}

export function ProviderPayRecoveryPage(props: ProviderPayRecoveryPageProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "en";
  const dir = lang.startsWith("ar") ? "rtl" : "ltr";
  const snap = props.snapshot ?? UNINTEGRATED_EMPTY_SNAPSHOT;
  const api = props.api ?? createNotIntegratedPayRecoveryApi();
  const flagOn = providerViewsFlagOn(props.flagValue);

  const [tab, setTab] = useState(props.initialTab ?? "overview");
  const [dSubject, setDSubject] = useState("");
  const [dReason, setDReason] = useState<string>(DISPUTE_REASON_CODES[0]);
  const [aSubject, setASubject] = useState("");
  const [aReason, setAReason] = useState<string>(APPEAL_REASON_CODES[0]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [pendingConfirm, setPendingConfirm] = useState<"dispute" | "appeal" | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const wasDialogOpenRef = useRef(false);
  const busyRef = useRef(busy);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  const dialogOpen = pendingConfirm !== null;

  useEffect(() => {
    if (!dialogOpen) return;
    const initial = dialogFocusables(dialogRef.current)[0];
    if (initial) initial.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      const els = dialogFocusables(dialogRef.current);
      const idx = els.indexOf(document.activeElement as HTMLElement);
      const d = dialogKeyAction(e.key, e.shiftKey, idx, els.length, !busyRef.current);
      if (d.preventDefault) { e.preventDefault(); e.stopPropagation(); }
      if (d.close) setPendingConfirm(null);
      else if (d.focusIndex !== null) els[d.focusIndex]?.focus();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [dialogOpen]);

  useEffect(() => {
    if (dialogOpen) { wasDialogOpenRef.current = true; return; }
    if (!wasDialogOpenRef.current) return;
    wasDialogOpenRef.current = false;
    const saved = returnFocusRef.current;
    const fallback = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    const which = pickFocusReturnCandidate(Boolean(saved && saved.isConnected), Boolean(fallback && fallback.isConnected));
    const target = which === "saved" ? saved : which === "fallback" ? fallback : null;
    if (target) target.focus();
  }, [dialogOpen]);

  const confirmAction = async () => {
    if (!pendingConfirm || busy) return;
    const kind = pendingConfirm;
    if (kind === "dispute") await applyAttempt(() => runDisputeAttempt(api, { providerRef: snap.providerRef, country: snap.country, subjectRef: dSubject, reasonCode: dReason }));
    else await applyAttempt(() => runAppealAttempt(api, { providerRef: snap.providerRef, country: snap.country, subjectRef: aSubject, reasonCode: aReason }));
    setPendingConfirm(null);
  };

  const money = (minor: number, currency: string) => <span dir="ltr" data-testid="provider-ltr-money">{currency + " " + formatMinorDisplay(minor)}</span>;

  const applyAttempt = async (run: () => Promise<AttemptOutcome>) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await run();
      setNotice(noticeFromAttempt(r));
    } catch {
      setNotice({ tone: "status", textKey: "actionFailed", code: "UNAVAILABLE" });
    } finally {
      setBusy(false);
    }
  };

  if (!flagOn) {
    return (
      <KiorlyUIProvider lang={lang} dir={dir}>
        <div dir={dir} className="space-y-3 p-4" data-testid="provider-pay-flag-off">
          <p>{t("providerDesk.flagOffText")}</p>
          <Link to="/pay" className="underline">{t("providerDesk.linkExistingPayouts")}</Link>
        </div>
      </KiorlyUIProvider>
    );
  }

  const payoutCols: TableColumn<UpcomingPayoutRow>[] = [
    { id: "id", header: t("providerDesk.refCol"), cell: (r) => <code dir="ltr" data-testid="provider-ltr-ref">{r.id}</code>, rowHeader: true },
    { id: "gross", header: t("providerDesk.grossCol"), numeric: true, cell: (r) => money(r.amountMinor, r.currency) },
    { id: "ded", header: t("providerDesk.deductionCol"), numeric: true, cell: (r) => money(r.deductionMinor, r.currency) },
    { id: "net", header: t("providerDesk.netCol"), numeric: true, cell: (r) => money(r.netMinor, r.currency) },
    { id: "when", header: t("providerDesk.dateCol"), cell: (r) => <span dir="ltr">{r.scheduledForIso.slice(0, 10)}</span> },
    {
      id: "cons", header: t("providerDesk.consistencyCol"), cell: (r) => payoutNetConsistent(r)
        ? <StatusPill tone={"success"}>{t("providerDesk.consistentLabel")}</StatusPill>
        : <StatusPill tone={"warning"}>{t("providerDesk.mismatchLabel")}</StatusPill>,
    },
  ];

  const recCols: TableColumn<RecoveryScheduleRow>[] = [
    { id: "id", header: t("providerDesk.refCol"), cell: (r) => <code dir="ltr" data-testid="provider-ltr-ref">{r.id}</code>, rowHeader: true },
    { id: "rem", header: t("providerDesk.remainingCol"), numeric: true, cell: (r) => money(r.remainingMinor, r.currency) },
    { id: "inst", header: t("providerDesk.installmentCol"), numeric: true, cell: (r) => money(r.installmentMinor, r.currency) },
    { id: "next", header: t("providerDesk.nextDateCol"), cell: (r) => <span dir="ltr">{r.nextDateIso.slice(0, 10)}</span> },
    { id: "st", header: t("providerDesk.stateCol"), cell: (r) => <StatusPill tone={(r.state === "PAUSED" ? "warning" : "info")}>{t(`providerDesk.${recoveryStateLabelKey(r.state)}`)}</StatusPill> },
  ];

  const holdCols: TableColumn<ProviderHoldRow>[] = [
    { id: "id", header: t("providerDesk.refCol"), cell: (r) => <code dir="ltr" data-testid="provider-ltr-ref">{r.id}</code>, rowHeader: true },
    { id: "amt", header: t("providerDesk.amountCol"), numeric: true, cell: (r) => money(r.amountMinor, r.currency) },
    { id: "st", header: t("providerDesk.stateCol"), cell: (r) => { const v = providerHoldView(r); return <StatusPill tone="info">{t(`providerDesk.${v.statusLabelKey}`)}</StatusPill>; } },
    { id: "legal", header: t("providerDesk.noticeStateCol"), cell: (r) => { const v = providerHoldView(r); return t(`providerDesk.${v.legalStateLabelKey}`); } },
    { id: "cls", header: t("providerDesk.classCol"), cell: (r) => { const v = providerHoldView(r); return v.classLabelKey ? t(`providerDesk.${v.classLabelKey}`) : t("providerDesk.na"); } },
    { id: "why", header: t("providerDesk.reasonCol"), cell: (r) => { const v = providerHoldView(r); return v.reasonLabelKey ? t(`providerDesk.${v.reasonLabelKey}`) : t("providerDesk.na"); } },
  ];

  const stmCols: TableColumn<StatementRow>[] = [
    { id: "id", header: t("providerDesk.refCol"), cell: (r) => <code dir="ltr" data-testid="provider-ltr-ref">{r.id}</code>, rowHeader: true },
    { id: "per", header: t("providerDesk.periodCol"), cell: (r) => <span dir="ltr">{r.periodKey}</span> },
    { id: "close", header: t("providerDesk.closingCol"), numeric: true, cell: (r) => money(r.closingMinor, r.currency) },
    {
      id: "dl", header: t("providerDesk.actionsCol"), cell: (r) => (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void applyAttempt(() => runDownloadAttempt(api, { statementId: r.id, providerRef: snap.providerRef }))}>
          {t("providerDesk.downloadAction")}
        </Button>
      ),
    },
  ];

  const tabItems = [
    {
      id: "overview", label: t("providerDesk.tabOverview"), panel: (
        <div className="space-y-4" data-testid="panel-overview">
          <section className="rounded-xl border p-4 space-y-2" aria-label={t("providerDesk.ruleGateTitle")}>
            <div className="flex flex-wrap items-center gap-3">
              <strong>{t("providerDesk.ruleGateTitle")}</strong>
              <StatusPill tone={(snap.legalGate.state === "ACTIVE" ? "success" : "warning")}>{t(`providerDesk.${snap.legalGate.state === "ACTIVE" ? "gateActiveLabel" : "gateInactiveLabel"}`)}</StatusPill>
            </div>
            <p className="text-sm">{t(snap.legalGate.state === "ACTIVE" ? "providerDesk.gateActiveNote" : "providerDesk.gateInactiveNote")}</p>
            {snap.legalGate.missingKeys.length ? <ul className="list-disc ps-5">{snap.legalGate.missingKeys.map((k) => <li key={k}><code dir="ltr">{k}</code></li>)}</ul> : null}
          </section>
          {snap.balances.length === 0 ? <EmptyState title={t("providerDesk.emptyRows")} /> : (
            <div className="grid gap-4 md:grid-cols-2" data-testid="balance-cards">
              {snap.balances.map((b) => (
                <section key={b.currency} className="rounded-xl border p-4 space-y-2" aria-label={b.currency}>
                  <h3 className="font-semibold"><span dir="ltr">{b.currency}</span></h3>
                  <dl className="space-y-1">
                    {balanceCardsForCurrency(b).map((c) => (
                      <div key={c.bucket}>
                        <dt>{t(`providerDesk.${c.labelKey}`)}</dt>
                        <dd className="m-0">{money(c.amountMinor, b.currency)}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          )}
          <Table caption={t("providerDesk.upcomingTitle")} captionHidden columns={payoutCols} rows={snap.upcomingPayouts} getRowId={(r) => r.id} empty={<EmptyState title={t("providerDesk.emptyRows")} />} />
        </div>
      ),
    },
    {
      id: "recoveries", label: t("providerDesk.tabRecoveries"), panel: (
        <div data-testid="panel-recoveries"><Table caption={t("providerDesk.tabRecoveries")} captionHidden columns={recCols} rows={snap.recoveries} getRowId={(r) => r.id} empty={<EmptyState title={t("providerDesk.emptyRows")} />} /></div>
      ),
    },
    {
      id: "holds", label: t("providerDesk.tabHolds"), panel: (
        <div className="space-y-2" data-testid="panel-holds">
          <p className="text-sm">{t("providerDesk.holdsRuleNote")}</p>
          <Table caption={t("providerDesk.tabHolds")} captionHidden columns={holdCols} rows={snap.holds} getRowId={(r) => r.id} empty={<EmptyState title={t("providerDesk.emptyRows")} />} />
        </div>
      ),
    },
    {
      id: "statements", label: t("providerDesk.tabAccountDocs"), panel: (
        <div data-testid="panel-statements"><Table caption={t("providerDesk.tabAccountDocs")} captionHidden columns={stmCols} rows={snap.statements} getRowId={(r) => r.id} empty={<EmptyState title={t("providerDesk.emptyRows")} />} /></div>
      ),
    },
    {
      id: "support", label: t("providerDesk.tabSupport"), panel: (
        <div className="space-y-4" data-testid="panel-support">
          <section className="rounded-xl border p-4 space-y-3" aria-label={t("providerDesk.disputeTitle")}>
            <h3 className="font-semibold">{t("providerDesk.disputeTitle")}</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <TextField label={t("providerDesk.subjectInputLabel")} value={dSubject} onChange={(e) => setDSubject(e.target.value)} placeholder={t("providerDesk.subjectPlaceholder")} />
              <div>
                <label htmlFor="provider-dispute-reason">{t("providerDesk.reasonInputLabel")}</label>
                <div><select id="provider-dispute-reason" className="rounded-lg border bg-background px-3 py-2" value={dReason} onChange={(e) => setDReason(e.target.value)}>
                  {DISPUTE_REASON_CODES.map((c) => <option key={c} value={c}>{t(`providerDesk.${disputeReasonLabelKey(c)}`)}</option>)}
                </select></div>
              </div>
            </div>
            <Button type="button" variant="primary" disabled={formSubmitAvailability({ providerRef: snap.providerRef, country: snap.country, subjectRef: dSubject, reasonCode: dReason }, DISPUTE_REASON_CODES, busy).disabled} data-testid="submit-dispute" onClick={(e) => { returnFocusRef.current = e.currentTarget; setPendingConfirm("dispute"); }}>
              {t("providerDesk.submitDisputeAction")}
            </Button>
            {formSubmitAvailability({ providerRef: snap.providerRef, country: snap.country, subjectRef: dSubject, reasonCode: dReason }, DISPUTE_REASON_CODES, busy).reasonKey ? (
              <p className="text-sm" data-testid="dispute-submit-reason">{t(`providerDesk.${formSubmitAvailability({ providerRef: snap.providerRef, country: snap.country, subjectRef: dSubject, reasonCode: dReason }, DISPUTE_REASON_CODES, busy).reasonKey}`)}</p>
            ) : null}
          </section>
          <section className="rounded-xl border p-4 space-y-3" aria-label={t("providerDesk.appealTitle")}>
            <h3 className="font-semibold">{t("providerDesk.appealTitle")}</h3>
            <div className="grid gap-3 md:grid-cols-2">
              <TextField label={t("providerDesk.subjectInputLabel")} value={aSubject} onChange={(e) => setASubject(e.target.value)} placeholder={t("providerDesk.subjectPlaceholder")} />
              <div>
                <label htmlFor="provider-appeal-reason">{t("providerDesk.reasonInputLabel")}</label>
                <div><select id="provider-appeal-reason" className="rounded-lg border bg-background px-3 py-2" value={aReason} onChange={(e) => setAReason(e.target.value)}>
                  {APPEAL_REASON_CODES.map((c) => <option key={c} value={c}>{t(`providerDesk.${appealReasonLabelKey(c)}`)}</option>)}
                </select></div>
              </div>
            </div>
            <Button type="button" variant="primary" disabled={formSubmitAvailability({ providerRef: snap.providerRef, country: snap.country, subjectRef: aSubject, reasonCode: aReason }, APPEAL_REASON_CODES, busy).disabled} data-testid="submit-appeal" onClick={(e) => { returnFocusRef.current = e.currentTarget; setPendingConfirm("appeal"); }}>
              {t("providerDesk.submitAppealAction")}
            </Button>
            {formSubmitAvailability({ providerRef: snap.providerRef, country: snap.country, subjectRef: aSubject, reasonCode: aReason }, APPEAL_REASON_CODES, busy).reasonKey ? (
              <p className="text-sm" data-testid="appeal-submit-reason">{t(`providerDesk.${formSubmitAvailability({ providerRef: snap.providerRef, country: snap.country, subjectRef: aSubject, reasonCode: aReason }, APPEAL_REASON_CODES, busy).reasonKey}`)}</p>
            ) : null}
          </section>
          <section className="rounded-xl border p-4 space-y-2" aria-label={t("providerDesk.threadTitle")}>
            <h3 className="font-semibold">{t("providerDesk.threadTitle")}</h3>
            <p className="text-sm">{t("providerDesk.threadNote")}</p>
            {snap.messages.length ? (
              <ul className="space-y-2">
                {snap.messages.map((m: ThreadMessageRow) => (
                  <li key={m.id} className="rounded-lg border p-2">
                    <div className="text-xs"><strong>{t(m.author === "PROVIDER" ? "providerDesk.authorProvider" : "providerDesk.authorOps")}</strong></div>
                    <div className="text-xs"><span dir="ltr">{m.atIso.slice(0, 10)}</span></div>
                    <p>{t(`providerDesk.${m.bodyKey}`)}</p>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title={t("providerDesk.emptyRows")} />}
          </section>
        </div>
      ),
    },
  ];

  return (
    <KiorlyUIProvider lang={lang} dir={dir}>
      <div dir={dir} className="space-y-4 p-4" data-testid="provider-pay-page" data-integration={snap.integration}>
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold">{t("providerDesk.title")}</h1>
            {snap.integration === "FIXTURE_PREVIEW" ? <StatusPill tone="info">{t("providerDesk.previewBadge")}</StatusPill> : null}
          </div>
          <p>{t("providerDesk.subtitle")}</p>
          {snap.integration === "NOT_INTEGRATED" ? (
            <div className="rounded-xl border p-3 space-y-2" data-testid="not-integrated-banner">
              <p>{t("providerDesk.notIntegratedBanner")}</p>
              <Link to="/pay" className="underline">{t("providerDesk.linkExistingPayouts")}</Link>
            </div>
          ) : null}
        </header>
        {notice ? (
          <div role="status" aria-live="polite" className="flex flex-wrap gap-2 rounded-xl border p-3" data-testid="action-notice" data-tone={notice.tone}>
            <span>{t(`providerDesk.${notice.textKey}`)}</span>
            {notice.code ? <code dir="ltr">{notice.code}</code> : null}
          </div>
        ) : null}
        <Tabs label={t("providerDesk.tabsAria")} items={tabItems} value={tab} onValueChange={setTab} dir={dir} />
        <Dialog
          ref={dialogRef}
          open={dialogOpen}
          onOpenChange={(o) => { if (!o && !busy) setPendingConfirm(null); }}
          title={pendingConfirm === "appeal" ? t("providerDesk.appealTitle") : t("providerDesk.disputeTitle")}
          description={t("providerDesk.subtitle")}
          closeLabel={t("common.close")}
          dismissible={!busy}
          data-testid="pay-confirm-dialog"
          footer={(
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} data-testid="cancel-confirm-action" onClick={() => setPendingConfirm(null)}>{t("common.cancel")}</Button>
              <Button type="button" variant="primary" disabled={busy} data-testid="confirm-submit-action" onClick={() => void confirmAction()}>{pendingConfirm === "appeal" ? t("providerDesk.submitAppealAction") : t("providerDesk.submitDisputeAction")}</Button>
            </div>
          )}
        >
          <p className="text-sm"><span dir="ltr" data-testid="confirm-ref-preview">{pendingConfirm === "appeal" ? aSubject : dSubject}</span></p>
        </Dialog>
      </div>
    </KiorlyUIProvider>
  );
}
