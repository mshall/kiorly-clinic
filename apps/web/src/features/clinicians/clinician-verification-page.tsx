import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { nativeSelectClassName } from "@/lib/form-control-styles";
import { CLINICAL_SPECIALTY_VALUES } from "@/lib/clinical-specialties";
import { captureErrorText, captureLocaleFromLanguage } from "@/lib/document-capture/capture-locale";
import { pickDocumentFiles } from "@/lib/document-capture/import-picker";
import { importModeForVerificationDocument, VERIFICATION_LEGACY_ACCEPT } from "@/lib/document-capture/verification-documents";
import { apiGet, apiPost, apiPostFormData } from "@/lib/http";
import { ClinicianVerificationStatusChip } from "./clinician-verification-status-chip";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

type RegisterRule = { code: string; labelEn: string; labelAr: string; required: boolean; hasExpiry: boolean; isSyndicate: boolean };

type VerificationDto = {
  profession: string | null;
  isSolo: boolean;
  requiredDocuments: string[];
  requiredRegisters: RegisterRule[];
  registrations: { registerCode: string; registrationNumber: string; expiresAt: string | null; status: string }[];
  badge: { verified: boolean; labelEn: string; labelAr: string };
  nextReverifyAt: string | null;
  reverifyReason: string | null;
  status: string;
  syndicateNumber: string | null;
  specialty: string | null;
  titleEn: string | null;
  titleAr: string | null;
  rejectReason: string | null;
  documents: { kind: string; originalFileName: string }[];
};

const OPTIONAL_DOC_KINDS = ["CLINIC_LICENCE", "PROFILE_PHOTO"] as const;

export function ClinicianVerificationPage() {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["clinician-verification", "me"],
    queryFn: () => apiGet<VerificationDto>("/api/v1/clinicians/me/verification"),
  });
  const [syndicateNumber, setSyndicateNumber] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [solo, setSolo] = useState(false);
  const [regs, setRegs] = useState<Record<string, { number: string; expiresAt: string }>>({});

  const saveMut = useMutation({
    mutationFn: (submit: boolean) =>
      apiPost<VerificationDto>("/api/v1/clinicians/me/verification", {
        syndicateNumber,
        specialty: specialty || undefined,
        titleEn,
        titleAr,
        nationalId: nationalId || undefined,
        solo,
        registrations: Object.entries(regs)
          .filter(([, r]) => r.number.trim())
          .map(([registerCode, r]) => ({ registerCode, registrationNumber: r.number.trim(), expiresAt: r.expiresAt || undefined })),
        submit,
      }),
    onSuccess: async (data, submit) => {
      toast.success(submit ? t("verification.submitted", "Submitted for review") : t("common.saved", "Saved"));
      await qc.invalidateQueries({ queryKey: ["clinician-verification"] });
      q.refetch();
      void qc.setQueryData(["clinician-verification", "me"], data);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadMut = useMutation({
    mutationFn: ({ kind, file }: { kind: string; file: File }) => {
      const fd = new FormData();
      fd.set("file", file);
      return apiPostFormData<VerificationDto>(`/api/v1/clinicians/me/verification/documents/${kind}`, fd);
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["clinician-verification"] });
      toast.success(t("verification.docUploaded", "Document uploaded"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /** SDK import path (CW-12). Called from the click handler so the chooser opens inside the user gesture; one file per kind. */
  const onPick = async (kind: string) => {
    const locale = captureLocaleFromLanguage(i18n.language);
    const result = await pickDocumentFiles({ mode: importModeForVerificationDocument(kind), multiple: false, locale, legacyAccept: VERIFICATION_LEGACY_ACCEPT });
    if (result.ok) {
      const file = result.files[0];
      if (file) uploadMut.mutate({ kind, file });
    } else if (!result.cancelled) toast.error(captureErrorText(locale, result.code));
  };

  const v = q.data;
  useSyncOnChange([v], () => {
    if (!v) return;
    setSyndicateNumber(v.syndicateNumber ?? "");
    setSpecialty(v.specialty ?? "");
    setTitleEn(v.titleEn ?? "");
    setTitleAr(v.titleAr ?? "");
    setSolo(Boolean(v.isSolo));
    setRegs(
      Object.fromEntries(
        v.registrations.map((r) => [r.registerCode, { number: r.registrationNumber, expiresAt: r.expiresAt ? r.expiresAt.slice(0, 10) : "" }]),
      ),
    );
  });
  const docKinds = [...(v?.requiredDocuments ?? ["SYNDICATE_CARD", "SPECIALTY_CERTIFICATE"]), ...OPTIONAL_DOC_KINDS.filter((k) => !(v?.requiredDocuments ?? []).includes(k))];
  const extraRegisters = (v?.requiredRegisters ?? []).filter((r) => !r.isSyndicate);
  const readOnly = v?.status === "PENDING" || v?.status === "VERIFIED";

  const forbidden = q.isError && (q.error as { status?: number } | null)?.status === 403;
  if (forbidden) {
    return (
      <div className="mx-auto max-w-2xl space-y-3" data-testid="verification-not-applicable">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t("verification.title", "Doctor verification")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("verification.notApplicable", "Verification applies to clinicians (doctors, nurses and therapists) who are listed on Kiorly. Your role does not need it.")}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t("verification.title", "Doctor verification")}</h1>
        <ClinicianVerificationStatusChip />
        {v?.profession ? (
          <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium" data-testid="verification-profession">
            {t(`verification.profession.${v.profession}`, v.profession)}
          </span>
        ) : null}
      </div>
      {v?.status === "VERIFIED" && v.nextReverifyAt ? (
        <p className="text-sm text-muted-foreground ltr-nums">
          {t("verification.nextReverify", "Next re-verification")}: {v.nextReverifyAt.slice(0, 10)}
        </p>
      ) : null}
      {v?.reverifyReason && v.status !== "VERIFIED" ? (
        <p className="rounded-md border border-[hsl(var(--warning)/0.4)] bg-amber-500/5 px-3 py-2 text-sm">
          {t(`verification.reverify.${v.reverifyReason}`, v.reverifyReason)}
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">{t("verification.subtitle", "Required for Kiorly marketplace listing. Documents stay private.")}</p>
      {v?.status === "REJECTED" && v.rejectReason ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{v.rejectReason}</p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("verification.details", "Professional details")}</CardTitle>
          <CardDescription>{t("verification.detailsHint", "Syndicate number, specialty, and titles as shown to patients on Kiorly.")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <VerificationTextField label={t("verification.syndicateNumber", "Syndicate number")} value={syndicateNumber} onChange={setSyndicateNumber} disabled={readOnly} />
          <div className="space-y-1.5 sm:col-span-2">
            <Label>{t("verification.specialty", "Specialty")}</Label>
            <select className={nativeSelectClassName} disabled={readOnly} value={specialty || v?.specialty || ""} onChange={(e) => setSpecialty(e.target.value)}>
              <option value="">{t("common.select", "Select…")}</option>
              {CLINICAL_SPECIALTY_VALUES.map((s) => (
                <option key={s} value={s}>
                  {t(`clinicalSpecialty.${s}`, s)}
                </option>
              ))}
            </select>
          </div>
          {extraRegisters.map((r) => (
            <div key={r.code} className="grid gap-2 sm:col-span-2 sm:grid-cols-2" data-testid={`register-${r.code}`}>
              <VerificationTextField
                label={`${isAr ? r.labelAr : r.labelEn}${r.required ? " *" : ""}`}
                value={regs[r.code]?.number ?? ""}
                onChange={(val) => setRegs((p) => ({ ...p, [r.code]: { number: val, expiresAt: p[r.code]?.expiresAt ?? "" } }))}
                disabled={readOnly}
                className="ltr-nums"
              />
              {r.hasExpiry ? (
                <div className="space-y-1.5">
                  <Label>{t("verification.licenceExpiry", "Licence expiry date")}</Label>
                  <Input
                    type="date"
                    disabled={readOnly}
                    value={regs[r.code]?.expiresAt ?? ""}
                    onChange={(e) => setRegs((p) => ({ ...p, [r.code]: { number: p[r.code]?.number ?? "", expiresAt: e.target.value } }))}
                  />
                </div>
              ) : null}
            </div>
          ))}
          {v?.profession === "NURSE" ? (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={solo} disabled={readOnly} onChange={(e) => setSolo(e.target.checked)} />
              {t("verification.solo", "I practise on my own (solo nurse): ID selfie and criminal-record certificate are required")}
            </label>
          ) : null}
          <VerificationTextField label={t("verification.titleEn", "Title (EN)")} value={titleEn} onChange={setTitleEn} disabled={readOnly} />
          <VerificationTextField label={t("verification.titleAr", "Title (AR)")} value={titleAr} onChange={setTitleAr} disabled={readOnly} />
          <VerificationTextField label={t("verification.nationalId", "National ID")} value={nationalId} onChange={setNationalId} disabled={readOnly} className="sm:col-span-2 ltr-nums" placeholder="••••••••" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("verification.documents", "Documents")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {docKinds.map((kind) => {
            const existing = v?.documents.find((d) => d.kind === kind);
            return (
              <div key={kind} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                <span>{t(`verification.docKind.${kind}`, kind)}</span>
                <VerificationTextField
                  asFile
                  disabled={readOnly}
                  label={existing?.originalFileName ?? t("verification.upload", "Upload")}
                  ariaLabel={t("verification.uploadFor", "Upload: {{doc}}", { doc: t(`verification.docKind.${kind}`, kind) })}
                  onClick={() => void onPick(kind)}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={readOnly || saveMut.isPending} onClick={() => saveMut.mutate(false)}>
          {t("verification.saveDraft", "Save draft")}
        </Button>
        <Button type="button" disabled={readOnly || saveMut.isPending} onClick={() => saveMut.mutate(true)}>
          {t("verification.submit", "Submit for review")}
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link to="/clinics">{t("verification.kiorlyTab", "Kiorly appointment types")}</Link>
        </Button>
      </div>
    </div>
  );
}

type VerificationTextFieldProps =
  | {
      label: string;
      value: string;
      onChange: (v: string) => void;
      disabled?: boolean;
      className?: string;
      placeholder?: string;
      asFile?: false;
    }
  | {
      label: string;
      disabled?: boolean;
      asFile: true;
      ariaLabel: string;
      onClick: () => void;
    };

function VerificationTextField(props: VerificationTextFieldProps) {
  if (props.asFile) {
    return (
      <Button type="button" variant="link" className="h-auto p-0" aria-label={props.ariaLabel} disabled={props.disabled} onClick={props.onClick}>
        {props.label}
      </Button>
    );
  }
  return (
    <div className={`space-y-1.5 ${props.className ?? ""}`}>
      <Label>{props.label}</Label>
      <Input className={props.className} placeholder={props.placeholder} disabled={props.disabled} value={props.value} onChange={(e) => props.onChange(e.target.value)} />
    </div>
  );
}
