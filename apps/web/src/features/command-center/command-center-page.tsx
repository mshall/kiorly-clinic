import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Card, CardBoard, CardLabel, CardList, ListRow } from "@/brand/cards/Cards";
import { PageHeader } from "@/brand/ui-kit";
import { Button } from "@/components/ui/button";
import { localeForLanguage } from "@/lib/locale-display";
import "./command-center-i18n";
import { ActionRow } from "./action-card";
import { BriefingCard } from "./briefing-card";
import { ScenarioCard } from "./scenario-card";
import { useCommandCenter, useCommandCenterActions } from "./command-center-api";
import { ServicesCard } from "./services-card";

export function CommandCenterPage() {
  const { t, i18n } = useTranslation();
  const q = useCommandCenter(i18n.language);
  const { detect } = useCommandCenterActions();
  const locale = localeForLanguage(i18n.language);
  const money = (minor: number, currency: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
  const date = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso));

  if (!q.data) return <p className="text-sm text-muted-foreground" data-testid="cc-state">{q.isError || q.fetchStatus === "idle" ? t("commandCenter.unavailable") : t("commandCenter.loading")}</p>;
  const { view, workQueue, services, retention } = q.data;
  const findings = [...view.sections.moneyLost, ...view.sections.waste, ...view.sections.needsAttention].filter((f, i, all) => all.findIndex((x) => x.dedupeKey === f.dedupeKey) === i);
  const lang = i18n.language.startsWith("ar") ? "ar" : "en";

  return (
    <div className="space-y-6" data-testid="command-center" data-kc-brand="clinic">
      <PageHeader title={t("commandCenter.title")} description={t("commandCenter.subtitle", { from: date(view.scope.from), to: date(view.scope.to) })} />
      <p className="text-sm">
        <Button asChild size="sm" variant="outline">
          <Link to="/ops-depth" data-testid="cc-ops-depth-link">{t("opsDepth.title")}</Link>
        </Button>
      </p>

      <CardBoard>
        <Card wide critical={workQueue.some((w) => w.severity === "P0")}>
          <CardLabel>{t("commandCenter.queue")}</CardLabel>
          {workQueue.length === 0 ? <p className="kc-sub">{t("commandCenter.noQueue")}</p> : (
            <CardList>
              {workQueue.map((w) => (
                <ListRow key={w.code} title={`${w.count} · ${t(`commandCenter.codes.${w.code}`)}`} sub={w.oldestAt ? t("commandCenter.oldest", { date: date(w.oldestAt) }) : undefined} end={<Button asChild size="sm" variant="outline"><Link to={w.href}>{t("commandCenter.go")}</Link></Button>} />
              ))}
            </CardList>
          )}
        </Card>

        {view.sections.howIsBusiness.map((m) => (
          <Card key={m.id} size="dense" data-testid={`cc-metric-${m.id}`}>
            <CardLabel>{m.label}</CardLabel>
            <p className="kc-stat kc-stat--dense kc-static">{m.valueMinor === null ? <><span aria-hidden="true">—</span><span className="kc-sr">{t("commandCenter.notAvailable")}</span></> : money(m.valueMinor, m.currency)}</p>
            <p className="kc-sub">{m.valueMinor === null ? t("commandCenter.notAvailable") : t(`commandCenter.nature.${m.nature}`)}</p>
          </Card>
        ))}

        <Card wide>
          <CardLabel>{t("commandCenter.actions")}</CardLabel>
          <p className="kc-sub">{t("commandCenter.findings", { count: findings.length })}</p>
          {findings.length ? <CardList>{findings.slice(0, 10).map((f) => <ListRow key={f.dedupeKey} title={f.title[lang]} end={f.impact ? money(f.impact.amountMinor, f.impact.currency) : undefined} />)}</CardList> : null}
          <Button size="sm" variant="outline" disabled={detect.isPending} onClick={() => detect.mutate()} data-testid="cc-detect">{t("commandCenter.record")}</Button>
          <div className="mt-3 flex flex-col gap-4">
            {view.sections.actions.map((a) => <ActionRow key={a.id} item={a} money={money} />)}
          </div>
          {view.notChecked.length ? <p className="kc-sub">{t("commandCenter.notChecked", { list: view.notChecked.map((r) => t(`commandCenter.rules.${r}`, { defaultValue: r })).join("، ") })}</p> : null}
        </Card>

        <BriefingCard />

        {services.items.length ? <ServicesCard services={services} money={money} /> : null}
        <ScenarioCard money={money} />

        <Card wide>
          <CardLabel>{t("commandCenter.retention")}</CardLabel>
          <p className="kc-sub">{t("commandCenter.retentionText", { lapsed: retention.lapsed, cohort: retention.cohortSize })}</p>
        </Card>
      </CardBoard>
    </div>
  );
}
