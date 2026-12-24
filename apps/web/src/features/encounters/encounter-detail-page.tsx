import { StatusChip } from "@/brand/ui-kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Ban,
  Eye,
  FileText,
  FileUp,
  FlaskConical,
  Heart,
  Lock,
  Pill,
  Ruler,
  Scale,
  ScanLine,
  Stethoscope,
  Thermometer,
  Trash2,
  Upload,
  Wind,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DocumentViewerOverlay } from "@/components/document-viewer-overlay";
import { UploadProgressBar } from "@/components/upload-progress-bar";
import { BaseCurrencySelect } from "@/components/base-currency-select";
import { VisitCollectionFields } from "@/components/visit-collection-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { parseRxQuantity, quantityChips } from "@/features/encounters/rx-quantity-fields";
import { EncounterDeleteConfirmDialog } from "@/features/encounters/encounter-delete-confirm-dialog";
import { documentViewActionLabel } from "@/lib/document-view-label";
import { GenerateInvoiceDialog } from "@/features/invoices/generate-invoice-dialog";
import { LinkedInvoicesSection } from "@/features/invoices/linked-invoices-section";
import { resolvePatientListLabel } from "@/lib/patient-display";
import { ENCOUNTER_VISIT_TYPES, formatVisitType } from "@/lib/visit-types";
import { useAuthStore } from "@/stores/auth-store";
import { useEncounterQuery } from "@/lib/api-hooks";
import type { EncounterDetailDto, EncounterDocumentDto } from "@/lib/api-types";
import { ApiError, apiDelete, apiFetchBlob, apiGet, apiPatch, apiPost, apiPostFormData } from "@/lib/http";
import { uploadFilesWithConcurrency } from "@/lib/upload-files-sequentially";
import { canDeleteEncounter } from "@/lib/encounter-delete-policy";
import { canGenerateInvoice } from "@/lib/invoice-generate-policy";
import { formatEncounterStatus, formatClinicNameFields, localeForLanguage } from "@/lib/locale-display";
import { formatMoneyAmount } from "@/lib/money-display";
import { useClinicCurrencyResolver } from "@/lib/use-clinic-currency-resolver";
import { useOrgBaseCurrency } from "@/lib/use-org-base-currency";
import {
  emptyVisitCollection,
  validateVisitCollection,
  visitCollectionToApi,
  type VisitCollectionValue,
} from "@/lib/visit-collection";
import { generatePrescriptionPng } from "@/lib/prescription-image";
import { EncounterClinicalTools } from "@/features/clinical/encounter-clinical-tools";
import { Feature } from "@/features/flags/feature";
import { EncounterScribePanel } from "@/features/clinical/encounter-scribe-panel";
import { AiProvenanceBadge } from "@/features/clinical/ai-provenance-badge";
import type { SoapKey } from "@/features/clinical/scribe-apply";
import { EncounterOrdersPanel } from "@/features/clinical/encounter-orders-panel";
import { EncounterSignoffTrail } from "@/features/encounters/encounter-signoff-trail";
import { NoteHistoryPanel } from "@/features/encounters/note-history-panel";
import { LicenceSignWarning } from "@/features/encounters/licence-sign-warning";
import { EntitlementGate } from "@/components/entitlement-gate";
import { DrugSearchAutocomplete, type DrugSearchHit } from "@/features/clinical/drug-search-autocomplete";
import { PatientChartAlerts } from "@/components/patient-chart-alerts";
import { EncounterSpecialtyForm } from "@/features/clinical/encounter-specialty-form";
import { loadPrescriptionBranding } from "@/lib/prescription-branding";
import { SignedPrescriptionActions } from "@/features/prescriptions/signed-prescription-actions";
import { AddMedForm, ComposerEmpty, ComposerHint, ComposerModeTabs, ComposerPanel, GenerateBar, MedLine, RxDropzone, RxFileRow, RxPreview } from "@/features/prescriptions/composer-kit";
import { encountersBackPath } from "@/lib/nav-policy";
import { registerUnsavedWork } from "@/lib/unsaved-work-registry";
import { CollectVisitBalanceCard } from "@/features/front-desk/collect-visit-balance-card";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

function apiErrorMessage(e: unknown): string {
  if (e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body) {
    return String((e.body as { message?: string }).message);
  }
  return e instanceof Error ? e.message : String(e);
}

function printPrescriptionImage(imageUrl: string, title: string): boolean {
  const win = window.open("", "_blank");
  if (!win) return false;
  const safeTitle = title.replace(/[<>&"]/g, "");
  win.document.write(`<!DOCTYPE html><html><head><title>${safeTitle}</title>
<style>@page{margin:10mm}body{margin:0;display:flex;justify-content:center;align-items:flex-start}
img{max-width:100%;height:auto}</style></head>
<body><img src="${imageUrl}" alt="" onload="window.print();window.onafterprint=function(){window.close()}"/></body></html>`);
  win.document.close();
  return true;
}

function encounterStatusLabel(t: TFunction, code: string): string {
  const map: Record<string, string> = {
    DRAFT: t("encounters.statusDraft", "Draft"),
    AMENDED: t("encounters.statusAmended", "Amended"),
    FINALIZED: t("encounters.statusFinalized", "Finalized"),
  };
  return map[code] ?? code;
}

function numOrUndef(s: string): number | undefined {
  const t = s.trim();
  if (!t) return undefined;
  const n = Number.parseFloat(t);
  return Number.isFinite(n) ? n : undefined;
}

type DocKind = "LAB" | "RADIOLOGY" | "PRESCRIPTION";
type MedTab = "none" | "manual" | "prescription";

export function EncounterDetailPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const backPath = encountersBackPath(user?.role, user?.navTabKeys, user?.roleNavTabKeys, user?.employeePrivilegeGrants);
  const canDelete = canDeleteEncounter(user?.role);
  const canInvoice = canGenerateInvoice(user?.role);
  const { data: enc, isPending, isError, error } = useEncounterQuery(id);
  const orgBaseCurrency = useOrgBaseCurrency();
  const resolveClinicCurrency = useClinicCurrencyResolver();
  const clinicDefaultCurrency = resolveClinicCurrency(enc?.clinicId);
  const visitFeeCurrency = enc?.visitFeeCurrency ?? clinicDefaultCurrency;

  const [visitType, setVisitType] = useState("");
  const [chief, setChief] = useState("");
  const [subjective, setSubjective] = useState("");
  const [objective, setObjective] = useState("");
  const [assessment, setAssessment] = useState("");
  const [plan, setPlan] = useState("");
  // W239: SOAP fields that hold applied AI scribe text; the label persists after edits and across reloads.
  const [aiScribeFields, setAiScribeFields] = useState<SoapKey[]>([]);
  const scribeProvenance = useQuery({
    queryKey: ["scribe-provenance", enc?.id],
    enabled: Boolean(enc?.id),
    retry: false,
    queryFn: () =>
      apiGet<{ fields: SoapKey[]; audioIncomplete: boolean }>(`/api/v1/clinic-ai/encounters/${enc!.id}/scribe/provenance`),
  });
  const aiFieldSet = new Set<SoapKey>([...(scribeProvenance.data?.fields ?? []), ...aiScribeFields]);
  const aiIncomplete = scribeProvenance.data?.audioIncomplete === true;
  const [heartRate, setHeartRate] = useState("");
  const [spo2, setSpo2] = useState("");
  const [bpSys, setBpSys] = useState("");
  const [bpDia, setBpDia] = useState("");
  const [temperature, setTemperature] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [visitFeeAmount, setVisitFeeAmount] = useState("");
  const [visitFeeCurrencyDraft, setVisitFeeCurrencyDraft] = useState<string>(orgBaseCurrency);
  const [visitCollection, setVisitCollection] = useState<VisitCollectionValue>(emptyVisitCollection);
  const [drugName, setDrugName] = useState("");
  const [drugProductId, setDrugProductId] = useState<string | null>(null);
  const [dosage, setDosage] = useState("");
  const [frequency, setFrequency] = useState("");
  const [rxQuantity, setRxQuantity] = useState("");
  const [rxQuantityUnit, setRxQuantityUnit] = useState("");
  const [rxRefills, setRxRefills] = useState("");
  const [safetyOverrideReason, setSafetyOverrideReason] = useState("");
  const [noMedications, setNoMedications] = useState(false);
  const [medTab, setMedTab] = useState<MedTab>("manual");
  const [finalizeDialogOpen, setFinalizeDialogOpen] = useState(false);
  const [noMedsConfirmOpen, setNoMedsConfirmOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);
  const [viewer, setViewer] = useState<{
    doc: EncounterDocumentDto;
    url: string;
    contentType: string;
    galleryKind: DocKind;
  } | null>(null);
  const [docToDelete, setDocToDelete] = useState<EncounterDocumentDto | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const viewerUrlRef = useRef<string | null>(null);
  const replaceFileRef = useRef<HTMLInputElement>(null);
  const prescriptionFileRef = useRef<HTMLInputElement>(null);
  const pendingReplaceRef = useRef<{ docId: string; kind: DocKind } | null>(null);
  const generatedRxUrlRef = useRef<string | null>(null);
  const [generatedRxPreview, setGeneratedRxPreview] = useState<string | null>(null);
  const [clinicalTemplateId, setClinicalTemplateId] = useState<string | null>(null);
  const [specialtyFormResponses, setSpecialtyFormResponses] = useState<Record<string, unknown>>({});
  const [followUpWeeks, setFollowUpWeeks] = useState("");
  const [followUpNote, setFollowUpNote] = useState("");

  useSyncOnChange([enc?.id, enc?.noMedications, enc?.visitFeeAmount, enc?.visitFeeCurrency, clinicDefaultCurrency], () => {
    if (!enc) return;
    setVisitType(enc.visitType);
    setChief(enc.chiefComplaint ?? "");
    setSubjective(enc.subjective ?? "");
    setObjective(enc.objective ?? "");
    setAssessment(enc.assessment ?? "");
    setPlan(enc.plan ?? "");
    setHeartRate(enc.heartRate != null ? String(enc.heartRate) : "");
    setSpo2(enc.spo2 != null ? String(enc.spo2) : "");
    setBpSys(enc.bpSystolic != null ? String(enc.bpSystolic) : "");
    setBpDia(enc.bpDiastolic != null ? String(enc.bpDiastolic) : "");
    setTemperature(enc.temperature != null ? String(enc.temperature) : "");
    setWeightKg(enc.weightKg != null ? String(enc.weightKg) : "");
    setHeightCm(enc.heightCm != null ? String(enc.heightCm) : "");
    setVisitFeeAmount(enc.visitFeeAmount != null ? String(enc.visitFeeAmount) : "");
    setVisitFeeCurrencyDraft(enc.visitFeeCurrency ?? clinicDefaultCurrency);
    setNoMedications(enc.noMedications ?? false);
    if (enc.noMedications) setMedTab("none");
    setClinicalTemplateId(enc.clinicalTemplateId ?? null);
    setSpecialtyFormResponses(enc.specialtyFormResponses ?? {});
    setFollowUpWeeks(enc.followUpWeeks != null ? String(enc.followUpWeeks) : "");
    setFollowUpNote(enc.followUpNote ?? "");
  });

  const encId = enc?.id;
  const encStatus = enc?.status;
  useEffect(() => {
    if (!encId) return;
    if (encStatus !== "DRAFT" && encStatus !== "AMENDED") return;
    return registerUnsavedWork();
  }, [encId, encStatus]);

  const medicationsKey = enc?.medications
    ?.map((m) => `${m.id}|${m.drugName}|${m.dosage ?? ""}|${m.frequency ?? ""}|${m.quantity ?? ""}|${m.quantityUnit ?? ""}|${m.refills ?? ""}`)
    .join(";");
  useSyncOnChange([medicationsKey], () => setGeneratedRxPreview(null), { skipMount: true });
  useEffect(() => {
    if (generatedRxUrlRef.current) {
      URL.revokeObjectURL(generatedRxUrlRef.current);
      generatedRxUrlRef.current = null;
    }
  }, [medicationsKey]);

  useEffect(() => {
    return () => {
      if (viewerUrlRef.current) {
        URL.revokeObjectURL(viewerUrlRef.current);
        viewerUrlRef.current = null;
      }
      if (generatedRxUrlRef.current) {
        URL.revokeObjectURL(generatedRxUrlRef.current);
        generatedRxUrlRef.current = null;
      }
    };
  }, []);

  const closeViewer = () => {
    if (viewerUrlRef.current) {
      URL.revokeObjectURL(viewerUrlRef.current);
      viewerUrlRef.current = null;
    }
    setViewer(null);
  };

  const draft =
    enc?.status === "DRAFT" ||
    enc?.status === "AMENDED" ||
    (enc?.status === "FINALIZED" && !enc?.noteLockedAt);
  const signable = enc?.status === "DRAFT" || enc?.status === "AMENDED";
  const canFinalize = Boolean(enc && user && enc.clinicianId === user.id && signable);
  const userRoles = user?.roles?.length ? user.roles : user ? [user.role] : [];
  const canAmend = Boolean(
    enc && user && (enc.clinicianId === user.id || userRoles.some((r) => r === "group_supervisor" || r === "group_admin")),
  );

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["encounter", id] });
    void qc.invalidateQueries({ queryKey: ["encounters"] });
    void qc.invalidateQueries({ queryKey: ["appointments"] });
  };

  const buildVisitFeePatch = () => {
    const fee = numOrUndef(visitFeeAmount);
    const amount = fee ?? 0;
  const collectErr = amount > 0 ? validateVisitCollection(amount, visitCollection, t) : null;
    if (collectErr) throw new Error(collectErr);
    const visitCollectionPayload = visitCollectionToApi(amount, visitCollection);
    return {
      visitFeeAmount: fee,
      visitFeeCurrency: visitFeeCurrencyDraft,
      ...(visitCollectionPayload ? { visitCollection: visitCollectionPayload } : {}),
    };
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      return apiPatch<EncounterDetailDto>(`/api/v1/encounters/${id}`, {
        visitType,
        chiefComplaint: chief,
        subjective,
        objective,
        assessment,
        plan,
        vitalsJson: enc?.vitalsJson ?? {},
        heartRate: numOrUndef(heartRate),
        spo2: numOrUndef(spo2),
        bpSystolic: numOrUndef(bpSys),
        bpDiastolic: numOrUndef(bpDia),
        temperature: numOrUndef(temperature),
        weightKg: numOrUndef(weightKg),
        heightCm: numOrUndef(heightCm),
        ...buildVisitFeePatch(),
        clinicalTemplateId: clinicalTemplateId ?? "",
        specialtyFormResponses: specialtyFormResponses,
        followUpWeeks: followUpWeeks.trim() === "" ? undefined : Number(followUpWeeks),
        followUpNote: followUpNote.trim() || undefined,
      });
    },
    onSuccess: (data) => {
      invalidate();
      void qc.invalidateQueries({ queryKey: ["revenue"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
      toast.success(
        t("encounters.savedWithStatus", "Encounter saved. Status: {{status}}.", {
          status: encounterStatusLabel(t, data.status),
        })
      );
    },
    onError: (e: unknown) => {
      toast.error(apiErrorMessage(e));
    },
  });

  const rxQuantityParsed = parseRxQuantity({ quantity: rxQuantity, quantityUnit: rxQuantityUnit, refills: rxRefills });
  const rxQuantityErrors = rxQuantityParsed.ok ? [] : rxQuantityParsed.errors;
  const addMedMutation = useMutation({
    mutationFn: () => {
      // eRx P1-7: quantity, unit and refills exactly as the doctor entered them; empty stays absent (never derived).
      const qty = parseRxQuantity({ quantity: rxQuantity, quantityUnit: rxQuantityUnit, refills: rxRefills });
      if (!qty.ok) throw new Error(t("encounters.rxQtyFixErrors", "Fix the quantity or refills before adding the medication."));
      return apiPost(`/api/v1/encounters/${id}/medications`, {
        drugName,
        drugProductId: drugProductId ?? undefined,
        dosage: dosage || undefined,
        frequency: frequency || undefined,
        safetyOverrideReason: safetyOverrideReason.trim() || undefined,
        ...qty.payload,
      });
    },
    onSuccess: () => {
      setDrugName("");
      setDrugProductId(null);
      setDosage("");
      setFrequency("");
      setRxQuantity("");
      setRxQuantityUnit("");
      setRxRefills("");
      setSafetyOverrideReason("");
      setNoMedications(false);
      setMedTab("manual");
      toast.success(t("encounters.medAdded"));
      invalidate();
    },
    onError: (e: unknown) => {
      toast.error(apiErrorMessage(e));
    },
  });

  const removeMedMutation = useMutation({
    mutationFn: (mid: string) => apiDelete(`/api/v1/encounters/${id}/medications/${mid}`),
    onSuccess: () => {
      invalidate();
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const noMedMutation = useMutation({
    mutationFn: (v: boolean) => apiPatch<EncounterDetailDto>(`/api/v1/encounters/${id}`, { noMedications: v }),
    onSuccess: (data) => {
      setNoMedications(data.noMedications);
      setNoMedsConfirmOpen(false);
      if (data.noMedications) setMedTab("none");
      invalidate();
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const selectMedTab = (tab: MedTab) => {
    if (tab === medTab || noMedMutation.isPending) return;
    if (!draft) {
      setMedTab(tab);
      return;
    }
    if (tab === "none") {
      if (noMedications) return;
      const hasData = (enc?.medications?.length ?? 0) > 0 || (enc?.documents?.some((d) => d.kind === "PRESCRIPTION") ?? false);
      if (hasData) {
        setNoMedsConfirmOpen(true);
        return;
      }
      noMedMutation.mutate(true);
      return;
    }
    if (noMedications) {
      noMedMutation.mutate(false, { onSuccess: () => setMedTab(tab) });
      return;
    }
    setMedTab(tab);
  };

  const uploadMutation = useMutation({
    mutationFn: async ({ files, kind }: { files: File[]; kind: DocKind }) => {
      setUploadPercent(0);
      await uploadFilesWithConcurrency(
        files,
        async (file) => {
          const fd = new FormData();
          fd.set("file", file);
          fd.set("kind", kind);
          return apiPostFormData<EncounterDocumentDto>(`/api/v1/encounters/${id}/documents`, fd);
        },
        4,
        (done, total) => setUploadPercent(total > 0 ? Math.round((done / total) * 100) : 100),
      );
    },
    onSuccess: (_data, variables) => {
      setUploadPercent(null);
      if (variables.kind === "PRESCRIPTION") {
        setNoMedications(false);
        const first = variables.files[0];
        if (first && !first.name.startsWith("prescription-generated-")) {
          setMedTab("prescription");
        }
      }
      toast.success(
        variables.files.length === 1
          ? t("encounters.docUploaded")
          : t("encounters.docsUploaded", "{{count}} documents uploaded.", { count: variables.files.length }),
      );
      invalidate();
    },
    onError: (e: unknown) => {
      setUploadPercent(null);
      toast.error(apiErrorMessage(e));
    },
  });

  const generatePrescriptionMutation = useMutation({
    mutationFn: async () => {
      if (!enc || meds.length === 0) throw new Error("No medications");
      const rtl = i18n.language === "ar";
      const locale = rtl ? "ar" : "en";
      const patientResolved = resolvePatientListLabel({
        patientId: enc.patientId,
        patientMrn: enc.patientMrn,
        patientName: enc.patientName,
      });
      const branding = enc.clinicId ? await loadPrescriptionBranding(enc.clinicId, locale) : undefined;
      const blob = await generatePrescriptionPng({
        clinicName: formatClinicNameFields(enc.clinicNameEn, enc.clinicNameAr, i18n.language, enc.clinicId),
        patientName: patientResolved.isIdFallback ? (enc.patientMrn?.trim() || t("encounters.patient")) : patientResolved.text,
        patientMrn: enc.patientMrn,
        date: new Date(),
        medications: meds,
        physicianName: user?.displayName,
        rtl,
        branding,
        labels: {
          title: t("encounters.generatedPrescription"),
          patient: t("encounters.patient"),
          mrn: t("patients.mrn"),
          date: t("expenses.date"),
          medications: t("encounters.medications"),
          signature: t("encounters.prescriptionSignature", "Physician"),
        },
      });
      const stamp = new Date().toISOString().slice(0, 10);
      const file = new File([blob], `prescription-generated-${stamp}.png`, { type: "image/png" });
      if (generatedRxUrlRef.current) URL.revokeObjectURL(generatedRxUrlRef.current);
      const previewUrl = URL.createObjectURL(blob);
      generatedRxUrlRef.current = previewUrl;
      setGeneratedRxPreview(previewUrl);
      await apiPostFormData<EncounterDocumentDto>(`/api/v1/encounters/${id}/documents`, (() => {
        const fd = new FormData();
        fd.set("file", file);
        fd.set("kind", "PRESCRIPTION");
        return fd;
      })());
      return previewUrl;
    },
    onSuccess: () => {
      setNoMedications(false);
      toast.success(t("encounters.prescriptionGenerated"));
      invalidate();
    },
    onError: (e: unknown) => {
      toast.error(apiErrorMessage(e));
    },
  });

  const removeDocMutation = useMutation({
    mutationFn: (docId: string) => apiDelete(`/api/v1/encounters/${id}/documents/${docId}`),
    onSuccess: () => {
      setDocToDelete(null);
      toast.success(t("encounters.docDeleted", "Document deleted."));
      invalidate();
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const openDocument = async (doc: EncounterDocumentDto, galleryKind: DocKind = doc.kind as DocKind) => {
    if (!id) return;
    try {
      const { blob, contentType } = await apiFetchBlob(`/api/v1/encounters/${id}/documents/${doc.id}/file`);
      const url = URL.createObjectURL(blob);
      if (viewerUrlRef.current) URL.revokeObjectURL(viewerUrlRef.current);
      viewerUrlRef.current = url;
      setViewer({ doc, url, contentType, galleryKind });
    } catch (e: unknown) {
      toast.error(apiErrorMessage(e));
    }
  };

  const startReplace = (docId: string, kind: DocKind) => {
    pendingReplaceRef.current = { docId, kind };
    replaceFileRef.current?.click();
  };

  const onReplaceFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const pending = pendingReplaceRef.current;
    pendingReplaceRef.current = null;
    if (!file || !id || !pending) return;
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("kind", pending.kind);
      fd.set("replaceDocumentId", pending.docId);
      await apiPostFormData<EncounterDocumentDto>(`/api/v1/encounters/${id}/documents`, fd);
      toast.success(t("encounters.docReplaced", "Document replaced"));
      invalidate();
    } catch (e: unknown) {
      toast.error(apiErrorMessage(e));
    }
  };

  const finalizeMutation = useMutation({
    mutationFn: () => apiPost<EncounterDetailDto>(`/api/v1/encounters/${id}/finalize`, {}),
    onSuccess: (data) => {
      setFinalizeDialogOpen(false);
      invalidate();
      if (data.appointmentId) {
        void qc.invalidateQueries({ queryKey: ["appointment", data.appointmentId] });
      }
      void qc.invalidateQueries({ queryKey: ["front-desk"] });
      toast.success(
        t("encounters.finalizedWithStatus", "Encounter finalized. Status: {{status}}.", {
          status: encounterStatusLabel(t, data.status),
        })
      );
      // ERX P0-2: WARN mode signs but tells the doctor their verification is incomplete (non-blocking).
      if ((data as { warnings?: { code: string }[] }).warnings?.some((w) => w.code === "PRACTITIONER_NOT_VERIFIED")) {
        toast.warning(t("erx.prescriberNotVerifiedWarn"));
      }
    },
    onError: (e: unknown) => {
      if (e instanceof ApiError && e.body && typeof e.body === "object" && (e.body as { errorCode?: string }).errorCode === "PRACTITIONER_NOT_VERIFIED") {
        toast.error(t("erx.prescriberNotVerified"));
        return;
      }
      toast.error(apiErrorMessage(e));
    },
  });

  const deleteMut = useMutation({
    mutationFn: () => apiDelete(`/api/v1/encounters/${id}`),
    onSuccess: () => {
      setDeleteDialogOpen(false);
      void qc.invalidateQueries({ queryKey: ["encounters"] });
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["revenue"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
      if (enc?.patientId) {
        void qc.invalidateQueries({ queryKey: ["patient", enc.patientId] });
      }
      toast.success(t("encounters.deleteSuccess", "Encounter deleted."));
      navigate(backPath);
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  if (isPending || !id) {
    return <p className="text-muted-foreground">{t("common.loading")}</p>;
  }

  if (isError || !enc) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>{t("encounters.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-destructive">{isError && error instanceof Error ? error.message : t("encounters.notFound")}</p>
          <Button asChild variant="secondary">
            <Link to={backPath}>{t("encounters.backList")}</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const labs = enc.documents?.filter((d) => d.kind === "LAB") ?? [];
  const radiology = enc.documents?.filter((d) => d.kind === "RADIOLOGY") ?? [];
  const prescriptions = enc.documents?.filter((d) => d.kind === "PRESCRIPTION") ?? [];
  const meds = enc.medications ?? [];
  const hasMedicationData = meds.length > 0 || prescriptions.length > 0;
  const medsPanelActive = draft ? !noMedications : !enc.noMedications;
  const activeMedTab = medTab;

  return (
    <div className="space-y-4 doctor-mobile-view md:space-y-6">
      <EncounterDeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        encounter={
          enc
            ? {
                id: enc.id,
                patientName: enc.patientName,
                patientMrn: enc.patientMrn,
                status: enc.status,
                visitType: enc.visitType,
                clinicId: enc.clinicId,
                clinicNameEn: enc.clinicNameEn,
                clinicNameAr: enc.clinicNameAr,
                createdAt: enc.createdAt,
                updatedAt: enc.updatedAt,
                visitFeeAmount: enc.visitFeeAmount,
                visitFeeCurrency,
              }
            : null
        }
        pending={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <Dialog open={finalizeDialogOpen} onOpenChange={setFinalizeDialogOpen}>
        <DialogContent
          className="gap-0 overflow-hidden border-[hsl(var(--warning)/0.3)] p-0 sm:max-w-md "
          aria-describedby="encounter-finalize-desc"
        >
          <div className="border-b border-[hsl(var(--warning)/0.3)] bg-linear-to-br from-amber-50 to-orange-50 px-6 py-5 dark:from-amber-950/80 dark:to-orange-950/40">
            <DialogHeader className="space-y-3 text-start">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[hsl(var(--warning)/0.12)] ring-4 ring-[hsl(var(--warning)/0.8)] ">
                <Lock className="h-5 w-5 text-[hsl(var(--warning))] " aria-hidden />
              </div>
              <DialogTitle className="text-start text-xl">{t("encounters.confirmFinalizeTitle", "Finalize this encounter?")}</DialogTitle>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-6 py-5">
            {/* CM08: licence warning before signing (warn only; nothing shows while clinic.credential_expiry_v2 is OFF) */}
            <LicenceSignWarning open={finalizeDialogOpen} />
            <p id="encounter-finalize-desc" className="text-sm leading-relaxed text-muted-foreground">
              {t(
                "encounters.confirmFinalizeBody",
                "Once finalized, SOAP notes, vitals, medications, and documents can no longer be edited. This action cannot be undone."
              )}
            </p>
            <div className="rounded-lg border border-[hsl(var(--warning)/0.3)] bg-[hsl(var(--warning)/0.08)] px-3 py-2 text-sm ">
              <span className="text-muted-foreground">{t("encounters.status", "Status")}: </span>
              <span className="font-medium text-[hsl(var(--warning))] ">
                {enc ? encounterStatusLabel(t, enc.status) : "—"}
              </span>
              <span className="mx-2 text-muted-foreground">→</span>
              <span className="font-semibold text-[hsl(var(--success))] ">
                {encounterStatusLabel(t, "FINALIZED")}
              </span>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setFinalizeDialogOpen(false)} disabled={finalizeMutation.isPending}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="button"
                className="bg-amber-700 text-white hover:bg-amber-800 "
                disabled={finalizeMutation.isPending}
                onClick={() => finalizeMutation.mutate()}
              >
                {finalizeMutation.isPending ? t("common.loading", "Loading…") : t("encounters.confirmFinalizeAction", "Yes, finalize")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={noMedsConfirmOpen} onOpenChange={setNoMedsConfirmOpen}>
        <DialogContent
          className="gap-0 overflow-hidden border-kx-neutral-300 p-0 sm:max-w-md dark:border-kx-neutral-800"
          aria-describedby="encounter-no-meds-desc"
        >
          <div className="border-b border-kx-neutral-200 bg-linear-to-br from-kx-neutral-50 to-kx-neutral-100 px-6 py-5 dark:border-kx-neutral-900 dark:from-kx-neutral-950 dark:to-kx-neutral-950">
            <DialogHeader className="space-y-3 text-start">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-kx-neutral-200 ring-4 ring-kx-neutral-200/80 dark:bg-kx-neutral-900 dark:ring-kx-neutral-900/80">
                <Ban className="h-5 w-5 text-kx-neutral-800 dark:text-kx-neutral-300" aria-hidden />
              </div>
              <DialogTitle className="text-start text-xl">{t("encounters.confirmNoMedsTitle", "Mark no medications prescribed?")}</DialogTitle>
            </DialogHeader>
          </div>
          <div className="space-y-4 px-6 py-5">
            <p id="encounter-no-meds-desc" className="text-sm leading-relaxed text-muted-foreground">
              {t(
                "encounters.confirmNoMedsBody",
                "Any medications you added and any uploaded prescriptions will be permanently removed from this encounter."
              )}
            </p>
            {hasMedicationData ? (
              <ul className="space-y-1 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm dark:bg-destructive/10">
                {meds.length > 0 ? (
                  <li className="text-destructive/90 dark:text-destructive">
                    {t("encounters.confirmNoMedsMedsCount", "{{count}} manual medication(s) will be removed.", { count: meds.length })}
                  </li>
                ) : null}
                {prescriptions.length > 0 ? (
                  <li className="text-destructive/90 dark:text-destructive">
                    {t("encounters.confirmNoMedsRxCount", "{{count}} uploaded prescription(s) will be removed.", { count: prescriptions.length })}
                  </li>
                ) : null}
              </ul>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setNoMedsConfirmOpen(false)} disabled={noMedMutation.isPending}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={noMedMutation.isPending}
                onClick={() => noMedMutation.mutate(true)}
              >
                {noMedMutation.isPending ? t("common.loading", "Loading…") : t("encounters.confirmNoMedsAction", "Yes, remove all")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <input ref={replaceFileRef} type="file" accept="application/pdf,image/*,text/plain" className="hidden" onChange={onReplaceFilePicked} />

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t("encounters.title")}</h1>
            <Badge variant={enc.status === "FINALIZED" ? "default" : "secondary"}>{formatEncounterStatus(enc.status, t)}</Badge>
            <PatientChartAlerts patientId={enc.patientId} />
          </div>
          <p className="text-muted-foreground">
            {formatVisitType(visitType, t)}
            <span
              className="ms-2 text-xs text-muted-foreground/90 ltr-nums"
              title={enc.patientId}
            >
              · {t("encounters.patient")}:{" "}
              {(() => {
                const r = resolvePatientListLabel({
                  patientId: enc.patientId,
                  patientMrn: enc.patientMrn,
                  patientName: enc.patientName,
                });
                return r.isIdFallback ? (
                  <span className="font-mono">{r.text}</span>
                ) : (
                  <span className="font-medium text-foreground">{r.text}</span>
                );
              })()}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canDelete ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              disabled={deleteMut.isPending}
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="me-2 h-4 w-4" />
              {t("encounters.delete", "Delete")}
            </Button>
          ) : null}
          {canInvoice && enc.financialsVisible !== false ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setInvoiceDialogOpen(true)}>
              <FileText className="me-2 h-4 w-4" />
              {t("invoices.generate", "Generate invoice")}
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link to={backPath}>{t("encounters.backList")}</Link>
          </Button>
        </div>
      </div>

      {enc.financialsVisible !== false &&
      enc.visitBalanceDueAmount != null &&
      enc.visitBalanceDueAmount > 0 &&
      enc.clinicId ? (
        <CollectVisitBalanceCard
          encounterId={enc.id}
          clinicId={enc.clinicId}
          patientId={enc.patientId}
          amount={enc.visitBalanceDueAmount}
          currency={enc.visitBalanceDueCurrency ?? visitFeeCurrency}
          invalidateKeys={[["appointment", enc.appointmentId], ["front-desk"]]}
        />
      ) : null}

      {enc.financialsVisible === false ? (
        <p className="text-sm text-muted-foreground">
          {t("admin.moneyVisibilityHiddenHint", "Money amounts for this section are hidden for your account.")}
        </p>
      ) : (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            {t("encounters.visitFee", "Visit fee ({{currency}})", { currency: visitFeeCurrency })}
          </CardTitle>
          <CardDescription>
            {draft
              ? t("encounters.visitFeeEditableHint", "Adjust the visit fee while this encounter is open.")
              : t("encounters.visitFeeLockedHint", "Set when this encounter was created.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {draft ? (
            <>
              <div className="space-y-2">
                <Label>{t("encounters.visitFeeCurrency", "Currency")}</Label>
                <BaseCurrencySelect value={visitFeeCurrencyDraft} onChange={setVisitFeeCurrencyDraft} />
              </div>
              <Input
                className="max-w-xs ltr-nums text-lg font-semibold"
                inputMode="decimal"
                value={visitFeeAmount}
                onChange={(e) => setVisitFeeAmount(e.target.value)}
                placeholder="0.00"
              />
              <VisitCollectionFields
                amount={(() => {
                  const n = Number.parseFloat(visitFeeAmount.trim());
                  return Number.isFinite(n) && n > 0 ? n : 0;
                })()}
                value={visitCollection}
                onChange={setVisitCollection}
                disabled={saveMutation.isPending}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
              >
                {t("encounters.saveVisitFee", "Save visit fee & payment")}
              </Button>
            </>
          ) : (
            <p className="text-lg font-semibold ltr-nums">
              {formatMoneyAmount(enc.visitFeeAmount ?? 0, visitFeeCurrency, localeForLanguage(i18n.language))}
            </p>
          )}
        </CardContent>
      </Card>
      )}

      {enc && enc.financialsVisible !== false ? (
        <LinkedInvoicesSection
          encounterId={enc.id}
          clinicId={enc.clinicId}
          onGenerate={canInvoice ? () => setInvoiceDialogOpen(true) : undefined}
        />
      ) : null}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 shrink-0 text-rose-500" aria-hidden />
            {t("encounters.vitals")}
          </CardTitle>
          <CardDescription>{draft ? t("encounters.editable") : t("encounters.readOnly")}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7 xl:items-end" data-testid="vitals-grid">
          <VitalField icon={<Heart className="size-3.5 text-rose-500" aria-hidden />} label={t("encounters.hr")} unit="bpm" value={heartRate} onChange={setHeartRate} disabled={!draft} inputMode="numeric" />
          <VitalField icon={<Wind className="size-3.5 text-kx-ocean-600" aria-hidden />} label={t("encounters.spo2")} unit="%" value={spo2} onChange={setSpo2} disabled={!draft} inputMode="numeric" />
          <VitalField icon={<Activity className="size-3.5 text-kx-indigo-600" aria-hidden />} label={t("encounters.bpSys")} unit="mmHg" value={bpSys} onChange={setBpSys} disabled={!draft} inputMode="numeric" />
          <VitalField icon={<Activity className="size-3.5 text-kx-indigo-600" aria-hidden />} label={t("encounters.bpDia")} unit="mmHg" value={bpDia} onChange={setBpDia} disabled={!draft} inputMode="numeric" />
          <VitalField icon={<Thermometer className="size-3.5 text-amber-500" aria-hidden />} label={t("encounters.tempC")} unit="°C" value={temperature} onChange={setTemperature} disabled={!draft} inputMode="decimal" />
          <VitalField icon={<Scale className="size-3.5 text-muted-foreground" aria-hidden />} label={t("encounters.weightKg")} unit="kg" value={weightKg} onChange={setWeightKg} disabled={!draft} inputMode="decimal" />
          <VitalField icon={<Ruler className="size-3.5 text-muted-foreground" aria-hidden />} label={t("encounters.heightCm")} unit="cm" value={heightCm} onChange={setHeightCm} disabled={!draft} inputMode="decimal" />
          {draft ? (
            <Button type="button" variant="secondary" size="sm" className="col-span-full justify-self-start" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {t("encounters.saveVitals")}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 shrink-0" aria-hidden />
              {t("encounters.soap")}
            </CardTitle>
            <CardDescription>{draft ? t("encounters.editable") : t("encounters.readOnly")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="vt">{t("encounters.visitType")}</Label>
              {draft ? (
                <select
                  id="vt"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value)}
                >
                  <option value="">{t("encounters.selectVisitType")}</option>
                  {ENCOUNTER_VISIT_TYPES.map((vt) => (
                    <option key={vt} value={vt}>
                      {formatVisitType(vt, t)}
                    </option>
                  ))}
                  {visitType && !(ENCOUNTER_VISIT_TYPES as readonly string[]).includes(visitType) ? (
                    <option value={visitType}>{formatVisitType(visitType, t)}</option>
                  ) : null}
                </select>
              ) : (
                <p className="text-sm">{formatVisitType(visitType, t)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="cc">{t("encounters.chiefComplaint")}</Label>
              <Input id="cc" value={chief} onChange={(e) => setChief(e.target.value)} disabled={!draft} />
            </div>
            <EncounterSpecialtyForm
              clinicId={enc.clinicId}
              disabled={!draft}
              templateId={clinicalTemplateId}
              responses={specialtyFormResponses}
              onTemplateIdChange={setClinicalTemplateId}
              onResponsesChange={setSpecialtyFormResponses}
            />
            {enc ? <EncounterSignoffTrail encounter={enc} canAmend={canAmend} /> : null}
            {/* CM05: signed note versions, shown once the history view is switched on */}
            {enc ? <NoteHistoryPanel encounterId={enc.id} signedAt={enc.signedAt ?? null} /> : null}
            {enc ? (
              <EncounterClinicalTools
                encounter={enc}
                pendingDrugName={drugName}
                pendingDrugProductId={drugProductId}
                onApplySoap={(partial) => {
                  if (partial.subjective !== undefined) setSubjective(partial.subjective ?? "");
                  if (partial.objective !== undefined) setObjective(partial.objective ?? "");
                  if (partial.assessment !== undefined) setAssessment(partial.assessment ?? "");
                  if (partial.plan !== undefined) setPlan(partial.plan ?? "");
                }}
              />
            ) : null}
            {enc && draft ? (
              <EntitlementGate entitlement="ai_scribe" requiredPlan="PRO">
                <Feature flag="clinic.ai_scribe">
                <EncounterScribePanel
                  encounterId={enc.id}
                  current={{ subjective, objective, assessment, plan }}
                  onApplySoap={(partial, meta) => {
                    if (partial.subjective !== undefined) setSubjective(partial.subjective ?? "");
                    if (partial.objective !== undefined) setObjective(partial.objective ?? "");
                    if (partial.assessment !== undefined) setAssessment(partial.assessment ?? "");
                    if (partial.plan !== undefined) setPlan(partial.plan ?? "");
                    if (meta?.aiFields) setAiScribeFields((prev) => [...new Set([...prev, ...meta.aiFields])]);
                  }}
                />
                </Feature>
              </EntitlementGate>
            ) : null}
            {enc ? (
              <EncounterOrdersPanel encounterId={enc.id} clinicId={enc.clinicId} patientId={enc.patientId} />
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="s" className="flex items-center gap-2">
                <Stethoscope className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />S — {t("encounters.subjective")}
                {aiFieldSet.has("subjective") ? <AiProvenanceBadge audioIncomplete={aiIncomplete} /> : null}
              </Label>
              <Textarea id="s" rows={3} value={subjective} onChange={(e) => setSubjective(e.target.value)} disabled={!draft} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="o" className="flex items-center gap-2">
                O — {t("encounters.objective")}
                {aiFieldSet.has("objective") ? <AiProvenanceBadge audioIncomplete={aiIncomplete} /> : null}
              </Label>
              <Textarea id="o" rows={3} value={objective} onChange={(e) => setObjective(e.target.value)} disabled={!draft} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="a" className="flex items-center gap-2">
                A — {t("encounters.assessment")}
                {aiFieldSet.has("assessment") ? <AiProvenanceBadge audioIncomplete={aiIncomplete} /> : null}
              </Label>
              <Textarea id="a" rows={3} value={assessment} onChange={(e) => setAssessment(e.target.value)} disabled={!draft} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="p" className="flex items-center gap-2">
                P — {t("encounters.planField")}
                {aiFieldSet.has("plan") ? <AiProvenanceBadge audioIncomplete={aiIncomplete} /> : null}
              </Label>
              <Textarea id="p" rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} disabled={!draft} />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="space-y-2">
                <Label optional htmlFor="fu-weeks">{t("encounters.followUpWeeks", "Return in (weeks)")}</Label>
                <Input
                  id="fu-weeks"
                  type="number"
                  min={0}
                  max={52}
                  value={followUpWeeks}
                  disabled={!draft}
                  onChange={(e) => setFollowUpWeeks(e.target.value)}
                  placeholder={t("encounters.followUpWeeksPh", "e.g. 2")}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label optional>{t("encounters.followUpNote", "Follow-up note")}</Label>
                <Input value={followUpNote} disabled={!draft} onChange={(e) => setFollowUpNote(e.target.value)} />
              </div>
            </div>
            {enc?.followUpDueAt ? (
              <p className="text-xs text-muted-foreground">
                {t("encounters.followUpDue", "Follow-up due")}: {new Date(enc.followUpDueAt).toLocaleDateString()} ({enc.followUpStatus})
              </p>
            ) : null}
            {draft ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                  {t("common.save")}
                </Button>
                {signable ? (
                  <Button
                    type="button"
                    className="min-h-10"
                    onClick={() => setFinalizeDialogOpen(true)}
                    disabled={finalizeMutation.isPending || !canFinalize}
                    data-testid="encounter-sign-button"
                  >
                    {enc?.status === "AMENDED" ? t("signoff.resignAction", "Sign amended note") : t("encounters.finalize")}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {!canFinalize && signable ? (
              <p className="text-xs text-muted-foreground">{t("encounters.finalizeHint")}</p>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FlaskConical className="h-4 w-4 shrink-0 text-[hsl(var(--success))]" aria-hidden />
                {t("encounters.labs")}
              </CardTitle>
              <CardDescription>{t("encounters.labsHint")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {draft ? (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Upload className="h-4 w-4 shrink-0" aria-hidden />
                  <input
                    type="file"
                    multiple
                    accept="application/pdf,image/*,text/plain"
                    className="text-xs"
                    disabled={uploadMutation.isPending}
                    onChange={(e) => {
                      const picked = [...(e.target.files ?? [])];
                      e.target.value = "";
                      if (picked.length) uploadMutation.mutate({ files: picked, kind: "LAB" });
                    }}
                  />
                </label>
              ) : null}
              {uploadMutation.isPending && uploadPercent != null ? (
                <UploadProgressBar percent={uploadPercent} label={t("encounters.uploadProgress", "Uploading documents…")} compact />
              ) : null}
              <ul className="space-y-2 text-sm">
                {labs.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1.5">
                    <span className="truncate font-medium">{d.originalFileName}</span>
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" size="sm" onClick={() => void openDocument(d, "LAB")}>
                        <Eye className="h-4 w-4" />
                        <span className="ms-1">{documentViewActionLabel(d.originalFileName, d.mimeType, t)}</span>
                      </Button>
                      {draft ? (
                        <>
                          <Button type="button" variant="ghost" size="sm" onClick={() => startReplace(d.id, "LAB")}>
                            <Upload className="h-4 w-4" />
                            <span className="sr-only">{t("encounters.replaceDoc", "Replace")}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() => setDocToDelete(d)}
                            disabled={removeDocMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
                {labs.length === 0 ? <li className="text-muted-foreground">{t("encounters.noDocs")}</li> : null}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ScanLine className="h-4 w-4 shrink-0 text-kx-ocean-700" aria-hidden />
                {t("encounters.radiology")}
              </CardTitle>
              <CardDescription>{t("encounters.radiologyHint")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {draft ? (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Upload className="h-4 w-4 shrink-0" aria-hidden />
                  <input
                    type="file"
                    multiple
                    accept="application/pdf,image/*,text/plain"
                    className="text-xs"
                    disabled={uploadMutation.isPending}
                    onChange={(e) => {
                      const picked = [...(e.target.files ?? [])];
                      e.target.value = "";
                      if (picked.length) uploadMutation.mutate({ files: picked, kind: "RADIOLOGY" });
                    }}
                  />
                </label>
              ) : null}
              <ul className="space-y-2 text-sm">
                {radiology.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2 py-1.5">
                    <span className="truncate font-medium">{d.originalFileName}</span>
                    <div className="flex gap-1">
                      <Button type="button" variant="outline" size="sm" onClick={() => void openDocument(d, "RADIOLOGY")}>
                        <Eye className="h-4 w-4" />
                        <span className="ms-1">{documentViewActionLabel(d.originalFileName, d.mimeType, t)}</span>
                      </Button>
                      {draft ? (
                        <>
                          <Button type="button" variant="ghost" size="sm" onClick={() => startReplace(d.id, "RADIOLOGY")}>
                            <Upload className="h-4 w-4" />
                            <span className="sr-only">{t("encounters.replaceDoc", "Replace")}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() => setDocToDelete(d)}
                            disabled={removeDocMutation.isPending}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
                {radiology.length === 0 ? <li className="text-muted-foreground">{t("encounters.noDocs")}</li> : null}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Pill className="h-4 w-4 shrink-0" aria-hidden />
                {t("encounters.medications")}
              </CardTitle>
              <CardDescription>{t("encounters.medsHint")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={activeMedTab} onValueChange={(v) => selectMedTab(v as MedTab)}>
                <ComposerModeTabs medCount={meds.length} rxCount={prescriptions.length} />

                <TabsContent value="none">
                  <ComposerPanel>
                    <ComposerHint>
                      {t("encounters.noMedsTabHint", "No medications were prescribed for this visit. Switch to Manual or Prescription tabs to add entries.")}
                    </ComposerHint>
                    {draft && noMedications ? <StatusChip tone="brand">{t("encounters.noMedsActive", "Selected")}</StatusChip> : null}
                  </ComposerPanel>
                </TabsContent>

                <TabsContent value="manual">
                  <ComposerPanel>
                    {!medsPanelActive && draft ? <ComposerHint tone="warn">{t("encounters.panelDisabledNoMeds")}</ComposerHint> : null}
                    {meds.length > 0 ? (
                      <ul className="space-y-2">
                        {meds.map((m) => (
                          <MedLine
                            key={m.id}
                            name={m.drugName}
                            dosage={m.dosage}
                            frequency={m.frequency}
                            quantityChip={quantityChips(m).quantity}
                            refillsChip={quantityChips(m).refills != null ? t("encounters.rxRefillsChip", "{{count}} refills", { count: quantityChips(m).refills }) : undefined}
                            quantityLabel={t("encounters.rxQuantity", "Quantity")}
                            unverified={!!m.drugUnverified}
                            unverifiedLabel={t("drugs.unverifiedBadge", "Unverified")}
                            removeLabel={t("common.remove")}
                            removing={removeMedMutation.isPending}
                            onRemove={draft && medsPanelActive ? () => removeMedMutation.mutate(m.id) : undefined}
                          />
                        ))}
                      </ul>
                    ) : (
                      <ComposerEmpty>{t("encounters.noMedsYet")}</ComposerEmpty>
                    )}
                    {meds.length > 0 && enc.signedAt ? <SignedPrescriptionActions encounterId={enc.id} clinicId={enc.clinicId} stamp={`${enc.status}:${enc.signedAt}`} /> : null}
                    {meds.length > 0 && draft && medsPanelActive ? (
                      <GenerateBar
                        onGenerate={() => generatePrescriptionMutation.mutate()}
                        pending={generatePrescriptionMutation.isPending}
                        label={t("encounters.generatePrescription")}
                        hint={t("encounters.generatePrescriptionHint")}
                      />
                    ) : null}
                    {meds.length > 0 && generatedRxPreview ? (
                      <RxPreview
                        url={generatedRxPreview}
                        title={t("encounters.generatedPrescription")}
                        downloadName={`prescription-${enc.patientMrn ?? enc.id}.png`}
                        downloadLabel={t("encounters.downloadFile")}
                        printLabel={t("encounters.printPrescription")}
                        maxHeight="min(70vh,520px)"
                        onPrint={() => {
                          const ok = printPrescriptionImage(generatedRxPreview, t("encounters.generatedPrescription"));
                          if (!ok) toast.error(t("encounters.printBlocked", "Allow pop-ups to print the prescription."));
                        }}
                      />
                    ) : null}
                    {draft && medsPanelActive ? (
                      <AddMedForm>
                        <div className="space-y-1.5">
                          <Label required>{t("encounters.drugName")}</Label>
                          <DrugSearchAutocomplete
                            value={drugName}
                            onValueChange={setDrugName}
                            drugProductId={drugProductId}
                            onProductSelect={(hit: DrugSearchHit | null) => {
                              setDrugProductId(hit?.id ?? null);
                              if (hit) {
                                const sig = i18n.language.startsWith("ar") ? hit.defaultSigAr ?? hit.defaultSigEn : hit.defaultSigEn;
                                if (sig && !frequency.trim()) setFrequency(sig);
                              }
                            }}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>{t("encounters.dosage")}</Label>
                          <Input value={dosage} onChange={(e) => setDosage(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>{t("encounters.frequency")}</Label>
                          <Input value={frequency} onChange={(e) => setFrequency(e.target.value)} />
                        </div>
                        <div className="space-y-1.5">
                          <Label optional htmlFor="rx-quantity">{t("encounters.rxQuantity", "Quantity")}</Label>
                          <Input id="rx-quantity" data-testid="rx-quantity" dir="ltr" inputMode="numeric" autoComplete="off" value={rxQuantity} onChange={(e) => setRxQuantity(e.target.value)}
                            aria-invalid={rxQuantityErrors.includes("QUANTITY_INVALID") || rxQuantityErrors.includes("UNIT_WITHOUT_QUANTITY")} placeholder={t("encounters.rxQuantityPh", "e.g. 21")} />
                        </div>
                        <div className="space-y-1.5">
                          <Label optional htmlFor="rx-quantity-unit">{t("encounters.rxQuantityUnit", "Unit")}</Label>
                          <Input id="rx-quantity-unit" data-testid="rx-quantity-unit" dir="auto" maxLength={40} value={rxQuantityUnit} onChange={(e) => setRxQuantityUnit(e.target.value)}
                            aria-invalid={rxQuantityErrors.includes("UNIT_TOO_LONG") || rxQuantityErrors.includes("UNIT_WITHOUT_QUANTITY")} placeholder={t("encounters.rxQuantityUnitPh", "e.g. capsule")} />
                        </div>
                        <div className="space-y-1.5">
                          <Label optional htmlFor="rx-refills">{t("encounters.rxRefills", "Refills allowed")}</Label>
                          <Input id="rx-refills" data-testid="rx-refills" dir="ltr" inputMode="numeric" autoComplete="off" value={rxRefills} onChange={(e) => setRxRefills(e.target.value)}
                            aria-invalid={rxQuantityErrors.includes("REFILLS_INVALID")} placeholder={t("encounters.rxRefillsPh", "0 to 24")} />
                        </div>
                        <p className={`text-xs sm:col-span-2 lg:col-span-4 ${rxQuantityErrors.length ? "text-destructive" : "text-muted-foreground"}`} data-testid="rx-quantity-hint" role={rxQuantityErrors.length ? "alert" : undefined}>
                          {rxQuantityErrors.includes("QUANTITY_INVALID") ? t("encounters.rxQtyErrQuantity", "Quantity must be a whole number from 1 to 100000.")
                            : rxQuantityErrors.includes("UNIT_WITHOUT_QUANTITY") ? t("encounters.rxQtyErrUnit", "Enter a quantity or clear the unit.")
                            : rxQuantityErrors.includes("UNIT_TOO_LONG") ? t("encounters.rxQtyErrUnitLong", "The unit is limited to 40 characters.")
                            : rxQuantityErrors.includes("REFILLS_INVALID") ? t("encounters.rxQtyErrRefills", "Refills must be a whole number from 0 to 24.")
                            : t("encounters.rxQuantityHint", "Leave quantity empty if you are not stating it: the pharmacist will confirm it with the patient. It is never guessed.")}
                        </p>
                        <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                          <Label optional>{t("clinical.rxOverrideReason", "Safety override reason")}</Label>
                          <Input
                            value={safetyOverrideReason}
                            onChange={(e) => setSafetyOverrideReason(e.target.value)}
                            placeholder={t("clinical.rxOverrideReasonPh", "Required if major/contraindicated alert")}
                          />
                        </div>
                        <div className="flex items-end sm:col-span-2 lg:col-span-4">
                          <Button type="button" className="w-full sm:w-auto" onClick={() => addMedMutation.mutate()} disabled={!drugName.trim() || addMedMutation.isPending || rxQuantityErrors.length > 0}>
                            {t("encounters.addMed")}
                          </Button>
                        </div>
                      </AddMedForm>
                    ) : null}
                  </ComposerPanel>
                </TabsContent>

                <TabsContent value="prescription">
                  <ComposerPanel>
                    {!medsPanelActive && draft ? <ComposerHint tone="warn">{t("encounters.panelDisabledNoMeds")}</ComposerHint> : null}
                    {draft && medsPanelActive ? (
                      <>
                        <input
                          ref={prescriptionFileRef}
                          type="file"
                          multiple
                          accept="application/pdf,image/*,text/plain"
                          className="hidden"
                          onChange={(e) => {
                            const picked = [...(e.target.files ?? [])];
                            e.target.value = "";
                            if (picked.length) uploadMutation.mutate({ files: picked, kind: "PRESCRIPTION" });
                          }}
                        />
                        <RxDropzone
                          disabled={uploadMutation.isPending}
                          onPick={() => prescriptionFileRef.current?.click()}
                          title={t("encounters.uploadPrescription", "Upload prescription")}
                          hint={t("encounters.prescriptionUploadHint")}
                        />
                        {uploadMutation.isPending && uploadPercent != null ? (
                          <UploadProgressBar
                            percent={uploadPercent}
                            label={t("encounters.uploadProgress", "Uploading documents…")}
                          />
                        ) : null}
                      </>
                    ) : null}
                    {prescriptions.length > 0 ? (
                      <ul className="space-y-2" data-testid="encounter-prescription-list">
                        {prescriptions.map((d) => (
                          <RxFileRow
                            key={d.id}
                            name={d.originalFileName}
                            viewLabel={documentViewActionLabel(d.originalFileName, d.mimeType, t)}
                            replaceLabel={t("encounters.replaceDoc", "Replace")}
                            removeLabel={t("common.remove")}
                            busy={removeDocMutation.isPending}
                            onView={() => void openDocument(d, "PRESCRIPTION")}
                            onReplace={draft && medsPanelActive ? () => startReplace(d.id, "PRESCRIPTION") : undefined}
                            onRemove={draft && medsPanelActive ? () => setDocToDelete(d) : undefined}
                          />
                        ))}
                      </ul>
                    ) : (
                      <ComposerEmpty icon={<FileUp className="h-5 w-5" />}>{t("encounters.noPrescriptionYet")}</ComposerEmpty>
                    )}
                  </ComposerPanel>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>

      {viewer ? (
        <DocumentViewerOverlay
          fileName={viewer.doc.originalFileName}
          url={viewer.url}
          contentType={viewer.contentType}
          onClose={closeViewer}
          gallery={(() => {
            const list =
              viewer.galleryKind === "LAB"
                ? labs
                : viewer.galleryKind === "RADIOLOGY"
                  ? radiology
                  : prescriptions;
            const index = list.findIndex((d) => d.id === viewer.doc.id);
            if (list.length < 2 || index < 0) return undefined;
            return {
              index,
              total: list.length,
              canPrevious: index > 0,
              canNext: index < list.length - 1,
              onPrevious: () => {
                const prev = list[index - 1];
                if (prev) void openDocument(prev, viewer.galleryKind);
              },
              onNext: () => {
                const next = list[index + 1];
                if (next) void openDocument(next, viewer.galleryKind);
              },
            };
          })()}
          headerActions={
            draft ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  setDocToDelete(viewer.doc);
                }}
                disabled={removeDocMutation.isPending}
              >
                <Trash2 className="h-4 w-4" />
                <span className="ms-1">{t("patients.deleteDocument", "Delete")}</span>
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <ConfirmDialog
        open={docToDelete != null}
        onOpenChange={(open) => {
          if (!open && !removeDocMutation.isPending) setDocToDelete(null);
        }}
        title={t("encounters.deleteDocTitle", "Delete document?")}
        description={t("encounters.deleteDocBody", 'Delete "{{name}}"? This cannot be undone.', {
          name: docToDelete?.originalFileName ?? "",
        })}
        confirmLabel={t("encounters.deleteDocAction", "Delete document")}
        cancelLabel={t("common.cancel", "Cancel")}
        pending={removeDocMutation.isPending}
        onConfirm={() => {
          if (docToDelete) removeDocMutation.mutate(docToDelete.id);
        }}
      />

      {enc && canInvoice && enc.financialsVisible !== false ? (
        <GenerateInvoiceDialog
          open={invoiceDialogOpen}
          onOpenChange={setInvoiceDialogOpen}
          clinicId={enc.clinicId}
          encounterId={enc.id}
          patientName={
            resolvePatientListLabel({
              patientId: enc.patientId,
              patientMrn: enc.patientMrn,
              patientName: enc.patientName,
            }).text
          }
          defaultPurpose={formatVisitType(visitType, t)}
          defaultAmount={enc.visitFeeAmount ?? undefined}
          defaultCurrency={visitFeeCurrency}
        />
      ) : null}
    </div>
  );
}


function VitalField({ icon, label, unit, value, onChange, disabled, inputMode }: { icon?: ReactNode; label: string; unit: string; value: string; onChange: (v: string) => void; disabled: boolean; inputMode: "numeric" | "decimal" }) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="flex items-center gap-1.5 text-xs text-muted-foreground">{icon}<span className="truncate">{label}</span></Label>
      <div className="relative">
        <Input id={id} className="h-11 pe-12 text-base font-semibold tabular-nums ltr-nums md:h-11" inputMode={inputMode} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 inset-e-3 flex items-center text-xs text-muted-foreground">{unit}</span>
      </div>
    </div>
  );
}
