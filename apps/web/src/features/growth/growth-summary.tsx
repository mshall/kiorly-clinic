import { useTranslation } from "react-i18next";
import { EmptyState, Skeleton } from "@/brand/ui-kit";
import { Button } from "@/components/ui/button";
import { localeForLanguage } from "@/lib/locale-display";
import { usePerformance } from "./growth-api";

/** One row of tiles on the first screen of Growth: the same "last 30 days at a glance" the Pharmacy and Lab Growth pages open with. Counts only. */
export function GrowthSummary({ clinicId }: { clinicId: string }) {
  const { t, i18n } = useTranslation();
  const locale = localeForLanguage(i18n.language);
  const q = usePerformance(clinicId, 30);
  const p = q.data;
  const n = (v: number | undefined) => (v === undefined ? "-" : v.toLocaleString(locale));
  const tiles: Array<[string, string, number | undefined]> = [
    ["visits", t("growth.summary.visits"), p?.links.visits],
    ["bookings", t("growth.summary.bookings"), p?.links.bookings],
    ["attended", t("growth.summary.attended"), p?.links.attended],
    ["kiorly", t("growth.summary.viaKiorly"), p?.marketplaceOriginated.bookings],
  ];
  return (
    <section aria-labelledby="growth-summary-h" data-testid="growth-summary">
      <h2 id="growth-summary-h" className="mb-2 text-sm font-semibold text-muted-foreground">{p && p.days !== 30 ? t("growth.perf.days", { days: p.days }) : t("growth.summary.period")}</h2>
      {q.isError ? <EmptyState tone="error" compact title={t("growth.loadError")} action={<Button size="sm" variant="outline" onClick={() => void q.refetch()}>{t("growth.retry")}</Button>} /> : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([id, label, v]) => (
            <div key={id} className="min-w-0 rounded-xl border bg-card p-3 shadow-sm sm:p-4" data-testid={`growth-stat-${id}`}>
              <div className="truncate text-xs text-muted-foreground">{label}</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums ltr-nums">{q.isPending ? <Skeleton className="h-8 w-14" /> : n(v)}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
