import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { EmptyState, Skeleton } from "@/brand/ui-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RateSection, SettlementStatement, type RateView } from "@/features/admin/kiorly-commission-parts";
import { useClinicsQuery } from "@/lib/api-hooks";
import { apiGet } from "@/lib/http";

const B = "/api/v1/billing/kiorex-commissions";

/**
 * COM-2 / COM-3 inside Growth (same card as Pharmacy and Lab): the commission rate Kiorly set (with its disclosure, counsel status and collection timeline) and the monthly settlement statement
 * (CSV and print). Read only; the figures are the ones Kiorly finance sees. Shown to the roles that may see money; everyone else gets one line saying so.
 */
export function CommissionSettlement({ clinicId }: { clinicId: string }) {
  const { t } = useTranslation();
  const clinics = useClinicsQuery();
  const currency = clinics.data?.find((c) => c.id === clinicId)?.defaultCurrency ?? clinics.data?.[0]?.defaultCurrency;
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const access = useQuery({ queryKey: ["billing", "kiorex-com", "access"], queryFn: () => apiGet<{ canView: boolean }>(`${B}/access`), retry: false });
  const rate = useQuery({ queryKey: ["billing", "kiorex-com", "rate", "growth"], queryFn: () => apiGet<RateView>(`${B}/rate`), enabled: access.data?.canView === true, retry: false });
  return (
    <Card data-testid="growth-commission" className="min-w-0">
      <CardHeader>
        <CardTitle className="text-base">{t("growth.commission.title")}</CardTitle>
        <CardDescription>{t("kiorexCom.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {access.isPending ? <div className="space-y-2" aria-hidden><Skeleton className="h-10" /><Skeleton className="h-24" /></div> : null}
        {access.isError ? <EmptyState tone="error" compact title={t("growth.loadError")} action={<Button size="sm" variant="outline" onClick={() => void access.refetch()}>{t("growth.retry")}</Button>} /> : null}
        {access.data && !access.data.canView ? <p className="text-sm text-muted-foreground" data-testid="growth-commission-role">{t("kiorexCom.noAccess")}</p> : null}
        {access.data?.canView ? (
          <Tabs defaultValue="rate">
            <TabsList>
              <TabsTrigger value="rate" data-testid="growth-commission-tab-rate">{t("kiorexCom.rate.title")}</TabsTrigger>
              <TabsTrigger value="statement" data-testid="growth-commission-tab-statement">{t("kiorexCom.stmt.title")}</TabsTrigger>
            </TabsList>
            <TabsContent value="rate" className="mt-4">
              {rate.isPending ? <Skeleton className="h-24" /> : null}
              {rate.isError ? <EmptyState tone="error" compact title={t("growth.loadError")} action={<Button size="sm" variant="outline" onClick={() => void rate.refetch()}>{t("growth.retry")}</Button>} /> : null}
              {rate.data ? <RateSection rate={rate.data} currency={currency} /> : null}
            </TabsContent>
            <TabsContent value="statement" className="mt-4 space-y-3">
              <div className="space-y-1">
                <Label htmlFor="growth-commission-month">{t("growth.commission.period")}</Label>
                <input id="growth-commission-month" type="month" value={period} onChange={(e) => /^\d{4}-\d{2}$/.test(e.target.value) && setPeriod(e.target.value)} className="block h-11 rounded-md border bg-background px-2 text-sm" data-testid="growth-commission-month" />
              </div>
              <SettlementStatement base={B} period={period} />
            </TabsContent>
          </Tabs>
        ) : null}
      </CardContent>
    </Card>
  );
}
