import { StatusChip } from "@/brand/ui-kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/http";
import { useAuthStore } from "@/stores/auth-store";
import { ErrorBlock, Field, LoadingBlock, selectClass } from "../nurse/nurse-shared";
import { fmtDateTime, useErrorText } from "../nurse/nurse-shared-utils";
import { APPROVAL_KINDS, newIdempotencyKey, type ApprovalKind, type ApprovalRequest, type ApprovalStatus } from "./enterprise-org-model";
import { ENTERPRISE_ORG_KEYS } from "./enterprise-org-keys";

const STATUS_FILTERS: Array<ApprovalStatus | ""> = ["", "PENDING", "APPROVED", "REJECTED"];
const tone = (s: ApprovalStatus) => (s === "APPROVED" ? "good" : s === "REJECTED" ? "bad" : "warn");

/** Approval requests (discount / refund / PO above policy thresholds): list, request, approve or reject. The approver must differ from the requester (API-enforced). */
export function ApprovalsPanel({ canResolve }: { canResolve: boolean }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user?.id);
  const [filter, setFilter] = useState<ApprovalStatus | "">("PENDING");
  const list = useQuery({
    queryKey: [...ENTERPRISE_ORG_KEYS.approvals, filter],
    queryFn: () => apiGet<ApprovalRequest[]>(`/api/v1/enterprise-org/approvals${filter ? `?status=${filter}` : ""}`),
    retry: false,
  });
  const resolve = useMutation({
    mutationFn: (v: { id: string; decision: "APPROVED" | "REJECTED" }) => apiPost(`/api/v1/enterprise-org/approvals/${v.id}/resolve`, { decision: v.decision }),
    onSuccess: (_d, v) => {
      toast.success(t(v.decision === "APPROVED" ? "enterpriseOrg.approvals.approved" : "enterpriseOrg.approvals.rejected"));
      void qc.invalidateQueries({ queryKey: ENTERPRISE_ORG_KEYS.approvals });
    },
    onError: (e) => toast.error(errorText(e)),
  });

  return (
    <div className="space-y-4">
      <RequestForm />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="eo-approval-filter" className="text-sm font-medium">{t("enterpriseOrg.approvals.filter")}</label>
        <select id="eo-approval-filter" className={`${selectClass} max-w-48`} value={filter} onChange={(e) => setFilter(e.target.value as ApprovalStatus | "")}>
          {STATUS_FILTERS.map((s) => (<option key={s || "all"} value={s}>{s ? t(`enterpriseOrg.approvals.status.${s}`) : t("enterpriseOrg.approvals.all")}</option>))}
        </select>
      </div>
      {list.isLoading ? <LoadingBlock /> : null}
      {list.isError ? <ErrorBlock error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && list.data.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="eo-approvals-empty">{t("enterpriseOrg.approvals.empty")}</p> : null}
      <ul className="space-y-2" data-testid="eo-approvals">
        {list.data?.map((a) => {
          const isOwn = me != null && a.requesterUserId === me;
          return (
            <li key={a.id}>
              <Card data-testid="eo-approval-card">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold">{t(`enterpriseOrg.approvals.kinds.${a.kind}`)} · <span className="font-mono text-xs">{a.subjectRef}</span></p>
                    <p className="text-muted-foreground">
                      {a.amountMinor != null ? `${t("enterpriseOrg.approvals.amountMinor")}: ${a.amountMinor}${a.currency ? ` ${a.currency}` : ""} · ` : ""}
                      {a.metadata?.discountPercent != null ? `${a.metadata.discountPercent}% · ` : ""}
                      {fmtDateTime(a.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusChip tone={tone(a.status)}>{t(`enterpriseOrg.approvals.status.${a.status}`)}</StatusChip>
                    {a.status === "PENDING" && canResolve ? (
                      isOwn ? (
                        <span className="text-xs text-muted-foreground">{t("enterpriseOrg.approvals.ownRequest")}</span>
                      ) : (
                        <>
                          <Button size="sm" className="min-h-11" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: a.id, decision: "APPROVED" })}>{t("enterpriseOrg.approvals.approve")}</Button>
                          <Button size="sm" variant="outline" className="min-h-11" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: a.id, decision: "REJECTED" })}>{t("enterpriseOrg.approvals.reject")}</Button>
                        </>
                      )
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RequestForm() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const qc = useQueryClient();
  const [kind, setKind] = useState<ApprovalKind>("DISCOUNT");
  const [subjectRef, setSubjectRef] = useState("");
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("");
  const [key, setKey] = useState(newIdempotencyKey);
  const amountNum = amount.trim() === "" ? undefined : Number(amount);
  const percentNum = percent.trim() === "" ? undefined : Number(percent);
  const numbersOk = (amountNum === undefined || (Number.isInteger(amountNum) && amountNum >= 0)) && (percentNum === undefined || (Number.isFinite(percentNum) && percentNum >= 0 && percentNum <= 100));
  const valid = Boolean(subjectRef.trim()) && numbersOk && (kind === "DISCOUNT" ? percentNum !== undefined : amountNum !== undefined);
  const create = useMutation({
    mutationFn: () =>
      apiPost("/api/v1/enterprise-org/approvals", {
        kind,
        idempotencyKey: key,
        subjectRef: subjectRef.trim(),
        amountMinor: kind === "DISCOUNT" ? undefined : amountNum,
        amountPercent: kind === "DISCOUNT" ? percentNum : undefined,
      }),
    onSuccess: () => {
      toast.success(t("enterpriseOrg.approvals.requested"));
      setSubjectRef("");
      setAmount("");
      setPercent("");
      setKey(newIdempotencyKey());
      void qc.invalidateQueries({ queryKey: ENTERPRISE_ORG_KEYS.approvals });
    },
    onError: (e) => toast.error(errorText(e)),
  });
  return (
    <Card>
      <CardHeader className="pb-1"><CardTitle className="text-base">{t("enterpriseOrg.approvals.requestTitle")}</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-3" data-testid="eo-approval-form" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }}>
          <p className="text-sm text-muted-foreground">{t("enterpriseOrg.approvals.requestHelp")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("enterpriseOrg.approvals.kind")} htmlFor="eo-approval-kind">
              <select id="eo-approval-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as ApprovalKind)}>
                {APPROVAL_KINDS.map((k) => (<option key={k} value={k}>{t(`enterpriseOrg.approvals.kinds.${k}`)}</option>))}
              </select>
            </Field>
            <Field label={t("enterpriseOrg.approvals.subject")} htmlFor="eo-approval-subject" hint={t("enterpriseOrg.approvals.subjectHint")}>
              <Input id="eo-approval-subject" className="min-h-11" maxLength={120} value={subjectRef} onChange={(e) => setSubjectRef(e.target.value)} />
            </Field>
            {kind === "DISCOUNT" ? (
              <Field label={t("enterpriseOrg.approvals.percent")} htmlFor="eo-approval-percent"><Input id="eo-approval-percent" inputMode="decimal" className="min-h-11" value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
            ) : (
              <Field label={t("enterpriseOrg.approvals.amountMinor")} htmlFor="eo-approval-amount" hint={t("enterpriseOrg.approvals.amountHint")}><Input id="eo-approval-amount" inputMode="numeric" className="min-h-11" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
            )}
          </div>
          <Button type="submit" className="min-h-11" disabled={!valid || create.isPending}>{t("enterpriseOrg.approvals.request")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
