import { PageHeader, StatusChip } from "@/brand/ui-kit";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, apiGet } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";
import { ErrorBlock, LoadingBlock } from "../nurse/nurse-shared";
import { errorCode } from "../nurse/nurse-shared-utils";
import { classifyGate, enterpriseOrgPermissions, flattenTree, type EnterpriseOrgStatus, type OrgStructure } from "./enterprise-org-model";
import { ENTERPRISE_ORG_KEYS } from "./enterprise-org-keys";
import { ApprovalsPanel } from "./enterprise-org-approvals";
import { PoliciesPanel } from "./enterprise-org-policies";
import { StructurePanel } from "./enterprise-org-structure";

function GateCallout({ kind }: { kind: "upgrade" | "disabled" }) {
  const { t } = useTranslation();
  return (
    <div className="kx-callout text-sm" data-tone={kind === "upgrade" ? "info" : "warn"} role="status" data-testid={`enterprise-org-${kind}`}>
      <Lock className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">{t(`enterpriseOrg.${kind}.title`)}</p>
        <p className="text-muted-foreground">{t(`enterpriseOrg.${kind}.help`)}</p>
      </div>
    </div>
  );
}

/** Provider-owned enterprise organization workspace: structure, policies and approvals. Plan entitlement `enterprise_org` + flag `clinic.enterprise_org`. */
export function EnterpriseOrgPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const status = useQuery({
    queryKey: ENTERPRISE_ORG_KEYS.status,
    queryFn: () => apiGet<EnterpriseOrgStatus>("/api/v1/enterprise-org/status"),
    retry: false,
  });
  const err = status.error;
  const gate = classifyGate({
    status: status.data,
    errorStatus: err instanceof ApiError ? err.status : null,
    errorCode: errorCode(err),
  });
  const roles = user?.roles?.length ? user.roles : user?.role ? [user.role] : [];
  const perms = enterpriseOrgPermissions(roles, Boolean(user?.isTenantOwner));

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-24 md:pb-6" data-testid="enterprise-org-page">
      <PageHeader
        title={t("enterpriseOrg.title")}
        description={t("enterpriseOrg.subtitle")}
        actions={
          status.data ? (
            <StatusChip tone={status.data.enabled ? "good" : "neutral"}>
              {status.data.enabled ? t("enterpriseOrg.enabled") : t("enterpriseOrg.notEnabled")}
            </StatusChip>
          ) : undefined
        }
      />
      {status.isLoading ? <LoadingBlock /> : null}
      {status.isError && gate === "ready" ? <ErrorBlock error={status.error} onRetry={() => void status.refetch()} /> : null}
      {gate === "upgrade" || gate === "disabled" ? <GateCallout kind={gate} /> : null}
      {status.data && gate === "ready" ? (
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview" data-testid="eo-tab-overview">{t("enterpriseOrg.tabs.overview")}</TabsTrigger>
            <TabsTrigger value="structure" data-testid="eo-tab-structure">{t("enterpriseOrg.tabs.structure")}</TabsTrigger>
            <TabsTrigger value="policies" data-testid="eo-tab-policies">{t("enterpriseOrg.tabs.policies")}</TabsTrigger>
            <TabsTrigger value="approvals" data-testid="eo-tab-approvals">{t("enterpriseOrg.tabs.approvals")}</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-4"><OverviewPanel status={status.data} /></TabsContent>
          <TabsContent value="structure" className="mt-4"><StructurePanel canWrite={perms.canWriteStructure} /></TabsContent>
          <TabsContent value="policies" className="mt-4"><PoliciesPanel canPublish={perms.canPublishPolicy} /></TabsContent>
          <TabsContent value="approvals" className="mt-4"><ApprovalsPanel canResolve={perms.canResolveApprovals} /></TabsContent>
        </Tabs>
      ) : null}
    </div>
  );
}

function OverviewPanel({ status }: { status: EnterpriseOrgStatus }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const structure = useQuery({
    queryKey: ENTERPRISE_ORG_KEYS.structure,
    queryFn: () => apiGet<OrgStructure>("/api/v1/enterprise-org/structure"),
    retry: false,
  });
  const flat = structure.data ? flattenTree(structure.data.enterpriseTree) : [];
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("enterpriseOrg.overview.mode")}</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p data-testid="eo-mode">{status.mode === "enterprise_structure" ? t("enterpriseOrg.overview.modeEnterprise") : t("enterpriseOrg.overview.modeSimple")}</p>
          <p className="text-muted-foreground">{t("enterpriseOrg.overview.nodeCount", { count: status.structureNodeCount })}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("enterpriseOrg.overview.tree")}</CardTitle></CardHeader>
        <CardContent>
          {structure.isLoading ? <LoadingBlock /> : null}
          {structure.isError ? <ErrorBlock error={structure.error} onRetry={() => void structure.refetch()} /> : null}
          {structure.data && flat.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="eo-tree-empty">{t("enterpriseOrg.overview.treeEmpty")}</p> : null}
          {flat.length > 0 ? (
            <ul className="space-y-1 text-sm" data-testid="eo-tree">
              {flat.map(({ node, depth }) => (
                <li key={node.id} style={{ paddingInlineStart: `${depth * 1.25}rem` }} className="flex flex-wrap items-center gap-2">
                  <StatusChip tone="neutral" dot={false}>{t(`enterpriseOrg.nodeTypes.${node.nodeType}`)}</StatusChip>
                  <span className="font-medium">{ar && node.nameAr ? node.nameAr : node.nameEn}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
      {structure.data && structure.data.legacyClinicTree.length > 0 ? (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t("enterpriseOrg.overview.clinics")}</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-2 text-sm text-muted-foreground">{t("enterpriseOrg.overview.clinicsHelp")}</p>
            <ul className="space-y-1 text-sm" data-testid="eo-clinics">
              {structure.data.legacyClinicTree.map((c) => (<li key={c.id}>{c.nameEn}</li>))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
