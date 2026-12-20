import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPut } from "@/lib/http";
import type { MarketplaceCancellationPolicy, MarketplaceSettingsDto } from "./kiorly-types";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

const FIELDS: (keyof MarketplaceCancellationPolicy)[] = [
  "patientCancelMinHours",
  "patientRescheduleMinHours",
  "depositRefundMinHours",
  "maxPatientReschedules",
];

export function MarketplacePolicyCard({ clinicId, settings }: { clinicId: string; settings: MarketplaceSettingsDto }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const effective = settings.cancellationPolicy.effective;
  const [draft, setDraft] = useState<Record<string, string>>({});

  useSyncOnChange([effective], () => {
    setDraft(Object.fromEntries(FIELDS.map((k) => [k, String(effective[k])])));
  });

  const save = useMutation({
    mutationFn: (cancellationPolicy: Partial<MarketplaceCancellationPolicy> | null) =>
      apiPut<MarketplaceSettingsDto>("/api/v1/kiorly/settings", { clinicId, cancellationPolicy }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["kiorly", "settings", clinicId] });
      toast.success(t("kiorlyTab.policy.saved", "Cancellation policy saved"));
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : String(e)),
  });

  const onSave = () => {
    const next: Partial<MarketplaceCancellationPolicy> = {};
    for (const k of FIELDS) {
      const n = Number.parseInt(draft[k] ?? "", 10);
      if (!Number.isFinite(n) || n < 0) {
        toast.error(t("kiorlyTab.policy.invalid", "Enter whole numbers of 0 or more."));
        return;
      }
      next[k] = n;
    }
    save.mutate(next);
  };

  return (
    <Card data-testid="kiorly-policy-card">
      <CardHeader>
        <CardTitle className="text-base">{t("kiorlyTab.policy.title", "Reschedule & cancellation policy")}</CardTitle>
        <CardDescription>
          {t(
            "kiorlyTab.policy.hint",
            "Applies to Kiorly and booking-link patients. Cancellations by the clinic always refund the deposit and need a reason the patient will see.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((k) => (
            <div key={k} className="space-y-1">
              <Label htmlFor={`kiorly-policy-${k}`}>{t(`kiorlyTab.policy.${k}`)}</Label>
              <Input
                id={`kiorly-policy-${k}`}
                type="number"
                min={0}
                inputMode="numeric"
                className="ltr-nums"
                value={draft[k] ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground ltr-nums">
                {t("kiorlyTab.policy.marketDefault", "Market default: {{value}}", {
                  value: settings.cancellationPolicy.marketDefault[k],
                })}
              </p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={onSave} disabled={save.isPending}>
            {t("common.save", "Save")}
          </Button>
          {settings.cancellationPolicy.override ? (
            <Button type="button" variant="outline" onClick={() => save.mutate(null)} disabled={save.isPending}>
              {t("kiorlyTab.policy.reset", "Use market default")}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
