import { StatusChip } from "@/brand/ui-kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/http";
import { ErrorBlock, Field, LoadingBlock, selectClass } from "../nurse/nurse-shared";
import { fmtDate, todayIso, useErrorText } from "../nurse/nurse-shared-utils";
import { activeVersion, flattenTree, parseThresholdForm, type EnterprisePolicy, type OrgStructure, type PolicyVersion } from "./enterprise-org-model";
import { ENTERPRISE_ORG_KEYS } from "./enterprise-org-keys";

const RULE_KEYS = ["discountPercentThreshold", "refundAmountMinor", "purchaseOrderAmountMinor"] as const;

function RulesSummary({ rules }: { rules: Record<string, unknown> }) {
  const { t } = useTranslation();
  const entries = RULE_KEYS.filter((k) => typeof rules[k] === "number");
  if (entries.length === 0) return <span className="text-muted-foreground">-</span>;
  return (
    <ul className="space-y-0.5">
      {entries.map((k) => (<li key={k}>{t(`enterpriseOrg.policies.rules.${k}`)}: <span className="font-medium">{String(rules[k])}</span></li>))}
    </ul>
  );
}

const versionTone = (v: PolicyVersion) => (v.status === "PUBLISHED" ? "good" : v.status === "SUPERSEDED" ? "neutral" : "warn");

/** Policy list with version history (newest first) and a publish form for approval-threshold policies (versioned, effective-dated). */
export function PoliciesPanel({ canPublish }: { canPublish: boolean }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const errorText = useErrorText();
  const qc = useQueryClient();
  const policies = useQuery({ queryKey: ENTERPRISE_ORG_KEYS.policies, queryFn: () => apiGet<EnterprisePolicy[]>("/api/v1/enterprise-org/policies"), retry: false });
  const structure = useQuery({ queryKey: ENTERPRISE_ORG_KEYS.structure, queryFn: () => apiGet<OrgStructure>("/api/v1/enterprise-org/structure"), retry: false });
  const [scopeNodeId, setScopeNodeId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(todayIso());
  const [form, setForm] = useState({ discountPercentThreshold: "", refundAmountMinor: "", purchaseOrderAmountMinor: "" });
  const parsed = parseThresholdForm(form);

  const publish = useMutation({
    mutationFn: () => {
      if (!parsed.ok) throw new Error("invalid");
      return apiPost("/api/v1/enterprise-org/policies/publish", {
        kind: "APPROVAL_THRESHOLDS",
        scopeNodeId: scopeNodeId || undefined,
        rules: parsed.rules,
        effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`).toISOString(),
      });
    },
    onSuccess: () => {
      toast.success(t("enterpriseOrg.policies.published"));
      setForm({ discountPercentThreshold: "", refundAmountMinor: "", purchaseOrderAmountMinor: "" });
      void qc.invalidateQueries({ queryKey: ENTERPRISE_ORG_KEYS.policies });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  const nodes = structure.data ? flattenTree(structure.data.enterpriseTree).map((f) => f.node) : [];
  const scopeLabel = (p: EnterprisePolicy) => (p.scopeNode ? p.scopeNode.nameEn : t("enterpriseOrg.policies.orgWide"));

  return (
    <div className="space-y-4">
      {policies.isLoading ? <LoadingBlock /> : null}
      {policies.isError ? <ErrorBlock error={policies.error} onRetry={() => void policies.refetch()} /> : null}
      {policies.data && policies.data.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="eo-policies-empty">{t("enterpriseOrg.policies.empty")}</p> : null}
      <ul className="space-y-3" data-testid="eo-policies">
        {policies.data?.map((p) => {
          const live = activeVersion(p);
          return (
            <li key={p.id}>
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                    <span>{t("enterpriseOrg.policies.kinds.APPROVAL_THRESHOLDS", p.kind)} · {scopeLabel(p)}</span>
                    {live ? <StatusChip tone="good">{t("enterpriseOrg.policies.activeVersion", { version: live.version })}</StatusChip> : <StatusChip tone="neutral">{t("enterpriseOrg.policies.noActive")}</StatusChip>}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="font-medium">{t("enterpriseOrg.policies.history")}</p>
                  <ul className="space-y-2">
                    {p.versions.map((v) => (
                      <li key={v.id} className="rounded-md border p-2" data-testid="eo-policy-version">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">{t("enterpriseOrg.policies.version", { version: v.version })}</span>
                          <StatusChip tone={versionTone(v)}>{t(`enterpriseOrg.policies.status.${v.status}`, v.status)}</StatusChip>
                        </div>
                        <p className="text-muted-foreground">{t("enterpriseOrg.policies.effective", { from: fmtDate(v.effectiveFrom), to: v.effectiveTo ? fmtDate(v.effectiveTo) : t("enterpriseOrg.policies.open") })}</p>
                        <RulesSummary rules={v.rules} />
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
      {canPublish ? (
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-base">{t("enterpriseOrg.policies.publishTitle")}</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" data-testid="eo-policy-form" onSubmit={(e) => { e.preventDefault(); if (parsed.ok) publish.mutate(); }}>
              <p className="text-sm text-muted-foreground">{t("enterpriseOrg.policies.publishHelp")}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("enterpriseOrg.policies.scope")} htmlFor="eo-policy-scope">
                  <select id="eo-policy-scope" className={selectClass} value={scopeNodeId} onChange={(e) => setScopeNodeId(e.target.value)}>
                    <option value="">{t("enterpriseOrg.policies.orgWide")}</option>
                    {nodes.map((n) => (<option key={n.id} value={n.id}>{`${t(`enterpriseOrg.nodeTypes.${n.nodeType}`)} · ${ar && n.nameAr ? n.nameAr : n.nameEn}`}</option>))}
                  </select>
                </Field>
                <Field label={t("enterpriseOrg.policies.effectiveFrom")} htmlFor="eo-policy-from"><Input id="eo-policy-from" type="date" className="min-h-11" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} /></Field>
                {RULE_KEYS.map((k) => (
                  <Field key={k} label={t(`enterpriseOrg.policies.rules.${k}`)} htmlFor={`eo-rule-${k}`} hint={t(`enterpriseOrg.policies.hints.${k}`)}>
                    <Input id={`eo-rule-${k}`} inputMode="decimal" className="min-h-11" value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
                  </Field>
                ))}
              </div>
              {!parsed.ok && parsed.error !== "empty" ? <p className="text-sm text-destructive" role="alert">{t(`enterpriseOrg.policies.errors.${parsed.error}`)}</p> : null}
              <Button type="submit" className="min-h-11" disabled={!parsed.ok || !effectiveFrom || publish.isPending}>{t("enterpriseOrg.policies.publish")}</Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="eo-policies-readonly">{t("enterpriseOrg.policies.readOnly")}</p>
      )}
    </div>
  );
}
