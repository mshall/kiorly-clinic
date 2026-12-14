import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPatch, apiPost } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";

type Lead = {
  id: string;
  organizationName: string;
  vertical: string;
  status: string;
  priority: string;
  score: number;
  city: string;
};

type StatusDto = {
  flag: string;
  phiBoundary: { patientAccess: false; clinicalAccess: false };
  marketplaceIndependent: boolean;
  counts: { leads: number; openSwitchProjects: number; activePartners: number; csAtRisk: number };
};

export function SalesCrmPage() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [org, setOrg] = useState("");
  const [vertical, setVertical] = useState("CLINIC");
  const [digitalReadiness, setDigitalReadiness] = useState("PAPER");

  const role = user?.role;
  const roles = user?.roles ?? [];
  const allowed = role === "sales_rep" || role === "platform_super_admin" || roles.includes("sales_rep") || roles.includes("platform_super_admin");
  if (!user) return <Navigate to="/login" replace />;
  if (!allowed) return <Navigate to="/" replace />;

  const statusQ = useQuery({
    queryKey: ["bg", "status"],
    queryFn: () => apiGet<StatusDto>("/api/v1/business-growth/status"),
  });
  const leadsQ = useQuery({
    queryKey: ["bg", "leads"],
    queryFn: () => apiGet<Lead[]>("/api/v1/business-growth/leads?mine=1"),
    retry: false,
  });
  const switchQ = useQuery({
    queryKey: ["bg", "switch"],
    queryFn: () => apiGet<unknown[]>("/api/v1/business-growth/switch/projects"),
    retry: false,
  });

  const createLead = useMutation({
    mutationFn: () =>
      apiPost<Lead>("/api/v1/business-growth/leads", {
        organizationName: org.trim(),
        vertical,
        digitalReadiness,
        decisionMakerReached: true,
        city: "",
      }),
    onSuccess: () => {
      setOrg("");
      void qc.invalidateQueries({ queryKey: ["bg"] });
    },
  });

  const advance = useMutation({
    mutationFn: (id: string) => apiPatch(`/api/v1/business-growth/leads/${id}/status`, { status: "CONTACTED" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["bg", "leads"] }),
  });

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-4" data-testid="sales-crm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("bgCrm.title", { defaultValue: ar ? "اكتساب مقدمي الخدمة" : "Provider acquisition CRM" })}</h1>
          <p className="text-sm text-muted-foreground">
            {t("bgCrm.subtitle", {
              defaultValue: ar
                ? "لا صلاحية لسجلات المرضى. المشاركة في السوق اختيارية."
                : "No patient-record access. Marketplace remains optional.",
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/rep/partners">{t("bgCrm.openPartners", { defaultValue: ar ? "الشركاء" : "Partners" })}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/rep/cs">{t("bgCrm.openCs", { defaultValue: ar ? "نجاح العملاء" : "Customer Success" })}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/rep">{t("bgCrm.backRep", { defaultValue: ar ? "بوابة المندوب" : "Rep console" })}</Link>
          </Button>
        </div>
      </div>

      {statusQ.data ? (
        <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4" data-testid="bg-crm-counts">
          <Stat label={ar ? "العملاء المحتملون" : "Leads"} value={statusQ.data.counts.leads} />
          <Stat label={ar ? "مشاريع النقل" : "Switch projects"} value={statusQ.data.counts.openSwitchProjects} />
          <Stat label={ar ? "شركاء نشطون" : "Partners"} value={statusQ.data.counts.activePartners} />
          <Stat label={ar ? "حسابات معرضة للخطر" : "CS at risk"} value={statusQ.data.counts.csAtRisk} />
        </div>
      ) : null}

      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="font-medium">{t("bgCrm.newLead", { defaultValue: ar ? "عميل محتمل جديد" : "New lead" })}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="bg-org">{t("bgCrm.org", { defaultValue: ar ? "المنشأة" : "Organization" })}</Label>
            <Input id="bg-org" value={org} onChange={(e) => setOrg(e.target.value)} data-testid="bg-org" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="bg-vertical">{t("bgCrm.vertical", { defaultValue: ar ? "القطاع" : "Vertical" })}</Label>
            <select
              id="bg-vertical"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={vertical}
              onChange={(e) => setVertical(e.target.value)}
            >
              {["CLINIC", "PHARMACY", "DENTAL", "LAB", "RADIOLOGY", "NURSING", "DOCTOR"].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="bg-digital">{t("bgCrm.digital", { defaultValue: ar ? "الجاهزية الرقمية" : "Digital readiness" })}</Label>
            <select
              id="bg-digital"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={digitalReadiness}
              onChange={(e) => setDigitalReadiness(e.target.value)}
            >
              {["PAPER", "EXCEL", "DESKTOP_LEGACY", "MODERN_SAAS", "UNKNOWN"].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>
        {createLead.isError ? <p className="text-sm text-destructive">{String(createLead.error)}</p> : null}
        <Button disabled={!org.trim() || createLead.isPending} onClick={() => createLead.mutate()} data-testid="bg-create-lead">
          {t("bgCrm.create", { defaultValue: ar ? "إنشاء" : "Create lead" })}
        </Button>
        {leadsQ.isError ? (
          <p className="text-sm text-amber-700" data-testid="bg-flag-off">
            {t("bgCrm.flagOff", {
              defaultValue: ar
                ? "العلم clinic.business_growth_v1 متوقف — الكتابة معطلة حتى التفعيل."
                : "Flag clinic.business_growth_v1 is off — writes disabled until enabled.",
            })}
          </p>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">{t("bgCrm.pipeline", { defaultValue: ar ? "خط الأنابيب" : "Pipeline" })}</h2>
        <ul className="divide-y rounded-lg border">
          {(leadsQ.data ?? []).map((lead) => (
            <li key={lead.id} className="flex items-center justify-between gap-3 p-3 text-sm" data-testid="bg-lead-row">
              <div>
                <p className="font-medium">{lead.organizationName}</p>
                <p className="text-muted-foreground">
                  {lead.vertical} · {lead.priority} · {lead.status} · score {lead.score}
                </p>
              </div>
              {lead.status === "IDENTIFIED" ? (
                <Button size="sm" variant="outline" onClick={() => advance.mutate(lead.id)}>
                  {ar ? "تم التواصل" : "Mark contacted"}
                </Button>
              ) : null}
            </li>
          ))}
          {leadsQ.isSuccess && (leadsQ.data?.length ?? 0) === 0 ? (
            <li className="p-3 text-sm text-muted-foreground">{ar ? "لا عملاء محتملين بعد." : "No leads yet."}</li>
          ) : null}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-medium">{t("bgCrm.switch", { defaultValue: ar ? "كيورلي سويتش" : "Kiorly Switch" })}</h2>
        <p className="text-sm text-muted-foreground">
          {ar ? `مشاريع مفتوحة/معروضة: ${(switchQ.data as unknown[] | undefined)?.length ?? "—"}` : `Listed projects: ${(switchQ.data as unknown[] | undefined)?.length ?? "—"}`}
        </p>
        <Button asChild variant="outline">
          <Link to="/switch">{ar ? "صفحة كيورلي سويتش العامة" : "Public Switch page"}</Link>
        </Button>
      </section>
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
