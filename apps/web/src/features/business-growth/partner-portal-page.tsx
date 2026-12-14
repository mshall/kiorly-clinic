import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiGet, apiPost } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";

type Partner = {
  id: string;
  legalName: string;
  displayName: string;
  category: string;
  tier: string;
  status: string;
  contactEmail: string | null;
};

const PARTNER_CATEGORIES = ["DISTRIBUTOR", "RESELLER", "REFERRAL", "SYSTEM_INTEGRATOR", "OTHER"] as const;

export function PartnerPortalPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [category, setCategory] = useState<(typeof PARTNER_CATEGORIES)[number]>("DISTRIBUTOR");
  const [contactEmail, setContactEmail] = useState("");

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

  const partnersQ = useQuery({
    queryKey: ["bg", "partners"],
    queryFn: () => apiGet<Partner[]>("/api/v1/business-growth/partners"),
    retry: false,
  });

  const createPartner = useMutation({
    mutationFn: () =>
      apiPost<Partner>("/api/v1/business-growth/partners", {
        legalName: legalName.trim(),
        displayName: (displayName.trim() || legalName).trim(),
        category,
        contactEmail: contactEmail.trim() || undefined,
      }),
    onSuccess: () => {
      setLegalName("");
      setDisplayName("");
      setContactEmail("");
      void qc.invalidateQueries({ queryKey: ["bg", "partners"] });
    },
  });

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-4" data-testid="partner-portal">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("bgPartners.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("bgPartners.subtitle")}</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/rep/crm">{t("bgPartners.backCrm")}</Link>
        </Button>
      </div>

      {isPlatform ? (
        <section className="space-y-3 rounded-lg border p-4">
          <h2 className="font-medium">{t("bgPartners.newPartner")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="bg-partner-legal">{t("bgPartners.legalName")}</Label>
              <Input
                id="bg-partner-legal"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                data-testid="bg-partner-legal"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bg-partner-display">{t("bgPartners.displayName")}</Label>
              <Input
                id="bg-partner-display"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                data-testid="bg-partner-display"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bg-partner-category">{t("bgPartners.category")}</Label>
              <select
                id="bg-partner-category"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={category}
                onChange={(e) => setCategory(e.target.value as (typeof PARTNER_CATEGORIES)[number])}
              >
                {PARTNER_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="bg-partner-email">{t("bgPartners.contactEmail")}</Label>
              <Input
                id="bg-partner-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                data-testid="bg-partner-email"
              />
            </div>
          </div>
          {createPartner.isError ? <p className="text-sm text-destructive">{String(createPartner.error)}</p> : null}
          <Button
            disabled={!legalName.trim() || createPartner.isPending}
            onClick={() => createPartner.mutate()}
            data-testid="bg-create-partner"
          >
            {t("bgPartners.create")}
          </Button>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">{t("bgPartners.platformOnlyCreate")}</p>
      )}

      {partnersQ.isError ? (
        <p className="text-sm text-amber-700" data-testid="bg-partners-flag-off">
          {t("bgPartners.flagOff")}
        </p>
      ) : null}

      <section className="space-y-2">
        <h2 className="font-medium">{t("bgPartners.list")}</h2>
        <ul className="divide-y rounded-lg border">
          {(partnersQ.data ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 p-3 text-sm" data-testid="bg-partner-row">
              <div>
                <p className="font-medium">{p.displayName}</p>
                <p className="text-muted-foreground">
                  {p.legalName} · {p.category} · {p.status} · {p.tier}
                </p>
              </div>
            </li>
          ))}
          {partnersQ.isSuccess && (partnersQ.data?.length ?? 0) === 0 ? (
            <li className="p-3 text-sm text-muted-foreground">{t("bgPartners.empty")}</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}
