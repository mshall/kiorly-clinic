import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileText, QrCode, UserPlus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CreateActionButton } from "@/components/create-action-button";
import {
  CreateWizardBody,
  CreateWizardDialogContent,
  CreateWizardFooter,
  CreateWizardHeader,
} from "@/components/create-wizard-chrome";
import {
  emptyPatientAcquisitionFormValues,
  patientAcquisitionFormToBody,
  type PatientAcquisitionFormValues,
} from "@/components/patient-acquisition-form";
import { PatientAcquisitionFields } from "@/components/patient-acquisition-fields";
import { PatientAllergiesField } from "@/components/patient-allergies-field";
import { PatientPhoneField } from "@/components/patient-phone-field";
import { PendingDocumentAttachments } from "@/components/pending-document-attachments";
import {
  pendingDocumentDescription,
  type PendingDocumentRow,
} from "@/components/pending-document-utils";
import { ValidationIssuesDialog } from "@/components/validation-issues-dialog";
import { DocumentPickButton } from "@/components/document-pick-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog } from "@/components/ui/dialog";
import { useValidationIssuesDialog } from "@/hooks/use-validation-issues-dialog";
import {
  fetchPatientsList,
  patientsListQueryKey,
  useClinicsQuery,
} from "@/lib/api-hooks";
import type { PatientDto } from "@/lib/api-schema";
import { collectPatientRegisterValidationIssues } from "@/lib/create-form-validation";
import { nativeSelectClassName } from "@/lib/form-control-styles";
import { ApiError, apiPost, apiPostFormData } from "@/lib/http";
import { formatClinicName } from "@/lib/locale-display";
import { allergiesFormToApi, type PatientAllergyFormItem } from "@/lib/patient-allergies";
import {
  parsePhoneConflictFromError,
  phoneConflictMessage,
  type PatientPhoneConflictPatient,
} from "@/lib/patient-phone-conflict";
import { cn } from "@/lib/utils";
import { apiErrorMessage } from "@/features/platform/platform-shared";
import { useAuthStore } from "@/stores/auth-store";
import { isFlagOn, useEffectiveFlags } from "@/features/flags/use-effective-flags";
import { decodeEgyptianNationalId, nationalIdDigits } from "./identity/eg-national-id";
import { FillFromTextDialog, type DraftFill } from "./identity/fill-from-text-dialog";
import { InsuranceCardField } from "./identity/insurance-card-field";
import { EMPTY_INSURANCE, type InsuranceCardValues } from "./identity/insurance-card";
import { FLAG_ID_OCR_DRAFT, FLAG_IDENTITY_MATCH, FLAG_VOICE_DRAFT, type MatchCandidate } from "./identity/identity-api";
import { IdentityMatchPanel } from "./identity/identity-match-panel";
import "./identity/identity-i18n";
import { FLAG_OFFLINE_DRAFTS } from "./onboarding/onboarding-api";
import { newIdempotencyKey } from "./identity/identity-api";
import { isNetworkFailure, saveOfflineDraft } from "./onboarding/offline/offline-store";
import { PassportScanDialog } from "./onboarding/passport-scan-dialog";
import "./onboarding/onboarding-i18n";
import { SendRegistrationLinkButton } from "./onboarding/send-registration-link-dialog";
import { useOnboardingTelemetry } from "./onboarding/use-onboarding-telemetry";

type WizardStep = 1 | 2 | 3;

export type PatientRegisterWizardProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** List page size used when refreshing after create. */
  listPageSize?: number;
  /** Called after a successful create (before list refresh). */
  onRegistered?: () => void;
};

function WizardSection({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "space-y-3 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4",
        className,
      )}
    >
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function PatientRegisterWizard({
  open,
  onOpenChange,
  listPageSize = 10,
  onRegistered,
}: PatientRegisterWizardProps) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const { data: clinics = [] } = useClinicsQuery();
  const authRole = useAuthStore((s) => s.user?.role);
  const validation = useValidationIssuesDialog({ intent: "create" });
  const createInFlightRef = useRef(false);

  const singleManagedClinic = clinics.length === 1 ? clinics[0]! : null;
  const defaultHomeBranchId = singleManagedClinic?.id ?? clinics[0]?.id ?? "";

  const [step, setStep] = useState<WizardStep>(1);
  const [firstNameEn, setFirstNameEn] = useState("");
  const [lastNameEn, setLastNameEn] = useState("");
  const [firstNameAr, setFirstNameAr] = useState("");
  const [lastNameAr, setLastNameAr] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState("M");
  const [phone, setPhone] = useState("");
  const [phoneConflict, setPhoneConflict] = useState<PatientPhoneConflictPatient | null>(null);
  const [email, setEmail] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [nationalIdDocFile, setNationalIdDocFile] = useState<File | null>(null);
  const [homeBranchId, setHomeBranchId] = useState("");
  const [docRows, setDocRows] = useState<PendingDocumentRow[]>([]);
  const [allergyItems, setAllergyItems] = useState<PatientAllergyFormItem[]>([]);
  const [acquisition, setAcquisition] = useState<PatientAcquisitionFormValues>(
    emptyPatientAcquisitionFormValues(),
  );
  const [docInvalidRowIds, setDocInvalidRowIds] = useState<Set<string>>(() => new Set());
  const [fieldErrors, setFieldErrors] = useState<Set<string>>(() => new Set());
  // Patient identity programme (all optional helpers; ordinary manual registration never depends on them).
  const { data: flagData } = useEffectiveFlags();
  const matchOn = isFlagOn(flagData, FLAG_IDENTITY_MATCH);
  const voiceOn = isFlagOn(flagData, FLAG_VOICE_DRAFT);
  const idOcrOn = isFlagOn(flagData, FLAG_ID_OCR_DRAFT);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [sharedPhoneConfirmed, setSharedPhoneConfirmed] = useState(false);
  const [identityAck, setIdentityAck] = useState(false);
  const [nidServerIssue, setNidServerIssue] = useState<"NATIONAL_ID_DOB_MISMATCH" | "NATIONAL_ID_SEX_MISMATCH" | null>(null);
  const [fillOpen, setFillOpen] = useState(false);
  const [insurance, setInsurance] = useState<InsuranceCardValues>(EMPTY_INSURANCE);
  const [draft, setDraft] = useState<{ filled: Set<string>; uncertain: Set<string>; reviewed: boolean } | null>(null);
  const [approxAge, setApproxAge] = useState<number | null>(null);
  const [dobApplied, setDobApplied] = useState(false);
  const [passportOpen, setPassportOpen] = useState(false);
  const offlineOn = isFlagOn(flagData, FLAG_OFFLINE_DRAFTS);
  /** One key per registration attempt: the online request and the offline draft share it, so a lost answer can never create the patient twice. */
  const submitKeyRef = useRef(newIdempotencyKey());
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const telemetry = useOnboardingTelemetry(open, homeBranchId || defaultHomeBranchId || undefined);

  const resetForm = () => {
    submitKeyRef.current = newIdempotencyKey();
    setDismissedIds(new Set());
    setSharedPhoneConfirmed(false);
    setIdentityAck(false);
    setNidServerIssue(null);
    setDraft(null);
    setApproxAge(null);
    setDobApplied(false);
    setStep(1);
    setFirstNameEn("");
    setLastNameEn("");
    setFirstNameAr("");
    setLastNameAr("");
    setDob("");
    setGender("M");
    setPhone("");
    setPhoneConflict(null);
    setEmail("");
    setNationalId("");
    setNationalIdDocFile(null);
    setHomeBranchId(defaultHomeBranchId);
    setDocRows([]);
    setInsurance(EMPTY_INSURANCE);
    setAllergyItems([]);
    setAcquisition(emptyPatientAcquisitionFormValues());
    setDocInvalidRowIds(new Set());
    setFieldErrors(new Set());
    validation.clear();
  };

  useEffect(() => {
    if (!open) return;
    resetForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && defaultHomeBranchId && !homeBranchId) {
      setHomeBranchId(defaultHomeBranchId);
    }
  }, [open, defaultHomeBranchId, homeBranchId]);

  const registerInput = () => ({
    firstNameEn,
    lastNameEn,
    firstNameAr,
    lastNameAr,
    dob,
    gender,
    phone,
    email,
    nationalId,
    homeBranchId,
    isVip: false,
    needsChaperone: false,
    acquisition,
    docRows,
  });

  const fieldInvalid = (key: string) => fieldErrors.has(key);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  };

  const validateStep = (s: WizardStep): { issues: string[]; invalidDocRowIds: Set<string> } => {
    if (s === 1) {
      const issues: string[] = [];
      if (!firstNameEn.trim() || !lastNameEn.trim()) {
        issues.push(t("patients.errorNameRequired", "English first and last name are required."));
      }
      if (!firstNameAr.trim()) {
        issues.push(t("patients.errorFirstNameAr", "Arabic first name is required."));
      }
      if (!lastNameAr.trim()) {
        issues.push(t("patients.errorLastNameAr", "Arabic last name is required."));
      }
      return { issues, invalidDocRowIds: new Set() };
    }
    if (s === 2) {
      const issues: string[] = [];
      if (!phone.trim()) {
        issues.push(t("patients.errorPhoneRequired", "Phone is required."));
      }
      if (phoneConflict && !sharedPhoneConfirmed) {
        issues.push(phoneConflictMessage(phoneConflict, t, i18n.language));
      }
      return { issues, invalidDocRowIds: new Set() };
    }
    const base = collectPatientRegisterValidationIssues(registerInput(), t);
    if (draft && draft.filled.size > 0 && !draft.reviewed) base.issues.push(t("pid.fill.reviewNeeded"));
    return base;
  };

  const markStepFieldErrors = (s: WizardStep) => {
    const errors = new Set<string>();
    if (s === 1) {
      if (!firstNameEn.trim()) errors.add("firstNameEn");
      if (!lastNameEn.trim()) errors.add("lastNameEn");
      if (!firstNameAr.trim()) errors.add("firstNameAr");
      if (!lastNameAr.trim()) errors.add("lastNameAr");
    } else if (s === 2) {
      if (!phone.trim() || (phoneConflict && !sharedPhoneConfirmed)) errors.add("phone");
    }
    setFieldErrors(errors);
  };

  const showStepIssues = (s: WizardStep, issues: string[], invalidDocRowIds = new Set<string>()) => {
    markStepFieldErrors(s);
    setDocInvalidRowIds(invalidDocRowIds);
    validation.showIssues(issues);
  };

  const goNext = () => {
    const { issues, invalidDocRowIds } = validateStep(step);
    if (issues.length) {
      showStepIssues(step, issues, invalidDocRowIds);
      return;
    }
    setFieldErrors(new Set());
    setDocInvalidRowIds(new Set());
    validation.clear();
    setStep((prev) => (prev < 3 ? ((prev + 1) as WizardStep) : prev));
  };

  const goBack = () => {
    validation.clear();
    setStep((prev) => (prev > 1 ? ((prev - 1) as WizardStep) : prev));
  };

  const createMut = useMutation({
    // react-query pauses mutations while offline; this one must run so the registration can be kept as an offline draft
    networkMode: "always",
    mutationFn: async () => {
      const result = collectPatientRegisterValidationIssues(registerInput(), t);
      if (result.issues.length > 0) throw new Error(result.issues.join(" "));

      const allergies = allergiesFormToApi(allergyItems);
      const body: Record<string, unknown> = {
        firstNameEn,
        lastNameEn,
        firstNameAr: firstNameAr.trim(),
        lastNameAr: lastNameAr.trim(),
        ...(dob.trim() ? { dob: dob.trim() } : {}),
        gender,
        phone: phone.trim(),
        email: email.trim() || undefined,
        nationalId: nationalId.trim() || undefined,
        homeBranchId: homeBranchId || undefined,
        ...(allergies.length ? { allergies } : {}),
        ...(sharedPhoneConfirmed ? { sharedPhoneConfirmed: true } : {}),
        ...(identityAck ? { identityMismatchAcknowledged: true } : {}),
      };
      Object.assign(body, patientAcquisitionFormToBody(acquisition));

      // Offline drafts: without a connection the registration is kept encrypted on this device and synced later (never merged automatically).
      const hasAttachments = Boolean(nationalIdDocFile) || docRows.some((r) => r.files.length > 0);
      const keepOffline = async (): Promise<{ offlineDraftId: string; attachmentsDropped: boolean }> => {
        const id = await saveOfflineDraft(userId ?? "", body, `${firstNameEn} ${lastNameEn}`.trim(), submitKeyRef.current);
        return { offlineDraftId: id, attachmentsDropped: hasAttachments };
      };
      if (offlineOn && userId && typeof navigator !== "undefined" && navigator.onLine === false) return keepOffline();
      let patient: PatientDto;
      try {
        patient = await apiPost<PatientDto>("/api/v1/patients", body, { "Idempotency-Key": submitKeyRef.current });
      } catch (e) {
        if (offlineOn && userId && !(e instanceof ApiError) && isNetworkFailure(e)) return keepOffline();
        throw e;
      }
      if (nationalIdDocFile) {
        const fd = new FormData();
        fd.append("file", nationalIdDocFile);
        await apiPostFormData<PatientDto>(`/api/v1/patients/${patient.id}/national-id-document`, fd);
      }
      for (const row of docRows) {
        if (row.files.length === 0) continue;
        const description = pendingDocumentDescription(row, t);
        if (!description.trim()) {
          throw new Error(t("patients.errorDocCategoryRequired", "Each attached document needs a type."));
        }
        for (const file of row.files) {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("description", description);
          await apiPostFormData(`/api/v1/patients/${patient.id}/documents`, fd);
        }
      }
      return patient;
    },
    onSettled: () => {
      createInFlightRef.current = false;
    },
    onSuccess: async (result) => {
      telemetry.completed({ created: true });
      validation.clear();
      setDocInvalidRowIds(new Set());
      onOpenChange(false);
      resetForm();
      onRegistered?.();
      if ("offlineDraftId" in result) {
        toast.message(result.attachmentsDropped ? t("ob.offline.savedNoDocs") : t("ob.offline.saved"));
        return;
      }
      toast.success(t("patients.createSuccess", "Patient registered."));

      const listParams = {
        page: 1,
        pageSize: listPageSize,
        sortBy: "createdAt",
        sortOrder: "desc" as const,
        search: "",
      };
      await qc.fetchQuery({
        queryKey: patientsListQueryKey(listParams),
        queryFn: () => fetchPatientsList(listParams),
      });
      await qc.invalidateQueries({ queryKey: ["patients"] });
      await qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
    },
    onError: (e: unknown) => {
      const nidCode = e instanceof ApiError && e.body && typeof e.body === "object" ? (e.body as { code?: string }).code : undefined;
      if (nidCode === "NATIONAL_ID_INVALID") {
        setStep(2);
        showStepIssues(2, [t("pid.nid.invalid") + " " + t("pid.fmtOnly")]);
        return;
      }
      if (nidCode === "NATIONAL_ID_DOB_MISMATCH" || nidCode === "NATIONAL_ID_SEX_MISMATCH") {
        setNidServerIssue(nidCode);
        setStep(2);
        showStepIssues(2, [nidCode === "NATIONAL_ID_DOB_MISMATCH" ? t("pid.nid.dobMismatch") : t("pid.nid.sexMismatch")]);
        return;
      }
      const conflict = parsePhoneConflictFromError(e);
      if (conflict) {
        setPhoneConflict(conflict);
        setStep(2);
        showStepIssues(2, [phoneConflictMessage(conflict, t, i18n.language)]);
        return;
      }
      validation.showError(e);
      showStepIssues(step, [apiErrorMessage(e)]);
    },
  });

  const handleSubmit = () => {
    if (createInFlightRef.current || createMut.isPending) return;

    const step1 = validateStep(1);
    const step2 = validateStep(2);
    const step3 = validateStep(3);
    if (step1.issues.length) {
      setStep(1);
      showStepIssues(1, step1.issues);
      return;
    }
    if (step2.issues.length) {
      setStep(2);
      showStepIssues(2, step2.issues);
      return;
    }
    if (step3.issues.length) {
      setStep(3);
      showStepIssues(3, step3.issues, step3.invalidDocRowIds);
      return;
    }

    setFieldErrors(new Set());
    setDocInvalidRowIds(new Set());
    validation.clear();
    createInFlightRef.current = true;
    createMut.mutate();
  };

  const steps = [
    {
      n: 1 as const,
      title: t("patients.wizardStepIdentity", "Identity"),
      hint: t("patients.wizardStepIdentityHint", "Names, date of birth, and gender"),
    },
    {
      n: 2 as const,
      title: t("patients.wizardStepContact", "Contact & clinic"),
      hint: t("patients.wizardStepContactHint", "Phone, ID, email, and home branch"),
    },
    {
      n: 3 as const,
      title: t("patients.wizardStepContext", "Context & confirm"),
      hint: t("patients.wizardStepContextHint", "Allergies, documents, and how they found us"),
    },
  ];

  const inputRing = (key: string) =>
    fieldInvalid(key)
      ? "border-destructive ring-1 ring-destructive"
      : draft?.filled.has(key)
        ? "border-amber-500 ring-1 ring-amber-500"
        : undefined;

  /** The user edited a value that came from a draft: it is now their own entry. */
  const touch = (key: string) => {
    telemetry.markTyped();
    setDraft((d) => {
      if (!d || !d.filled.has(key)) return d;
      telemetry.markCorrected();
      const filled = new Set(d.filled); filled.delete(key);
      const uncertain = new Set(d.uncertain); uncertain.delete(key);
      return { ...d, filled, uncertain };
    });
  };

  const applyDraft = (d: DraftFill) => {
    telemetry.markDraft(d.source);
    if (d.firstNameEn !== undefined) setFirstNameEn(d.firstNameEn);
    if (d.lastNameEn !== undefined) setLastNameEn(d.lastNameEn);
    if (d.firstNameAr !== undefined) setFirstNameAr(d.firstNameAr);
    if (d.lastNameAr !== undefined) setLastNameAr(d.lastNameAr);
    if (d.phone !== undefined) { setPhone(d.phone); setSharedPhoneConfirmed(false); }
    if (d.nationalId !== undefined) setNationalId(d.nationalId);
    if (d.gender !== undefined) setGender(d.gender);
    if (d.approxAgeYears !== undefined) setApproxAge(d.approxAgeYears);
    setDraft({ filled: new Set(d.filled), uncertain: new Set(d.uncertain), reviewed: false });
    toast.message(t("pid.fill.applied"));
  };

  const matchQuery = {
    ...(nationalId.trim() ? { nationalId: nationalId.trim() } : {}),
    ...(phone.trim() ? { phone: phone.trim() } : {}),
    ...(firstNameEn.trim() || lastNameEn.trim() ? { nameEn: `${firstNameEn} ${lastNameEn}`.trim() } : {}),
    ...(firstNameAr.trim() || lastNameAr.trim() ? { nameAr: `${firstNameAr} ${lastNameAr}`.trim() } : {}),
    ...(dob ? { dob } : {}),
    ...(!dob && approxAge !== null ? { approxAgeYears: approxAge } : {}),
    sex: gender === "F" ? ("female" as const) : ("male" as const),
  };

  const matchPanel = (
    <IdentityMatchPanel
      query={matchQuery}
      enabled={open && matchOn}
      dismissedIds={dismissedIds}
      sharedPhoneIds={new Set(phoneConflict ? [phoneConflict.id] : [])}
      onOutcome={telemetry.setOutcome}
      onUse={() => { telemetry.completed({ created: false, duplicateConfirmed: true }); onOpenChange(false); }}
      onDifferent={(c: MatchCandidate) => {
        setDismissedIds((prev) => new Set(prev).add(c.patientId));
        if (phoneConflict && phoneConflict.id === c.patientId) setSharedPhoneConfirmed(true);
        toast.message(t("pid.match.differentDone"));
      }}
    />
  );

  const fillRow = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {voiceOn || idOcrOn ? (
        <Button type="button" size="sm" variant="outline" onClick={() => setFillOpen(true)} data-testid="fill-from-text-open">
          <FileText className="size-4" aria-hidden />
          {t("pid.fill.button")}
        </Button>
      ) : <span />}
      <Button type="button" size="sm" variant="outline" onClick={() => setPassportOpen(true)} data-testid="wizard-passport-scan">
        <QrCode className="size-4" aria-hidden />
        {t("ob.passport.button")}
      </Button>
    </div>
  );

  const draftBanner = draft && draft.filled.size > 0 ? (
    <div className="space-y-2 rounded-xl border border-amber-500/60 bg-amber-500/10 p-3 text-sm" role="status" data-testid="draft-banner">
      <p className="font-medium">{t("pid.fill.banner")}</p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={draft.reviewed} onChange={(e) => setDraft({ ...draft, reviewed: e.target.checked })} data-testid="draft-reviewed" />
        {t("pid.fill.reviewed")}
      </label>
    </div>
  ) : null;

  const nidDecoded = nationalId.trim() ? decodeEgyptianNationalId(nationalId) : null;
  const nid14 = nationalIdDigits(nationalId).length === 14;
  const decodedSexCode = nidDecoded ? (nidDecoded.sex === "male" ? "M" : "F") : null;
  const dobDiffers = Boolean(nidDecoded && dob && dob !== nidDecoded.birthDate);
  const sexDiffers = Boolean(decodedSexCode && gender !== decodedSexCode);
  const showAck = dobDiffers || sexDiffers || nidServerIssue !== null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next && createMut.isPending) return;
          onOpenChange(next);
        }}
      >
        <CreateWizardDialogContent>
          <CreateWizardHeader
            icon={<UserPlus className="size-5" aria-hidden />}
            title={t("patients.registerTitle")}
            subtitle={t(
              "patients.wizardSubtitle",
              "Register a patient in a few guided steps. Required fields are marked.",
            )}
            steps={steps}
            step={step}
            stepsAriaLabel={t("patients.wizardAria", "Patient registration steps")}
            stepLabel={(n) => t("patients.wizardStepLabel", "Step {{n}}", { n })}
            onStepSelect={(n) => {
              if (n < step) {
                validation.clear();
                setStep(n as WizardStep);
              } else if (n === step + 1) {
                goNext();
              }
            }}
          />

          <CreateWizardBody>
            {validation.formErr ? <p className="text-sm text-destructive">{validation.formErr}</p> : null}

            {step === 1 ? (
              <div className="grid gap-4">
                {fillRow}
                <div className="flex flex-wrap gap-2">
                  <SendRegistrationLinkButton clinicId={homeBranchId || defaultHomeBranchId || undefined} defaultPhone={phone} defaultEmail={email} testId="wizard-send-registration-link" />
                </div>
                {draftBanner}
                {matchPanel}
                <WizardSection
                  title={t("patients.wizardSectionNamesEn", "English name")}
                  hint={t("patients.wizardSectionNamesEnHint", "Used on charts, invoices, and search.")}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label required>{t("patients.firstNameEn")}</Label>
                      <Input
                        className={cn(inputRing("firstNameEn"))} aria-invalid={fieldInvalid("firstNameEn") || undefined}
                        data-testid="register-firstNameEn"
                        value={firstNameEn}
                        onChange={(e) => {
                          setFirstNameEn(e.target.value);
                          touch("firstNameEn");
                          clearFieldError("firstNameEn");
                        }}
                        autoComplete="given-name"
                        autoFocus
                      />
                    </div>
                    <div className="space-y-2">
                      <Label required>{t("patients.lastNameEn")}</Label>
                      <Input
                        className={cn(inputRing("lastNameEn"))} aria-invalid={fieldInvalid("lastNameEn") || undefined}
                        data-testid="register-lastNameEn"
                        value={lastNameEn}
                        onChange={(e) => {
                          setLastNameEn(e.target.value);
                          touch("lastNameEn");
                          clearFieldError("lastNameEn");
                        }}
                        autoComplete="family-name"
                      />
                    </div>
                  </div>
                </WizardSection>

                <WizardSection
                  title={t("patients.wizardSectionNamesAr", "Arabic name")}
                  hint={t("patients.wizardSectionNamesArHint", "Required for Arabic charts and printouts.")}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label required>{t("patients.firstNameAr")}</Label>
                      <Input
                        className={cn(inputRing("firstNameAr"))} aria-invalid={fieldInvalid("firstNameAr") || undefined}
                        data-testid="register-firstNameAr"
                        value={firstNameAr}
                        onChange={(e) => {
                          setFirstNameAr(e.target.value);
                          touch("firstNameAr");
                          clearFieldError("firstNameAr");
                        }}
                        dir="rtl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label required>{t("patients.lastNameAr")}</Label>
                      <Input
                        className={cn(inputRing("lastNameAr"))} aria-invalid={fieldInvalid("lastNameAr") || undefined}
                        data-testid="register-lastNameAr"
                        value={lastNameAr}
                        onChange={(e) => {
                          setLastNameAr(e.target.value);
                          touch("lastNameAr");
                          clearFieldError("lastNameAr");
                        }}
                        dir="rtl"
                      />
                    </div>
                  </div>
                </WizardSection>

                <WizardSection title={t("patients.wizardSectionDemographics", "Demographics")}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label optional>{t("patients.dob")}</Label>
                      <Input
                        className="ltr-nums"
                        type="date"
                        value={dob}
                        onChange={(e) => { setDob(e.target.value); setDobApplied(false); }}
                      />
                      {approxAge !== null && !dob ? (
                        <p className="text-xs text-muted-foreground" data-testid="approx-age">{t("pid.age.approx", { years: approxAge })}</p>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <Label>{t("patients.gender")}</Label>
                      <select
                        className={cn(nativeSelectClassName, inputRing("gender"))} aria-invalid={fieldInvalid("gender") || undefined}
                        value={gender}
                        onChange={(e) => { setGender(e.target.value); touch("gender"); }}
                        data-testid="register-gender"
                      >
                        <option value="M">{t("patients.genderM")}</option>
                        <option value="F">{t("patients.genderF")}</option>
                      </select>
                    </div>
                  </div>
                </WizardSection>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="grid gap-4">
                {draftBanner}
                {matchPanel}
                <section className="space-y-2 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4">
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "patients.wizardSectionPhoneHint",
                      "Primary contact number. Duplicate numbers are flagged before save.",
                    )}
                  </p>
                  <PatientPhoneField
                    value={phone}
                    onChange={(next) => {
                      setPhone(next);
                      setSharedPhoneConfirmed(false);
                      touch("phone");
                      clearFieldError("phone");
                    }}
                    enabled={open}
                    externalConflict={phoneConflict}
                    onConflictChange={setPhoneConflict}
                    onDifferentPerson={() => setSharedPhoneConfirmed(true)}
                    differentPersonConfirmed={sharedPhoneConfirmed}
                  />
                  {sharedPhoneConfirmed ? <p className="text-xs text-muted-foreground">{t("pid.sharedPhone.hint")}</p> : null}
                </section>

                <WizardSection
                  title={t("patients.wizardSectionIdEmail", "ID & email")}
                  hint={t("patients.wizardSectionIdEmailHint", "Optional national ID scan and email.")}
                >
                  <div className="grid gap-3">
                    <div className="space-y-2">
                      <Label optional>{t("patients.nationalId")}</Label>
                      <Input
                        className={cn("ltr-nums", inputRing("nationalId"))} aria-invalid={fieldInvalid("nationalId") || undefined}
                        value={nationalId}
                        onChange={(e) => { setNationalId(e.target.value); touch("nationalId"); setNidServerIssue(null); setIdentityAck(false); }}
                        data-testid="register-national-id"
                      />
                      {nidDecoded ? (
                        <div className="rounded-lg border border-border bg-background/60 p-2.5 text-xs" data-testid="nid-decoded">
                          <p className="font-medium">{t("pid.nid.decoded")}</p>
                          <p className="ltr-nums">
                            {t("pid.nid.birth", { date: nidDecoded.birthDate })} - {t(`pid.nid.sex.${nidDecoded.sex}`)} - {t("pid.nid.gov", { name: i18n.language.startsWith("ar") ? nidDecoded.governorateAr : nidDecoded.governorateEn })}
                          </p>
                          <p className="text-muted-foreground">{t("pid.fmtOnly")}</p>
                          {dob !== nidDecoded.birthDate ? (
                            <Button type="button" size="sm" variant="outline" className="mt-1.5" onClick={() => { setDob(nidDecoded.birthDate); setDobApplied(true); }} data-testid="nid-apply-dob">
                              {t("pid.nid.apply")}
                            </Button>
                          ) : dobApplied ? (
                            <p className="mt-1 text-muted-foreground">{t("pid.nid.applied")}</p>
                          ) : null}
                        </div>
                      ) : nid14 ? (
                        <p className="text-xs text-destructive">{t("pid.nid.invalid")} {t("pid.fmtOnly")}</p>
                      ) : null}
                      {showAck ? (
                        <div className="space-y-1.5 rounded-lg border border-amber-500/60 bg-amber-500/10 p-2.5 text-xs" data-testid="nid-mismatch">
                          {dobDiffers || nidServerIssue === "NATIONAL_ID_DOB_MISMATCH" ? <p>{t("pid.nid.dobMismatch")}</p> : null}
                          {sexDiffers || nidServerIssue === "NATIONAL_ID_SEX_MISMATCH" ? <p>{t("pid.nid.sexMismatch")}</p> : null}
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={identityAck} onChange={(e) => setIdentityAck(e.target.checked)} data-testid="nid-ack" />
                            {t("pid.nid.acknowledge")}
                          </label>
                        </div>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <Label optional>{t("patients.nationalIdDocument")}</Label>
                      <div>
                        <DocumentPickButton slot="NATIONAL_ID" docName={t("patients.nationalIdDocument")} onFiles={(files) => setNationalIdDocFile(files[0] ?? null)} />
                      </div>
                      <p className="text-xs text-muted-foreground">{t("patients.nationalIdDocumentHint")}</p>
                      {nationalIdDocFile ? (
                        <p className="text-xs text-muted-foreground ltr-nums">{nationalIdDocFile.name}</p>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <Label optional>{t("patients.email")}</Label>
                      <Input
                        type="text"
                        inputMode="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </div>
                  </div>
                </WizardSection>

                <WizardSection title={t("patients.homeBranch")}>
                  {singleManagedClinic ? (
                    <p className="rounded-lg border border-border bg-background/60 px-3 py-2.5 text-sm">
                      {formatClinicName(singleManagedClinic, i18n.language)}{" "}
                      <span className="text-muted-foreground">
                        (
                        {authRole === "branch_manager"
                          ? t("admin.managedClinicBm", "your clinic")
                          : t("admin.managedClinicCa", "assigned clinic")}
                        )
                      </span>
                    </p>
                  ) : (
                    <select
                      className={nativeSelectClassName}
                      value={homeBranchId}
                      onChange={(e) => setHomeBranchId(e.target.value)}
                    >
                      <option value="">{t("patients.optionalBranch")}</option>
                      {clinics.map((c) => (
                        <option key={c.id} value={c.id}>
                          {formatClinicName(c, i18n.language)}
                        </option>
                      ))}
                    </select>
                  )}
                </WizardSection>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="grid gap-4">
                {draftBanner}
                <section className="space-y-2 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4">
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "patients.wizardSectionAllergiesHint",
                      "Optional now — you can update allergies later from the chart.",
                    )}
                  </p>
                  <PatientAllergiesField value={allergyItems} onChange={setAllergyItems} />
                </section>

                <section className="space-y-2 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4">
                  <PendingDocumentAttachments
                    rows={docRows}
                    invalidRowIds={docInvalidRowIds}
                    onChange={(next) => {
                      setDocRows(next);
                      setDocInvalidRowIds(new Set());
                    }}
                  />
                </section>

                <section className="space-y-2 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4">
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "patients.wizardSectionAcquisitionHint",
                      "Required so the clinic can track where new patients come from.",
                    )}
                  </p>
                  <PatientAcquisitionFields required values={acquisition} onChange={setAcquisition} />
                </section>

                {idOcrOn ? (
                  <section className="rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4">
                    <InsuranceCardField value={insurance} onChange={setInsurance} />
                  </section>
                ) : null}
              </div>
            ) : null}
          </CreateWizardBody>

          <CreateWizardFooter
            cancelLabel={t("common.cancel", "Cancel")}
            backLabel={t("patients.wizardBack", "Back")}
            continueLabel={t("patients.wizardNext", "Continue")}
            step={step}
            maxStep={3}
            pending={createMut.isPending}
            onCancel={() => onOpenChange(false)}
            onBack={goBack}
            onContinue={goNext}
            submit={
              <CreateActionButton type="button" disabled={createMut.isPending} onClick={handleSubmit}>
                {t("patients.submitRegister")}
              </CreateActionButton>
            }
          />
        </CreateWizardDialogContent>
      </Dialog>
      <ValidationIssuesDialog {...validation.dialogProps} />
      <PassportScanDialog open={passportOpen} onOpenChange={setPassportOpen} onDone={() => { onOpenChange(false); onRegistered?.(); }} />
      <FillFromTextDialog open={fillOpen} onOpenChange={setFillOpen} voiceOn={voiceOn} idOn={idOcrOn} onApply={applyDraft} />
    </>
  );
}
