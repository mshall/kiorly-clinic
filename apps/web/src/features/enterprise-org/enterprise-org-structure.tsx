import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/http";
import { ErrorBlock, Field, LoadingBlock, selectClass } from "../nurse/nurse-shared";
import { useErrorText } from "../nurse/nurse-shared-utils";
import { ORG_NODE_TYPES, isValidParent, parentOptions, type OrgNodeType, type OrgStructure } from "./enterprise-org-model";
import { ENTERPRISE_ORG_KEYS } from "./enterprise-org-keys";

/** Entity / branch / department management basics: add a node under a valid parent (BRANCH nodes may link a legacy clinic). */
export function StructurePanel({ canWrite }: { canWrite: boolean }) {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith("ar");
  const errorText = useErrorText();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ENTERPRISE_ORG_KEYS.structure, queryFn: () => apiGet<OrgStructure>("/api/v1/enterprise-org/structure"), retry: false });
  const [nodeType, setNodeType] = useState<OrgNodeType>("HOLDING");
  const [parentId, setParentId] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [clinicId, setClinicId] = useState("");

  const tree = q.data?.enterpriseTree ?? [];
  const parents = parentOptions(tree, nodeType);
  const rootOnly = isValidParent(nodeType, null);
  const valid = Boolean(nameEn.trim()) && (rootOnly || Boolean(parentId));

  const create = useMutation({
    mutationFn: () =>
      apiPost("/api/v1/enterprise-org/structure/nodes", {
        nodeType,
        parentId: rootOnly ? undefined : parentId,
        nameEn: nameEn.trim(),
        nameAr: nameAr.trim() || undefined,
        clinicId: nodeType === "BRANCH" && clinicId ? clinicId : undefined,
      }),
    onSuccess: () => {
      toast.success(t("enterpriseOrg.structure.created"));
      setNameEn("");
      setNameAr("");
      setClinicId("");
      void qc.invalidateQueries({ queryKey: ["enterprise-org"] });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  if (q.isLoading) return <LoadingBlock />;
  if (q.isError) return <ErrorBlock error={q.error} onRetry={() => void q.refetch()} />;
  if (!canWrite) {
    return <p className="text-sm text-muted-foreground" data-testid="eo-structure-readonly">{t("enterpriseOrg.structure.readOnly")}</p>;
  }
  const clinics = q.data?.legacyClinicTree ?? [];
  return (
    <Card>
      <CardHeader className="pb-1"><CardTitle className="text-base">{t("enterpriseOrg.structure.addTitle")}</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-3" data-testid="eo-node-form" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("enterpriseOrg.structure.type")} htmlFor="eo-node-type">
              <select id="eo-node-type" className={selectClass} value={nodeType} onChange={(e) => { setNodeType(e.target.value as OrgNodeType); setParentId(""); }}>
                {ORG_NODE_TYPES.map((n) => (<option key={n} value={n}>{t(`enterpriseOrg.nodeTypes.${n}`)}</option>))}
              </select>
            </Field>
            <Field label={t("enterpriseOrg.structure.parent")} htmlFor="eo-node-parent" hint={rootOnly ? t("enterpriseOrg.structure.rootHint") : undefined}>
              <select id="eo-node-parent" className={selectClass} value={parentId} disabled={rootOnly} onChange={(e) => setParentId(e.target.value)}>
                <option value="">{rootOnly ? t("enterpriseOrg.structure.noParent") : t("enterpriseOrg.structure.pickParent")}</option>
                {parents.map((p) => (<option key={p.id} value={p.id}>{`${t(`enterpriseOrg.nodeTypes.${p.nodeType}`)} · ${ar && p.nameAr ? p.nameAr : p.nameEn}`}</option>))}
              </select>
            </Field>
            <Field label={t("enterpriseOrg.structure.nameEn")} htmlFor="eo-node-name-en"><Input id="eo-node-name-en" className="min-h-11" maxLength={120} value={nameEn} onChange={(e) => setNameEn(e.target.value)} /></Field>
            <Field label={t("enterpriseOrg.structure.nameAr")} htmlFor="eo-node-name-ar"><Input id="eo-node-name-ar" className="min-h-11" dir="rtl" maxLength={120} value={nameAr} onChange={(e) => setNameAr(e.target.value)} /></Field>
            {nodeType === "BRANCH" ? (
              <Field label={t("enterpriseOrg.structure.clinic")} htmlFor="eo-node-clinic" hint={t("enterpriseOrg.structure.clinicHint")}>
                <select id="eo-node-clinic" className={selectClass} value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
                  <option value="">{t("enterpriseOrg.structure.noClinic")}</option>
                  {clinics.map((c) => (<option key={c.id} value={c.id}>{c.nameEn}</option>))}
                </select>
              </Field>
            ) : null}
          </div>
          <Button type="submit" className="min-h-11" disabled={!valid || create.isPending}>{t("enterpriseOrg.structure.add")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
