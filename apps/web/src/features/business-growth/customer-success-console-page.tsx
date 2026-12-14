import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";

type StatusDto = {
  flag: string;
  counts: { leads: number; openSwitchProjects: number; activePartners: number; csAtRisk: number };
};

type CsAccount = {
  id: string;
  tenantId: string;
  healthScore: number;
  healthBand: string;
  csmUserId: string | null;
  atRiskSince: string | null;
};

type HealthForm = {
  productUsageFrequency: number;
  activeEmployeeRatio: number;
  featureAdoption: number;
  operationalActivity: number;
  subscriptionStatus: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "PAUSED";
  openPaymentIssues: number;
  openSupportIncidents: number;
  unresolvedMigrationIssues: number;
  trainingCompletion: number;
  satisfactionScore: number | null;
  accountEngagement: number;
  daysToRenewal: number | null;
};

const DEFAULT_HEALTH: HealthForm = {
  productUsageFrequency: 50,
  activeEmployeeRatio: 0.5,
  featureAdoption: 40,
  operationalActivity: 40,
  subscriptionStatus: "ACTIVE",
  openPaymentIssues: 0,
  openSupportIncidents: 0,
  unresolvedMigrationIssues: 0,
  trainingCompletion: 50,
  satisfactionScore: 70,
  accountEngagement: 50,
  daysToRenewal: 90,
};

export function CustomerSuccessConsolePage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [tenantId, setTenantId] = useState("");
  const [health, setHealth] = useState<HealthForm>(DEFAULT_HEALTH);

  const role = user?.role;
  const roles = user?.roles ?? [];
  const isPlatform = role === "platform_super_admin" || roles.includes("platform_super_admin");
  const allowed =
    role === "sales_rep" ||
    role === "platform_super_admin" ||
    roles.includes("sales_rep") ||
    roles.includes("platform_super_admin");
  if (!user) return <Navigate to="/login" replace />;
  if (!allowed) return <Navigate to="/" replace />;

  const statusQ = useQuery({
    queryKey: ["bg", "status"],
    queryFn: () => apiGet<StatusDto>("/api/v1/business-growth/status"),
  });

  const accountsQ = useQuery({
    queryKey: ["bg", "cs"],
    queryFn: () => apiGet<CsAccount[]>("/api/v1/business-growth/customer-success"),
    enabled: isPlatform,
    retry: false,
  });

  const upsert = useMutation({
    mutationFn: () =>
      apiPost<CsAccount>(`/api/v1/business-growth/customer-success/${encodeURIComponent(tenantId.trim())}`, {
        health,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["bg"] });
    },
  });

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-4" data-testid="cs-console">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("bgCs.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("bgCs.subtitle")}</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/rep/crm">{t("bgCs.backCrm")}</Link>
        </Button>
      </div>

      {statusQ.data ? (
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4" data-testid="bg-cs-counts">
          <Stat label={t("bgCs.statLeads")} value={statusQ.data.counts.leads} />
          <Stat label={t("bgCs.statSwitch")} value={statusQ.data.counts.openSwitchProjects} />
          <Stat label={t("bgCs.statPartners")} value={statusQ.data.counts.activePartners} />
          <Stat label={t("bgCs.statAtRisk")} value={statusQ.data.counts.csAtRisk} />
        </div>
      ) : null}

      <section className="space-y-2">
        <h2 className="font-medium">{t("bgCs.healthBands")}</h2>
        {accountsQ.isError ? (
          <p className="text-sm text-amber-700" data-testid="bg-cs-flag-off">
            {t("bgCs.flagOff")}
          </p>
        ) : null}
        {!isPlatform ? <p className="text-sm text-muted-foreground">{t("bgCs.platformListOnly")}</p> : null}
        <ul className="divide-y rounded-lg border">
          {(accountsQ.data ?? []).map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 p-3 text-sm" data-testid="bg-cs-row">
              <div>
                <p className="font-medium">{a.tenantId}</p>
                <p className="text-muted-foreground">
                  {a.healthBand} · score {a.healthScore}
                </p>
              </div>
            </li>
          ))}
          {accountsQ.isSuccess && (accountsQ.data?.length ?? 0) === 0 ? (
            <li className="p-3 text-sm text-muted-foreground">{t("bgCs.empty")}</li>
          ) : null}
        </ul>
      </section>

      {isPlatform ? (
        <section className="space-y-3 rounded-lg border p-4">
          <h2 className="font-medium">{t("bgCs.scoreForm")}</h2>
          <div className="space-y-1">
            <Label htmlFor="bg-cs-tenant">{t("bgCs.tenantId")}</Label>
            <Input
              id="bg-cs-tenant"
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              data-testid="bg-cs-tenant"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField
              id="bg-cs-usage"
              label={t("bgCs.usage")}
              value={health.productUsageFrequency}
              onChange={(n) => setHealth((h) => ({ ...h, productUsageFrequency: n }))}
            />
            <NumberField
              id="bg-cs-adoption"
              label={t("bgCs.adoption")}
              value={health.featureAdoption}
              onChange={(n) => setHealth((h) => ({ ...h, featureAdoption: n }))}
            />
            <NumberField
              id="bg-cs-engagement"
              label={t("bgCs.engagement")}
              value={health.accountEngagement}
              onChange={(n) => setHealth((h) => ({ ...h, accountEngagement: n }))}
            />
            <div className="space-y-1">
              <Label htmlFor="bg-cs-sub">{t("bgCs.subscription")}</Label>
              <select
                id="bg-cs-sub"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={health.subscriptionStatus}
                onChange={(e) =>
                  setHealth((h) => ({
                    ...h,
                    subscriptionStatus: e.target.value as HealthForm["subscriptionStatus"],
                  }))
                }
              >
                {(["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "PAUSED"] as const).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {upsert.isError ? <p className="text-sm text-destructive">{String(upsert.error)}</p> : null}
          {upsert.isSuccess ? (
            <p className="text-sm text-teal-800" data-testid="bg-cs-saved">
              {t("bgCs.saved", {
                band: upsert.data.healthBand,
                score: upsert.data.healthScore,
              })}
            </p>
          ) : null}
          <Button disabled={!tenantId.trim() || upsert.isPending} onClick={() => upsert.mutate()} data-testid="bg-cs-save">
            {t("bgCs.save")}
          </Button>
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </div>
  );
}
