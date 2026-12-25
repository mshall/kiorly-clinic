import { useMutation } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DocumentPickButton } from "@/components/document-pick-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiErrorMessage } from "@/features/platform/platform-shared";
import { postInsuranceUpload, type RecogniserInfo } from "./identity-api";
import { insuranceDraftToValues, insuranceHasValues, recogniserHintKey, type InsuranceCardValues } from "./insurance-card";
import "./identity-i18n";

const FIELDS = ["insurer", "memberId", "policyNo", "expiry"] as const;

/**
 * Optional insurance card photo. The server reads it in memory (never stored) and returns an UNCONFIRMED, SCANNED_NOT_VERIFIED draft:
 * staff can edit every value, and nothing here claims the patient is covered or eligible.
 */
export function InsuranceCardField({ value, onChange }: { value: InsuranceCardValues; onChange: (v: InsuranceCardValues) => void }) {
  const { t } = useTranslation();
  const [msg, setMsg] = useState<string | null>(null);
  const [recogniser, setRecogniser] = useState<RecogniserInfo | null>(null);
  const [uncertain, setUncertain] = useState<string[]>([]);

  const upload = useMutation({
    mutationFn: (file: File) => postInsuranceUpload(file),
    onSuccess: (r) => {
      setRecogniser(r.recogniser);
      const { values, uncertain: u } = insuranceDraftToValues(r.draft);
      setUncertain(u);
      if (insuranceHasValues(values)) onChange(values);
      else if (!recogniserHintKey(r.recogniser)) setMsg(t("pid.insurance.nothing"));
    },
    onError: (e) => setMsg(apiErrorMessage(e)),
  });
  const pick = (f: File | undefined) => { setMsg(null); setRecogniser(null); if (f) upload.mutate(f); };
  const hintKey = recogniserHintKey(recogniser);
  const hasValues = insuranceHasValues(value);

  return (
    <div className="space-y-3" data-testid="insurance-card-field">
      <div>
        <p className="text-sm font-medium">{t("pid.insurance.title")}</p>
        <p className="text-xs text-muted-foreground">{t("pid.insurance.hint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <DocumentPickButton
          slot="INSURANCE_CARD"
          icon={<Camera className="me-1 size-4" aria-hidden />}
          testId="insurance-upload-button"
          disabled={upload.isPending}
          onFiles={(files) => pick(files[0])}
          label={upload.isPending ? t("pid.fill.running") : hasValues || hintKey ? t("pid.insurance.retake") : t("pid.insurance.upload")}
        />
        <span className="text-xs text-muted-foreground">{t("pid.fill.uploadHint")}</span>
      </div>
      {hintKey ? <p className="text-sm text-amber-700" role="status" data-testid="insurance-recogniser-status">{t(`pid.insurance.recogniser.${hintKey}`)}</p> : null}
      {msg ? <p className="text-sm text-destructive" role="alert">{msg}</p> : null}
      {hasValues ? (
        <div className="space-y-2 rounded-xl border border-amber-500/60 bg-amber-500/10 p-3" role="status" data-testid="insurance-draft">
          <p className="text-sm font-medium">{t("pid.insurance.banner")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {FIELDS.map((k) => (
              <div key={k} className="space-y-1">
                <Label htmlFor={`ins-${k}`}>{t(`pid.insurance.${k}`)}{uncertain.includes(k) ? <span className="ms-1 text-xs text-amber-700">({t("pid.fill.uncertain")})</span> : null}</Label>
                <Input id={`ins-${k}`} value={value[k]} maxLength={80} onChange={(e) => onChange({ ...value, [k]: e.target.value })} data-testid={`insurance-${k}`} />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("pid.insurance.notChecked")}</p>
        </div>
      ) : null}
    </div>
  );
}
