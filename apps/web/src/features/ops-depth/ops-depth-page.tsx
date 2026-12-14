import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/brand/ui-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost } from "@/lib/http";
import { localeForLanguage } from "@/lib/locale-display";

type OpeningPreview = {
  accepted: Array<{ sourceId: string; name: string; amountMinor?: number }>;
  invalid: string[];
  duplicates: string[];
  errors: Array<{ row: number; category: string; message: string }>;
  totalMinor: number;
};

type RecoveryDash = {
  openCount: number;
  netRecoveredMinor: number;
  opportunities: Array<{
    id: string;
    transactionId: string;
    kind: string;
    netMinor: number;
    status: string;
    currency: string;
  }>;
};

type Status = { enabled: boolean; flag: string };

export function OpsDepthPage() {
  const { t, i18n } = useTranslation();
  const locale = localeForLanguage(i18n.language);
  const money = (minor: number, currency = "EGP") =>
    new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
  const qc = useQueryClient();
  const [csv, setCsv] = useState('sourceId,name,amountMinor\n1,"Branch, Test",50000\n');
  const [preview, setPreview] = useState<OpeningPreview | null>(null);

  const statusQ = useQuery({
    queryKey: ["ops-depth", "status"],
    queryFn: () => apiGet<Status>("/api/v1/ops-depth/status"),
  });

  const recoveryQ = useQuery({
    queryKey: ["ops-depth", "recovery"],
    queryFn: () => apiGet<RecoveryDash>("/api/v1/ops-depth/recovery/dashboard"),
  });

  const jobsQ = useQuery({
    queryKey: ["ops-depth", "jobs"],
    queryFn: () => apiGet<{ items: Array<{ id: string; kind: string; status: string; acceptedCount: number }> }>("/api/v1/ops-depth/migration/jobs"),
  });

  const previewMut = useMutation({
    mutationFn: () =>
      apiPost<OpeningPreview>("/api/v1/ops-depth/migration/opening-balances/preview", {
        csvText: csv,
        persist: false,
      }),
    onSuccess: (data) => setPreview(data),
  });

  const referralsQ = useQuery({
    queryKey: ["ops-depth", "referrals"],
    queryFn: () => apiGet<{ items: Array<{ id: string; state: string; destinationId: string; consentActive: boolean }> }>("/api/v1/ops-depth/referrals"),
  });

  return (
    <div className="space-y-6" data-testid="ops-depth-page">
      <PageHeader title={t("opsDepth.title")} description={t("opsDepth.subtitle")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("opsDepth.flagStatus")}</CardTitle>
          <CardDescription>
            {statusQ.data?.enabled ? t("opsDepth.flagOn") : t("opsDepth.flagOff", { flag: statusQ.data?.flag ?? "clinic.ops_depth_v4" })}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("opsDepth.migrationTitle")}</CardTitle>
          <CardDescription>{t("opsDepth.migrationHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            data-testid="ops-depth-csv"
            className="min-h-32 font-mono text-sm"
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
          />
          <Button data-testid="ops-depth-preview" disabled={previewMut.isPending} onClick={() => previewMut.mutate()}>
            {t("opsDepth.preview")}
          </Button>
          {preview ? (
            <div className="space-y-1 text-sm" data-testid="ops-depth-preview-result">
              <p>{t("opsDepth.accepted", { count: preview.accepted.length, total: money(preview.totalMinor) })}</p>
              <p>{t("opsDepth.rejected", { count: preview.invalid.length })}</p>
              <p>{t("opsDepth.duplicates", { count: preview.duplicates.length })}</p>
              {preview.errors[0] ? <p className="text-destructive">{preview.errors[0].message}</p> : null}
            </div>
          ) : null}
          {jobsQ.data?.items?.length ? (
            <ul className="text-sm text-muted-foreground">
              {jobsQ.data.items.slice(0, 5).map((j) => (
                <li key={j.id}>
                  {j.kind} · {j.status} · {j.acceptedCount}
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("opsDepth.recoveryTitle")}</CardTitle>
          <CardDescription>{t("opsDepth.recoveryHint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2" data-testid="ops-depth-recovery">
          {recoveryQ.isError ? <p className="text-sm text-muted-foreground">{t("opsDepth.recoveryUnavailable")}</p> : null}
          {recoveryQ.data ? (
            <>
              <p className="text-sm">{t("opsDepth.openOpportunities", { count: recoveryQ.data.openCount })}</p>
              <p className="text-lg font-medium">{t("opsDepth.netRecovered", { amount: money(recoveryQ.data.netRecoveredMinor) })}</p>
              <ul className="text-sm">
                {recoveryQ.data.opportunities.slice(0, 10).map((o) => (
                  <li key={o.id}>
                    {o.kind} · {o.transactionId} · {money(o.netMinor, o.currency)}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{t("opsDepth.loading")}</p>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void qc.invalidateQueries({ queryKey: ["ops-depth", "recovery"] });
            }}
          >
            {t("opsDepth.refresh")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("opsDepth.referralsTitle")}</CardTitle>
          <CardDescription>{t("opsDepth.referralsHint")}</CardDescription>
        </CardHeader>
        <CardContent data-testid="ops-depth-referrals">
          {referralsQ.data?.items?.length ? (
            <ul className="text-sm space-y-1">
              {referralsQ.data.items.map((r) => (
                <li key={r.id}>
                  {r.state} → {r.destinationId}
                  {!r.consentActive ? ` · ${t("opsDepth.consentRevoked")}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{t("opsDepth.noReferrals")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
