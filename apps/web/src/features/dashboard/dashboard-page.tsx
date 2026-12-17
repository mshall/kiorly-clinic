import { useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, MonitorUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/brand/ui-kit";
import { Card, CardLabel, CardState, Stat } from "@/brand/cards/Cards";
import { Dashboard } from "@/brand/cards/Dashboard";
import type { Eligibility } from "@/brand/cards/dashboard-engine";
import { apiLayoutStore } from "@/lib/dashboard-layout-store";
import { dashboardRegistry, dashboardStoreKey, dashboardTemplate } from "@/features/dashboard/dashboard-registry";
import { dashboardLabels } from "@/features/dashboard/dashboard-labels";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import { defaultHomeForRole } from "@/lib/nav-policy";
import { useAuthStore } from "@/stores/auth-store";
import { useDashboardKpisQuery, useDashboardTodayQuery } from "@/lib/api-hooks";
import { canViewDashboardFinancialKpis, canViewDashboardHrKpis } from "@/lib/dashboard-kpi-policy";
import { formatMultiCurrencyAmounts } from "@/lib/money-display";
import { localeForLanguage } from "@/lib/locale-display";
import { OnboardingChecklistCard } from "@/features/dashboard/onboarding-checklist-card";
import { MarketplaceHomeCard } from "@/features/kiorly/kiorly-home-card";
import { TwinlitPanel } from "@/features/dashboard/TwinlitPanel";
import { CommandCenterCard } from "@/features/command-center/command-center-card";

type Tone = "good" | "warn" | "bad";

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const navTabKeys = useAuthStore((s) => s.user?.navTabKeys);
  const roleNavTabKeys = useAuthStore((s) => s.user?.roleNavTabKeys);
  const home = defaultHomeForRole(role, navTabKeys, roleNavTabKeys);
  const { data, isPending, isError, error } = useDashboardKpisQuery();
  const todayQ = useDashboardTodayQuery();
  const locale = localeForLanguage(i18n.language);
  const todayDateLabel = useMemo(() => {
    const raw = todayQ.data?.date;
    if (!raw) return "";
    const d = new Date(`${raw}T12:00:00`);
    if (Number.isNaN(d.getTime())) return raw;
    return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(d);
  }, [todayQ.data?.date, locale]);
  const showFinancial = canViewDashboardFinancialKpis(role);
  const showHr = canViewDashboardHrKpis(role);
  const who = useMemo<Eligibility>(
    () => ({ context: "clinic", capabilities: new Set([...(showFinancial ? ["money"] : []), ...(showHr ? ["hr"] : [])]) }),
    [showFinancial, showHr],
  );

  const revenueDisplay = formatMultiCurrencyAmounts(data?.revenueByCurrency ?? [], locale);
  const expensesDisplay = formatMultiCurrencyAmounts(data?.expensesByCurrency ?? [], locale);
  const netByCurrency = (() => {
    const revenue = new Map((data?.revenueByCurrency ?? []).map((row) => [row.currency, row.amount]));
    const expenses = new Map((data?.expensesByCurrency ?? []).map((row) => [row.currency, row.amount]));
    const currencies = new Set([...revenue.keys(), ...expenses.keys()]);
    return [...currencies]
      .map((currency) => ({
        currency,
        amount: (revenue.get(currency) ?? 0) - (expenses.get(currency) ?? 0),
      }))
      .filter((row) => row.amount !== 0)
      .sort((a, b) => a.currency.localeCompare(b.currency));
  })();
  const netDisplay = formatMultiCurrencyAmounts(netByCurrency, locale);

  if (home !== "/") {
    return <Navigate to={home} replace />;
  }

  const today = todayQ.data;
  const flowTotal = Math.max(today?.appointments ?? 0, 1);
  const pct = (n: number) => Math.min(100, Math.round((n / flowTotal) * 100));

  const todayValues: Record<string, { value: number | undefined; tone?: Tone; money?: boolean }> = {
    "today-appointments": { value: today?.appointments },
    "today-checked-in": { value: today?.checkedIn },
    "today-waiting": { value: today?.waiting, tone: "warn" },
    "today-seen": { value: today?.seen, tone: "good" },
    "today-no-shows": { value: today?.noShows, tone: "bad" },
  };
  const periodValues: Record<string, number | undefined> = {
    patients: data?.patients,
    encounters: data?.encountersPeriodTotal ?? data?.encounters30d,
    appointments: data?.appointmentsPeriodTotal,
    branches: data?.branches,
    headcount: data?.headcount,
    employees: data?.employeeCount,
  };
  const moneyValues: Record<string, { display: string; tone?: Tone }> = {
    revenue: { display: revenueDisplay, tone: "good" },
    expenses: { display: expensesDisplay, tone: "warn" },
    net: { display: netDisplay },
    "today-collected": { display: formatMultiCurrencyAmounts(today?.collectedByCurrency ?? [], locale), tone: "good" },
  };

  const renderWidget = (typeId: string, category: string, title: string): ReactNode => {
    const isToday = category === "today";
    const pending = isToday ? todayQ.isPending : isPending;
    const failed = isToday ? todayQ.isError : isError;
    const tone = todayValues[typeId]?.tone ?? moneyValues[typeId]?.tone;
    const state = pending ? "loading" : failed ? "error" : "ready";
    let body: ReactNode;
    if (typeId === "today-flow") {
      body = today ? (
        <div role="img" aria-label={`${t("dashboard.today.seen")} ${pct(today.seen)}%`} className="flex h-3 overflow-hidden rounded-full bg-muted">
          <span className="bg-[hsl(var(--success))]" style={{ width: `${pct(today.seen)}%` }} />
          <span className="bg-[hsl(var(--info))]" style={{ width: `${pct(Math.max(today.checkedIn - today.seen, 0))}%` }} />
          <span className="bg-[hsl(var(--warning))]" style={{ width: `${pct(today.noShows)}%` }} />
        </div>
      ) : <Stat value={null} unknownLabel={t("dashboard.unknown")} />;
    } else if (typeId in moneyValues) {
      body = <p className="kc-stat kc-stat--dense kc-static"><span className="ltr-nums wrap-break-word">{moneyValues[typeId].display || "—"}</span></p>;
    } else {
      const money = todayValues[typeId]?.money;
      const value = isToday ? todayValues[typeId]?.value : periodValues[typeId];
      body = <Stat size="dense" value={value ?? null} unknownLabel={t("dashboard.unknown")} critical={money || tone === "bad" || tone === "warn"} format={(n) => fmt(n, locale, money)} />;
    }
    return (
      <Card size="dense" critical={tone === "bad" || tone === "warn" || category === "money" || typeId === "today-collected"} className={tone ? `kc-tone-${tone}` : undefined}>
        <CardLabel as="h3">{title}</CardLabel>
        <CardState state={state} loading={t("common.loading")} empty={null} error={t("dashboard.loadError")}>{body}</CardState>
      </Card>
    );
  };

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title={t("dashboard.title")}
        description={
          <>
            {t("dashboard.subtitle")}
            {data?.periodFrom && data?.periodTo ? (
              <span className="ms-2 inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs ltr-nums">{data.periodFrom} → {data.periodTo}</span>
            ) : null}
          </>
        }
        actions={
          <>
            <CommandCenterCard />
            <Button asChild variant="outline" size="sm"><Link to="/front-desk/board"><MonitorUp className="size-4" />{t("frontDesk.liveBoard", "Live clinic board")}</Link></Button>
            <Button asChild size="sm"><Link to="/appointments?book=1"><CalendarPlus className="size-4" />{t("appointments.book", "Book an appointment")}</Link></Button>
          </>
        }
      />
      <OnboardingChecklistCard />
      <MarketplaceHomeCard />

      {isError ? (
        <EmptyState tone="error" compact title={t("dashboard.loadError")} description={error instanceof Error ? error.message : undefined} />
      ) : null}

      {todayQ.data ? (
        <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span aria-hidden className="relative inline-flex size-2"><span className="absolute inset-0 rounded-full bg-[hsl(var(--success))] opacity-60 motion-safe:animate-ping" /><span className="relative size-2 rounded-full bg-[hsl(var(--success))]" /></span>
          {t("dashboard.todayLive")}
          <span className="text-xs font-normal text-muted-foreground ltr-nums">{todayDateLabel}</span>
        </h2>
      ) : null}

      <TwinlitPanel snap={today} />

      <Dashboard
        registry={dashboardRegistry}
        template={dashboardTemplate}
        who={who}
        store={apiLayoutStore}
        storeKey={dashboardStoreKey}
        labels={dashboardLabels(t)}
        title={(d) => t(d.titleKey)}
        category={(key) => t(`dashboard.layout.category.${key}`)}
        renderWidget={(x, d) => renderWidget(x.typeId, d.category, t(d.titleKey))}
      />
    </div>
  );
}

function fmt(value: number, locale: string, money?: boolean) {
  return new Intl.NumberFormat(locale, money ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined).format(value);
}
