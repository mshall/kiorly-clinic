import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";

type MigrationJob = {
  id: string;
  organizationName?: string;
  stage?: string;
  status?: string;
  vertical?: string;
  updatedAt?: string;
};

type HubStatus = {
  flag?: string;
  enabled?: boolean;
  phiBoundary?: { patientAccess?: boolean; clinicalAccess?: boolean };
};

export function MigrationOpsConsolePage() {
  const { t, i18n } = useTranslation();
  const ar = i18n.language?.startsWith("ar");
  const user = useAuthStore((s) => s.user);
  const role = user?.role;
  const roles = user?.roles ?? [];
  const allowed =
    role === "sales_rep" ||
    role === "platform_super_admin" ||
    roles.includes("sales_rep") ||
    roles.includes("platform_super_admin");

  if (!user) return <Navigate to="/login" replace />;
  if (!allowed) return <Navigate to="/" replace />;

  const statusQ = useQuery({
    queryKey: ["migration-hub", "status", "ops"],
    queryFn: () => apiGet<HubStatus>("/api/v1/migration-hub/status"),
    retry: false,
  });

  const jobsQ = useQuery({
    queryKey: ["migration-hub", "jobs"],
    queryFn: () => apiGet<MigrationJob[]>("/api/v1/migration-hub/jobs"),
    retry: false,
  });

  const jobs = Array.isArray(jobsQ.data) ? jobsQ.data : [];
  const flagOff = statusQ.isError || statusQ.data?.enabled === false;
  const empty = !jobsQ.isLoading && (jobsQ.isError || jobs.length === 0);

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-6 bg-background p-4" data-testid="migration-ops-console">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("migrationHub.ops.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("migrationHub.ops.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/rep">{t("migrationHub.ops.backRep")}</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/rep/crm">{t("migrationHub.ops.openCrm")}</Link>
          </Button>
        </div>
      </div>

      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="note">
        {t("migrationHub.ops.maskedPhi")}
      </div>

      {flagOff ? (
        <p className="rounded-md border border-dashed border-muted-foreground/30 px-3 py-2 text-sm text-muted-foreground" role="status">
          {t("migrationHub.flagOff")}
        </p>
      ) : null}

      {jobsQ.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("migrationHub.ops.loading")}</p>
      ) : null}

      {empty ? (
        <div className="rounded-lg border border-dashed border-muted-foreground/40 p-6 text-center" data-testid="migration-ops-empty">
          <p className="font-medium">{t("migrationHub.ops.emptyTitle")}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t("migrationHub.ops.emptyBody")}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/migration">{t("migrationHub.ops.openWizard")}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/ops-depth">{t("migrationHub.links.opsDepth")}</Link>
            </Button>
          </div>
        </div>
      ) : null}

      {jobs.length > 0 ? (
        <ul className="divide-y rounded-lg border" data-testid="migration-ops-jobs">
          {jobs.map((job) => (
            <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{job.organizationName ?? job.id}</p>
                <p className="text-muted-foreground">
                  {[job.vertical, job.stage ?? job.status].filter(Boolean).join(ar ? " · " : " · ")}
                </p>
              </div>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{job.status ?? job.stage ?? "—"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
