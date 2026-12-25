import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileText, Lock, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CreateActionButton } from "@/components/create-action-button";
import { BaseCurrencySelect } from "@/components/base-currency-select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DocumentViewerOverlay } from "@/components/document-viewer-overlay";
import { ValidationIssuesDialog } from "@/components/validation-issues-dialog";
import { MedicationsPrescriptionDraftPanel } from "@/components/medications-prescription-draft-panel";
import { type MedTab, type PendingMedication } from "@/components/medications-prescription-draft";
import { resetMedicationsPrescriptionDraft } from "@/components/medications-prescription-draft";
import { PendingDocumentAttachments } from "@/components/pending-document-attachments";
import { type PendingDocumentRow } from "@/components/pending-document-utils";
import { pendingDocumentDescription } from "@/components/pending-document-utils";
import {
  OPERATION_DOCUMENT_CATEGORIES,
  appendOperationDocumentFormData,
  isOperationClinicalDocumentKind,
  operationDocumentCategoryLabel,
  operationDocumentKindLabel,
  reservedOperationDocumentCategories,
  type OperationDocumentCategory,
} from "@/lib/operation-document-categories";
import { OperationStatusBadge } from "@/components/operation-status-badge";
import { SearchablePickList, type PickListItem } from "@/components/searchable-pick-list";
import { FilterTh, SortableTh } from "@/components/sortable-th";
import { type SortOrder } from "@/components/sort-utils";
import { toggleSort } from "@/components/sort-utils";
import { ResponsiveTable } from "@/components/responsive-table";
import { TablePagination } from "@/components/table-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useClinicsQuery,
  useOperationQuery,
  useOperationsQuery,
  useOperationsSummaryQuery,
  usePatientsQuery,
  usePatientQuery,
  useSchedulingPhysiciansQuery,
} from "@/lib/api-hooks";
import type { OperationDetailDto, OperationDocumentDto, OperationDto } from "@/lib/api-types";
import { apiErrorMessage } from "@/lib/api-error-message";
import { resolveViewerContentType } from "@/lib/image-mime";
import { ApiError, apiDelete, apiFetchBlob, apiGet, apiPatch, apiPost, apiPostFormData } from "@/lib/http";
import { canAdminEditCompletedOperation } from "@/lib/operation-admin-policy";
import {
  canCreateOperation,
  canEditOperationFees,
  canViewOperationSummaryMoney,
  showOperationMoneyColumns,
} from "@/lib/operation-money-policy";
import {
  canEditOperationStage1,
  canEditOperationStage2,
} from "@/lib/operation-stage-policy";
import { canDeleteOperation } from "@/lib/operation-delete-policy";
import { OperationWizardSteps, type OperationWizardStage } from "@/features/operations/operation-wizard-steps";
import { OperationDuplicateDialog } from "@/features/operations/operation-duplicate-dialog";
import {
  operationCanOpenInWorkspace,
  operationClinicalFormEditable,
  operationShowsBookedRowActions,
  operationStatusIsEditable,
  operationStatusIsDischarged,
  canMarkOperationCompleted,
} from "@/lib/operation-status-policy";
import { useDocumentPicker } from "@/components/use-document-picker";
import { OperationDocumentFileActions } from "@/components/operation-document-file-actions";
import { OperationPostSurgeryDocumentsSection } from "@/features/operations/operation-post-surgery-documents";
import { operationNeedsPipelineSkip, skippedPipelineStageKeys } from "@/lib/operation-pipeline";
import { canGenerateInvoice } from "@/lib/invoice-generate-policy";
import { resolvePatientListLabel, patientToPickListItem } from "@/lib/patient-display";
import { formatClinicianDisplayName } from "@/lib/employee-display";
import { physicianToPickListItem } from "@/lib/physician-display";
import { formatClinicName, localeForLanguage } from "@/lib/locale-display";
import { formatMoneyAmount } from "@/lib/money-display";
import { useClinicCurrencyResolver } from "@/lib/use-clinic-currency-resolver";
import { useOrgBaseCurrency } from "@/lib/use-org-base-currency";
import { columnFilterIncludes, cn } from "@/lib/utils";
import { useDebouncedPickListSearch } from "@/lib/pick-list-utils";
import { useAuthStore } from "@/stores/auth-store";
import { defaultMonthRange } from "@/stores/date-range-store";
import { useValidationIssuesDialog } from "@/hooks/use-validation-issues-dialog";
import {
  collectOperationCreateValidationIssues,
  isZeroCostWithoutContract,
} from "@/features/operations/operation-form-validation";
import { OperationContractZeroDialog } from "@/features/operations/operation-contract-zero-dialog";
import { GenerateInvoiceDialog } from "@/features/invoices/generate-invoice-dialog";
import { LinkedInvoicesSection } from "@/features/invoices/linked-invoices-section";
import { DatetimeLocalField } from "@/components/datetime-local-field";
import {
  filterFieldClassName,
  filterToolbarClassName,
  nativeSelectClassName,
} from "@/lib/form-control-styles";
import { OperationsSummaryBreakdown } from "@/features/operations/operations-summary-cards";
import { OperationsPeriodStats } from "@/features/operations/operations-period-stats";
import { PatientAcquisitionFields } from "@/components/patient-acquisition-fields";
import { emptyPatientAcquisitionFormValues, patientAcquisitionFormToBody } from "@/components/patient-acquisition-form";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

function toOperationIso(localDatetime: string): string {
  const d = new Date(localDatetime);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date or time");
  return d.toISOString();
}

function operationDetailToMedState(detail: OperationDetailDto): {
  medTab: MedTab;
  medications: PendingMedication[];
  hasExistingPrescription: boolean;
  existingAttachments: OperationDocumentDto[];
  existingPrescriptions: OperationDocumentDto[];
} {
  const existingAttachments = detail.documents.filter(
    (d) => isOperationClinicalDocumentKind(d.kind) && d.kind !== "PRESCRIPTION",
  );
  const existingPrescriptions = detail.documents.filter((d) => d.kind === "PRESCRIPTION");
  const hasExistingPrescription = existingPrescriptions.length > 0;
  const medications = detail.medications.map((m) => ({
    id: crypto.randomUUID(),
    drugName: m.drugName,
    dosage: m.dosage ?? "",
    frequency: m.frequency ?? "",
  }));
  if (detail.noMedications) {
    return {
      medTab: "none",
      medications: [],
      hasExistingPrescription: false,
      existingAttachments,
      existingPrescriptions: [],
    };
  }
  if (hasExistingPrescription) {
    return {
      medTab: "prescription",
      medications,
      hasExistingPrescription: true,
      existingAttachments,
      existingPrescriptions,
    };
  }
  if (medications.length > 0) {
    return {
      medTab: "manual",
      medications,
      hasExistingPrescription: false,
      existingAttachments,
      existingPrescriptions: [],
    };
  }
  return {
    medTab: "none",
    medications: [],
    hasExistingPrescription: false,
    existingAttachments,
    existingPrescriptions: [],
  };
}

export function OperationsPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const authUser = useAuthStore((s) => s.user);
  const canCreate = canCreateOperation(
    authUser?.role,
    authUser?.navTabKeys,
    authUser?.navTabAccessModes,
    authUser?.additionalRoles,
  );
  const canStage1 = canEditOperationStage1(authUser?.role, authUser?.additionalRoles);
  const canStage2 = canEditOperationStage2(authUser?.role, authUser?.additionalRoles);
  const moneyOverrides = authUser?.moneyVisibilityOverrides;
  const showSummaryMoney = canViewOperationSummaryMoney(authUser?.role, moneyOverrides);
  const canEditFees = canEditOperationFees(authUser?.role, moneyOverrides);
  const canCompleteOperation = canMarkOperationCompleted(authUser?.role);
  const showMoneyColumns = showOperationMoneyColumns(authUser?.role, moneyOverrides);
  const canAdminEditCompleted = canAdminEditCompletedOperation(authUser?.role);
  const canInvoice = canGenerateInvoice(authUser?.role);
  const canDeleteOps = canDeleteOperation(
    authUser?.role,
    authUser?.navTabKeys,
    authUser?.navTabAccessModes,
    authUser?.additionalRoles,
  );
  const isPhysician = authUser?.role === "physician";

  const initialRange = useMemo(() => defaultMonthRange(), []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [filterClinicId, setFilterClinicId] = useState("");
  /** "" | "contract" | "standard" */
  const [filterContract, setFilterContract] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState("operationDate");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  const opSummary = useOperationsSummaryQuery({
    from,
    to,
    clinicId: filterClinicId || undefined,
    isContract: filterContract || undefined,
  });

  const { data: opData, isPending, isError, error } = useOperationsQuery({
    from,
    to,
    page,
    pageSize,
    sortBy,
    sortOrder,
    clinicId: filterClinicId || undefined,
    isContract: filterContract || undefined,
  });

  const onSort = (column: string) => {
    const next = toggleSort(sortBy, sortOrder, column);
    setSortBy(next.sortBy);
    setSortOrder(next.sortOrder);
    setPage(1);
  };

  const rows = useMemo(() => opData?.items ?? [], [opData?.items]);
  const opTotal = opData?.total ?? 0;
  const opTotalPages = opData?.totalPages ?? 1;

  const { data: clinics = [] } = useClinicsQuery();
  const orgBaseCurrency = useOrgBaseCurrency();
  const resolveClinicCurrency = useClinicCurrencyResolver();
  const singleManagedClinic = clinics.length === 1 ? clinics[0]! : null;
  const clinicById = useMemo(() => {
    const m = new Map<string, { en: string; ar: string }>();
    for (const c of clinics) m.set(c.id, { en: c.nameEn, ar: c.nameAr });
    return m;
  }, [clinics]);

  const { data: patData } = usePatientsQuery({ page: 1, pageSize: 200 });
  const patients = useMemo(() => patData?.items ?? [], [patData?.items]);
  const patientLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of patients) m.set(p.id, `${p.mrn} — ${p.firstNameEn} ${p.lastNameEn}`);
    return m;
  }, [patients]);

  const [showCreatePanel, setShowCreatePanel] = useState(false);
  /** When set (e.g. from patient profile), patient cannot be changed in the create wizard. */
  const [lockedCreatePatientId, setLockedCreatePatientId] = useState<string | null>(null);
  const [clinicId, setClinicId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [clinicianId, setClinicianId] = useState("");
  const [operationDate, setOperationDate] = useState("");
  const [totalCost, setTotalCost] = useState("");
  const [downPayment, setDownPayment] = useState("");
  const [isContract, setIsContract] = useState(false);
  const [feeCurrency, setFeeCurrency] = useState<string>(orgBaseCurrency);
  const [comments, setComments] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [createOk, setCreateOk] = useState<string | null>(null);
  const [contractZeroDialogOpen, setContractZeroDialogOpen] = useState(false);
  const [contractZeroDialogIntent, setContractZeroDialogIntent] = useState<"create" | "edit">("create");
  const createValidation = useValidationIssuesDialog({ intent: "create" });
  const [docInvalidRowIds, setDocInvalidRowIds] = useState<Set<string>>(() => new Set());
  const [docRows, setDocRows] = useState<PendingDocumentRow[]>([]);
  const [medTab, setMedTab] = useState<MedTab>("none");
  const [medications, setMedications] = useState<PendingMedication[]>([]);
  const [prescriptionFiles, setPrescriptionFiles] = useState<File[]>([]);
  const [generatedPrescriptionFile, setGeneratedPrescriptionFile] = useState<File | null>(null);
  const [pinnedPhysicianItem, setPinnedPhysicianItem] = useState<PickListItem | null>(null);
  const [acquisition, setAcquisition] = useState(emptyPatientAcquisitionFormValues);
  const [createWizardStage, setCreateWizardStage] = useState<OperationWizardStage>(1);
  const [editWizardStage, setEditWizardStage] = useState<OperationWizardStage>(1);
  const [stage1BlockedMsg, setStage1BlockedMsg] = useState<string | null>(null);
  const [duplicateDialogOpen, setDuplicateDialogOpen] = useState(false);
  const [duplicateOps, setDuplicateOps] = useState<OperationDto[]>([]);
  const [duplicateChecking, setDuplicateChecking] = useState(false);

  const bookPatientPickSearch = useDebouncedPickListSearch();
  const bookDoctorPickSearch = useDebouncedPickListSearch();

  const schedulingClinicId = clinicId || singleManagedClinic?.id || "";

  const { data: bookPatData, isPending: bookPatientsPending } = usePatientsQuery({
    search: bookPatientPickSearch.debounced.trim() || undefined,
    page: 1,
    pageSize: 100,
    enabled: showCreatePanel,
  });
  const bookPatients = useMemo(() => bookPatData?.items ?? [], [bookPatData?.items]);
  const selectedPatient = useMemo(
    () => bookPatients.find((p) => p.id === patientId) ?? patients.find((p) => p.id === patientId),
    [bookPatients, patients, patientId],
  );
  const effectiveSchedulingClinicId = schedulingClinicId || selectedPatient?.homeBranchId || "";
  const { data: physicians = [], isFetching: physiciansFetching } = useSchedulingPhysiciansQuery({
    clinicId: effectiveSchedulingClinicId || undefined,
    search: bookDoctorPickSearch.debounced.trim() || undefined,
    enabled: showCreatePanel,
  });

  const bookPatientItems: PickListItem[] = useMemo(
    () => bookPatients.map((p) => patientToPickListItem(p)),
    [bookPatients],
  );

  const physicianItems: PickListItem[] = useMemo(
    () => physicians.map((d) => physicianToPickListItem(d, i18n.language)),
    [physicians, i18n.language],
  );

  const createPatientMissingFromList = Boolean(
    patientId && !bookPatientItems.some((p) => p.value === patientId),
  );
  const { data: createPatientDetail } = usePatientQuery(
    showCreatePanel && createPatientMissingFromList ? patientId : undefined,
  );
  const bookPatientSelectedItem = useMemo((): PickListItem | null => {
    if (!patientId) return null;
    const fromList = bookPatientItems.find((p) => p.value === patientId);
    if (fromList) return fromList;
    if (selectedPatient) return patientToPickListItem(selectedPatient);
    if (createPatientDetail) return patientToPickListItem(createPatientDetail);
    return null;
  }, [patientId, bookPatientItems, selectedPatient, createPatientDetail]);

  const selectedPhysician = useMemo(
    () => physicians.find((d) => d.userId === clinicianId),
    [physicians, clinicianId],
  );
  const bookPhysicianSelectedItem = useMemo((): PickListItem | null => {
    if (!clinicianId) return null;
    if (pinnedPhysicianItem?.value === clinicianId) return pinnedPhysicianItem;
    const fromList = physicianItems.find((d) => d.value === clinicianId);
    if (fromList) return fromList;
    if (selectedPhysician) {
      return physicianToPickListItem(selectedPhysician, i18n.language);
    }
    return null;
  }, [clinicianId, pinnedPhysicianItem, physicianItems, selectedPhysician, i18n.language]);
  const selectedClinic = useMemo(() => {
    const id = schedulingClinicId || selectedPatient?.homeBranchId || clinics[0]?.id;
    return clinics.find((c) => c.id === id) ?? clinics[0];
  }, [schedulingClinicId, selectedPatient?.homeBranchId, clinics]);
  const createCurrency = resolveClinicCurrency(selectedClinic?.id);

  useSyncOnChange([showCreatePanel, createCurrency], () => {
    if (showCreatePanel) setFeeCurrency(createCurrency);
  });

  const prescriptionContext = useMemo(
    () => ({
      clinicId: selectedClinic?.id ?? (schedulingClinicId || selectedPatient?.homeBranchId || ""),
      clinicName: selectedClinic ? formatClinicName(selectedClinic, i18n.language) : "—",
      patientName: selectedPatient
        ? `${selectedPatient.firstNameEn} ${selectedPatient.lastNameEn}`.trim()
        : "—",
      patientMrn: selectedPatient?.mrn,
      physicianName: selectedPhysician
        ? physicianToPickListItem(selectedPhysician, i18n.language).label
        : authUser?.displayName ?? null,
    }),
    [selectedClinic, schedulingClinicId, selectedPatient, selectedPhysician, authUser?.displayName, i18n.language],
  );

  const resetCreateForm = (opts?: { keepLockedPatient?: boolean }) => {
    if (!opts?.keepLockedPatient) {
      setLockedCreatePatientId(null);
      setPatientId("");
    }
    bookPatientPickSearch.resetSearch();
    setClinicianId("");
    setPinnedPhysicianItem(null);
    bookDoctorPickSearch.resetSearch();
    setOperationDate("");
    setTotalCost("");
    setDownPayment("");
    setIsContract(false);
    setFeeCurrency(createCurrency);
    setComments("");
    setDocRows([]);
    setDocInvalidRowIds(new Set());
    createValidation.clear();
    const medReset = resetMedicationsPrescriptionDraft();
    setMedTab(medReset.medTab);
    setMedications(medReset.medications);
    setPrescriptionFiles(medReset.prescriptionFiles);
    setGeneratedPrescriptionFile(medReset.generatedPrescriptionFile);
    setAcquisition(emptyPatientAcquisitionFormValues());
    setCreateWizardStage(1);
    setStage1BlockedMsg(null);
    setDuplicateDialogOpen(false);
    setDuplicateOps([]);
  };

  // Patient profile → New operation: /operations?new=1&patientId=…
  useEffect(() => {
    if (searchParams.get("new") !== "1" || !canCreate) return;
    const pid = (searchParams.get("patientId") ?? "").trim();
    resetCreateForm();
    setShowCreatePanel(true);
    if (pid) {
      setLockedCreatePatientId(pid);
      setPatientId(pid);
    }
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, canCreate]);

  const [efPatient, setEfPatient] = useState("");
  const [efDoctor, setEfDoctor] = useState("");
  const [efDate, setEfDate] = useState("");
  const [efTotal, setEfTotal] = useState("");
  const [efDown, setEfDown] = useState("");
  const [efStatus, setEfStatus] = useState("");
  const [completeConfirmOp, setCompleteConfirmOp] = useState<OperationDto | null>(null);
  const [completeCollectionAmount, setCompleteCollectionAmount] = useState("");
  const [completeFormErr, setCompleteFormErr] = useState<string | null>(null);
  const [completePromptOp, setCompletePromptOp] = useState<OperationDto | null>(null);
  const [cancelConfirmOp, setCancelConfirmOp] = useState<OperationDto | null>(null);
  const [deleteConfirmOp, setDeleteConfirmOp] = useState<OperationDto | null>(null);
  const [editCompleteConfirmOpen, setEditCompleteConfirmOpen] = useState(false);
  const [editInvoiceOpen, setEditInvoiceOpen] = useState(false);
  const [invoiceOperation, setInvoiceOperation] = useState<OperationDto | null>(null);
  const [pendingCompleteAfterSave, setPendingCompleteAfterSave] = useState(false);
  const [editOp, setEditOp] = useState<OperationDto | null>(null);
  const [editPatientId, setEditPatientId] = useState("");
  const [editClinicianId, setEditClinicianId] = useState("");
  const [editOperationDate, setEditOperationDate] = useState("");
  const [editTotalCost, setEditTotalCost] = useState("");
  const [editDownPayment, setEditDownPayment] = useState("");
  const [editIsContract, setEditIsContract] = useState(false);
  const [editFeeCurrency, setEditFeeCurrency] = useState<string>(orgBaseCurrency);
  const [editComments, setEditComments] = useState("");
  const [editClinicId, setEditClinicId] = useState("");
  const [editFormErr, setEditFormErr] = useState<string | null>(null);
  const [editDocRows, setEditDocRows] = useState<PendingDocumentRow[]>([]);
  const [editDocInvalidRowIds, setEditDocInvalidRowIds] = useState<Set<string>>(() => new Set());
  const [editMedTab, setEditMedTab] = useState<MedTab>("none");
  const [editMedications, setEditMedications] = useState<PendingMedication[]>([]);
  const [editPrescriptionFiles, setEditPrescriptionFiles] = useState<File[]>([]);
  const [editGeneratedPrescriptionFile, setEditGeneratedPrescriptionFile] = useState<File | null>(null);
  const [rxDocToDelete, setRxDocToDelete] = useState<OperationDocumentDto | null>(null);
  const [rxViewer, setRxViewer] = useState<{
    doc: OperationDocumentDto;
    url: string;
    contentType: string;
  } | null>(null);
  const rxViewerUrlRef = useRef<string | null>(null);
  const pickDocuments = useDocumentPicker();
  const [editExistingAttachments, setEditExistingAttachments] = useState<OperationDocumentDto[]>([]);
  const [editDetailLoadedId, setEditDetailLoadedId] = useState<string | null>(null);
  const editValidation = useValidationIssuesDialog({ intent: "save" });
  const editPatientPickSearch = useDebouncedPickListSearch();
  const editDoctorPickSearch = useDebouncedPickListSearch();

  const resetEditClinicalForm = () => {
    setEditDocRows([]);
    setEditDocInvalidRowIds(new Set());
    setEditExistingAttachments([]);
    setEditDetailLoadedId(null);
    setRxDocToDelete(null);
    if (rxViewerUrlRef.current) {
      URL.revokeObjectURL(rxViewerUrlRef.current);
      rxViewerUrlRef.current = null;
    }
    setRxViewer(null);
    editValidation.clear();
    const medReset = resetMedicationsPrescriptionDraft();
    setEditMedTab(medReset.medTab);
    setEditMedications(medReset.medications);
    setEditPrescriptionFiles(medReset.prescriptionFiles);
    setEditGeneratedPrescriptionFile(medReset.generatedPrescriptionFile);
  };

  const closeEditDialog = () => {
    setEditOp(null);
    resetEditClinicalForm();
    setEditFormErr(null);
  };

  const closeInvoiceDialog = () => {
    setEditInvoiceOpen(false);
    setInvoiceOperation(null);
  };

  const openOperationInvoice = (o: OperationDto) => {
    if (!canInvoice) return;
    setInvoiceOperation(o);
    setEditInvoiceOpen(true);
  };

  const canEditOperationForm = (o: OperationDto) =>
    operationClinicalFormEditable(o.status ?? "BOOKED", canAdminEditCompleted);

  const canOpenOperation = (o: OperationDto) => operationCanOpenInWorkspace(o.status ?? "BOOKED");

  const openEdit = (o: OperationDto) => {
    resetEditClinicalForm();
    setEditOp(o);
    setEditPatientId(o.patientId);
    setEditClinicianId(o.clinicianId);
    setEditClinicId(o.clinicId);
    const d = new Date(o.operationDate);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setEditOperationDate(local);
    setEditTotalCost(String(o.totalCost));
    setEditDownPayment(String(o.downPayment));
    setEditIsContract(Boolean(o.isContract));
    setEditFeeCurrency(o.feeCurrency ?? resolveClinicCurrency(o.clinicId));
    setEditComments(o.comments ?? "");
    setEditFormErr(null);
    editPatientPickSearch.resetSearch();
    editDoctorPickSearch.resetSearch();
    setEditWizardStage(canStage1 ? 1 : 2);
    setStage1BlockedMsg(null);
  };

  const editIsScheduled = editOp != null && operationStatusIsEditable(editOp.status ?? "BOOKED");
  const editIsDischarged = editOp != null && operationStatusIsDischarged(editOp.status ?? "BOOKED");
  const editFormLocked = editOp != null && !canEditOperationForm(editOp);
  const editNeedsDetail = editOp != null && (editIsScheduled || editIsDischarged);
  const { data: editOpDetail, isPending: editOpDetailPending } = useOperationQuery(
    editNeedsDetail ? editOp?.id : undefined,
  );
  const editExistingPrescriptions = useMemo(
    () => (editOpDetail?.documents ?? []).filter((d) => d.kind === "PRESCRIPTION"),
    [editOpDetail],
  );
  const editHadExistingPrescription = editExistingPrescriptions.length > 0;
  const editClinicDefaultCurrency = resolveClinicCurrency(editClinicId || editOp?.clinicId);

  const invalidateEditOperation = () => {
    if (!editOp?.id) return;
    void qc.invalidateQueries({ queryKey: ["operation", editOp.id] });
    void qc.invalidateQueries({ queryKey: ["operations"] });
  };

  const closeRxViewer = () => {
    if (rxViewerUrlRef.current) {
      URL.revokeObjectURL(rxViewerUrlRef.current);
      rxViewerUrlRef.current = null;
    }
    setRxViewer(null);
  };

  const openRxDocument = async (doc: OperationDocumentDto) => {
    if (!editOp?.id) return;
    try {
      const { blob, contentType } = await apiFetchBlob(`/api/v1/operations/${editOp.id}/documents/${doc.id}/file`);
      const url = URL.createObjectURL(blob);
      if (rxViewerUrlRef.current) URL.revokeObjectURL(rxViewerUrlRef.current);
      rxViewerUrlRef.current = url;
      setRxViewer({
        doc,
        url,
        contentType: resolveViewerContentType(contentType, doc.originalFileName, doc.mimeType),
      });
    } catch (e: unknown) {
      toast.error(apiErrorMessage(e));
    }
  };

  const uploadEditPrescriptionMutation = useMutation({
    mutationFn: async ({ files, replaceDocumentId }: { files: File[]; replaceDocumentId?: string }) => {
      if (!editOp?.id) throw new Error("No operation");
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("kind", "PRESCRIPTION");
        if (replaceDocumentId) fd.append("replaceDocumentId", replaceDocumentId);
        await apiPostFormData(`/api/v1/operations/${editOp.id}/documents`, fd);
      }
    },
    onSuccess: (_data, variables) => {
      setEditMedTab("prescription");
      toast.success(
        variables.replaceDocumentId
          ? t("encounters.docReplaced", "Document replaced")
          : variables.files.length === 1
            ? t("encounters.docUploaded")
            : t("encounters.docsUploaded", "{{count}} documents uploaded.", { count: variables.files.length }),
      );
      invalidateEditOperation();
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const deleteOperationMut = useMutation({
    mutationFn: (id: string) => apiDelete<{ ok: true; id: string }>(`/api/v1/operations/${id}`),
    onSuccess: async () => {
      setDeleteConfirmOp(null);
      toast.success(t("operations.deletedToast", "Operation deleted."));
      await qc.invalidateQueries({ queryKey: ["operations"] });
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const removeEditPrescriptionMutation = useMutation({
    mutationFn: (docId: string) => {
      if (!editOp?.id) throw new Error("No operation");
      return apiDelete(`/api/v1/operations/${editOp.id}/documents/${docId}`);
    },
    onSuccess: () => {
      setRxDocToDelete(null);
      toast.success(t("encounters.docDeleted", "Document deleted."));
      invalidateEditOperation();
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  useSyncOnChange([editIsScheduled, editOpDetail, editDetailLoadedId, editClinicDefaultCurrency], () => {
    if (!editIsScheduled || !editOpDetail || editDetailLoadedId === editOpDetail.id) return;
    const medState = operationDetailToMedState(editOpDetail);
    setEditMedTab(medState.medTab);
    setEditMedications(medState.medications);
    setEditExistingAttachments(medState.existingAttachments);
    setEditPrescriptionFiles([]);
    setEditGeneratedPrescriptionFile(null);
    setEditFeeCurrency(editOpDetail.feeCurrency ?? editClinicDefaultCurrency);
    setEditDetailLoadedId(editOpDetail.id);
  });

  const { data: editPhysicians = [], isFetching: editPhysiciansFetching } = useSchedulingPhysiciansQuery({
    clinicId: editClinicId || editOp?.clinicId || undefined,
    search: editDoctorPickSearch.debounced.trim() || undefined,
    enabled: editOp != null,
  });
  const { data: editPatData, isPending: editPatientsPending } = usePatientsQuery({
    search: editPatientPickSearch.debounced.trim() || undefined,
    page: 1,
    pageSize: 100,
    enabled: editOp != null,
  });
  const editPatients = useMemo(() => editPatData?.items ?? [], [editPatData?.items]);
  const { data: editPatientDetail } = usePatientQuery(editOp ? editPatientId : undefined);
  const editPatientItems: PickListItem[] = useMemo(
    () => editPatients.map((p) => patientToPickListItem(p)),
    [editPatients]
  );
  const editPhysicianItems: PickListItem[] = useMemo(
    () => editPhysicians.map((d) => physicianToPickListItem(d, i18n.language)),
    [editPhysicians, i18n.language],
  );
  const editPatientSelectedItem = useMemo((): PickListItem | null => {
    if (!editPatientId) return null;
    const fromList = editPatientItems.find((p) => p.value === editPatientId);
    if (fromList) return fromList;
    if (editPatientDetail) return patientToPickListItem(editPatientDetail);
    if (editOp) {
      const resolved = resolvePatientListLabel({
        patientId: editOp.patientId,
        patientMrn: editOp.patientMrn,
        patientName: editOp.patientName,
      });
      if (!resolved.isIdFallback) return { value: editPatientId, label: resolved.text };
    }
    return null;
  }, [editPatientId, editPatientItems, editPatientDetail, editOp]);
  const editOpClinicianName = editOp?.clinicianName;
  const editPhysicianSelectedItem = useMemo((): PickListItem | null => {
    if (!editClinicianId) return null;
    const fromList = editPhysicianItems.find((d) => d.value === editClinicianId);
    if (fromList) return fromList;
    if (editOpClinicianName) return { value: editClinicianId, label: editOpClinicianName };
    return null;
  }, [editClinicianId, editPhysicianItems, editOpClinicianName]);

  const editSelectedClinic = useMemo(
    () => clinics.find((c) => c.id === (editClinicId || editOp?.clinicId)),
    [clinics, editClinicId, editOp?.clinicId],
  );
  const editOpClinicId = editOp?.clinicId;
  const editOpPatientMrn = editOp?.patientMrn;
  const editPrescriptionContext = useMemo(
    () => ({
      clinicId: editClinicId || editOpClinicId || "",
      clinicName: editSelectedClinic ? formatClinicName(editSelectedClinic, i18n.language) : "—",
      patientName: editPatientSelectedItem?.label ?? "—",
      patientMrn: editOpDetail?.patientMrn ?? editOpPatientMrn,
      physicianName: editPhysicianSelectedItem?.label ?? null,
    }),
    [
      editSelectedClinic,
      editClinicId,
      editOpClinicId,
      editPatientSelectedItem,
      editOpDetail?.patientMrn,
      editOpPatientMrn,
      editPhysicianSelectedItem,
      i18n.language,
    ],
  );

  useSyncOnChange([singleManagedClinic?.id, isPhysician], () => {
    if (singleManagedClinic) {
      setClinicId(singleManagedClinic.id);
      // Physicians may perform procedures across branches; do not narrow the list to one clinic.
      if (!isPhysician) setFilterClinicId(singleManagedClinic.id);
    }
  });

  const filteredRows = useMemo(() => {
    const loc = localeForLanguage(i18n.language);
    return rows.filter((o) => {
      if (efPatient.trim()) {
        const pText = resolvePatientListLabel({
          patientId: o.patientId,
          patientMrn: o.patientMrn,
          patientName: o.patientName,
          registryLabel: patientLabel.get(o.patientId),
        }).text;
        if (!columnFilterIncludes(pText, efPatient)) return false;
      }
      if (efDoctor.trim() && !columnFilterIncludes(o.clinicianName ?? o.clinicianId, efDoctor)) return false;
      if (efDate.trim()) {
        const ds = new Date(o.operationDate).toLocaleString(loc);
        if (!columnFilterIncludes(ds, efDate) && !columnFilterIncludes(o.operationDate, efDate)) return false;
      }
      if (showMoneyColumns && efTotal.trim() && !columnFilterIncludes(String(o.totalCost), efTotal)) return false;
      if (showMoneyColumns && efDown.trim() && !columnFilterIncludes(String(o.downPayment), efDown)) return false;
      if (efStatus.trim() && !columnFilterIncludes(o.status, efStatus)) return false;
      return true;
    });
  }, [rows, efPatient, efDoctor, efDate, efTotal, efDown, efStatus, i18n.language, patientLabel, showMoneyColumns]);

  const openCompleteDialog = (o: OperationDto) => {
    const balance = Math.max(0, o.balanceDue ?? o.totalCost - (o.paidAmount ?? o.downPayment));
    setCompleteConfirmOp(o);
    setCompleteCollectionAmount(balance > 0.001 ? String(balance) : "");
    setCompleteFormErr(null);
  };

  const collectEditValidation = () => {
    if (!editOp) return { issues: [] as string[], invalidDocRowIds: new Set<string>() };
    if (editIsScheduled) {
      if (!canStage1) {
        // Call center / stage-2-only: validate clinical prep, not booking fields.
        return collectOperationCreateValidationIssues(
          {
            patientId: editOp.patientId,
            clinicianId: editOp.clinicianId,
            operationDate: editOp.operationDate,
            totalCost: "",
            downPayment: "",
            feesOptional: true,
            isContract: true,
            docRows: editDocRows,
            reservedDocCategories: reservedOperationDocumentCategories(editExistingAttachments, t),
            medTab: editMedTab,
            prescriptionFiles: editPrescriptionFiles,
            generatedPrescriptionFile: editGeneratedPrescriptionFile,
            hasExistingPrescription: editHadExistingPrescription,
            acquisition: emptyPatientAcquisitionFormValues(),
            requireAcquisition: false,
          },
          t,
        );
      }
      return collectOperationCreateValidationIssues(
        {
          patientId: editPatientId,
          clinicianId: editClinicianId,
          operationDate: editOperationDate,
          totalCost: editTotalCost,
          downPayment: editDownPayment,
          feesOptional: !canEditFees,
          isContract: editIsContract,
          docRows: editDocRows,
          reservedDocCategories: reservedOperationDocumentCategories(editExistingAttachments, t),
          medTab: editMedTab,
          prescriptionFiles: editPrescriptionFiles,
          generatedPrescriptionFile: editGeneratedPrescriptionFile,
          hasExistingPrescription: editHadExistingPrescription,
          acquisition: emptyPatientAcquisitionFormValues(),
          requireAcquisition: false,
        },
        t,
      );
    }
    const issues: string[] = [];
    if (!canStage1) {
      return { issues, invalidDocRowIds: new Set<string>() };
    }
    if (!editPatientId.trim()) issues.push(t("operations.validationPatient", "Select a patient."));
    if (!editClinicianId.trim()) issues.push(t("operations.validationDoctor", "Select a performing doctor."));
    if (!editOperationDate.trim()) issues.push(t("operations.validationDate", "Enter the operation date."));
    if (canEditFees && !editTotalCost.trim()) {
      issues.push(
        t(
          "operations.errorTotalRequired",
          "Enter the total cost or check if the operation is contract.",
        ),
      );
    } else if (canEditFees && Number.isNaN(Number.parseFloat(editTotalCost))) {
      issues.push(t("operations.validationTotalCost", "Enter a valid total cost."));
    } else if (

      canEditFees &&
      isZeroCostWithoutContract({
        totalCost: editTotalCost,
        isContract: editIsContract,
        feesOptional: !canEditFees,
      })
    ) {
      issues.push(
        t(
          "operations.errorContractRequiredForZero",
          "Enter the total cost or check if the operation is contract.",
        ),
      );
    }
    return { issues, invalidDocRowIds: new Set<string>() };
  };

  const saveEditOperation = async (opts?: { forceContract?: boolean }): Promise<OperationDto> => {
    if (!editOp) throw new Error("No operation selected");
    const contractFlag = Boolean(opts?.forceContract || editIsContract);
    const stage2Only = !canStage1;
    const op = await apiPatch<OperationDto>(
      `/api/v1/operations/${editOp.id}`,
      stage2Only
        ? {
            comments: editComments.trim() || undefined,
            ...(editIsScheduled ? { noMedications: editMedTab === "none" } : {}),
          }
        : {
            patientId: editPatientId,
            clinicianId: editClinicianId,
            operationDate: toOperationIso(editOperationDate),
            ...(canEditFees
              ? {
                  totalCost: Number.parseFloat(editTotalCost),
                  downPayment: editDownPayment.trim() ? Number.parseFloat(editDownPayment) : 0,
                  feeCurrency: editFeeCurrency,
                  isContract: contractFlag,
                }
              : {}),
            comments: editComments.trim() || undefined,
            clinicId: editClinicId || undefined,
            ...(editIsScheduled ? { noMedications: editMedTab === "none" } : {}),
          },
    );

    if (!editIsScheduled) return op;

    // Keep saved Rx docs unless the user chose "no medications" or manual-only (no generated Rx).
    const clearPrescription =
      editMedTab === "none" || (editMedTab === "manual" && !editGeneratedPrescriptionFile);

    await apiPost(`/api/v1/operations/${editOp.id}/reset-clinical`, {
      clearPrescription,
    });

    for (const row of editDocRows) {
      if (!row.category) continue;
      const description = pendingDocumentDescription(row, t, operationDocumentCategoryLabel);
      for (const file of row.files) {
        const fd = new FormData();
        appendOperationDocumentFormData(fd, {
          file,
          category: row.category as OperationDocumentCategory,
          description,
          phase: "pre",
        });
        await apiPostFormData(`/api/v1/operations/${editOp.id}/documents`, fd);
      }
    }

    if (editMedTab !== "none") {
      for (const m of editMedications) {
        await apiPost(`/api/v1/operations/${editOp.id}/medications`, {
          drugName: m.drugName,
          dosage: m.dosage.trim() || undefined,
          frequency: m.frequency.trim() || undefined,
        });
      }
      const pendingRx =
        editMedTab === "prescription"
          ? [
              ...editPrescriptionFiles,
              ...(editGeneratedPrescriptionFile ? [editGeneratedPrescriptionFile] : []),
            ]
          : editGeneratedPrescriptionFile
            ? [editGeneratedPrescriptionFile]
            : [];
      for (const rxFile of pendingRx) {
        const fd = new FormData();
        fd.append("file", rxFile);
        fd.append("kind", "PRESCRIPTION");
        await apiPostFormData(`/api/v1/operations/${editOp.id}/documents`, fd);
      }
    }

    return op;
  };

  const completeCurrency = completeConfirmOp?.feeCurrency ?? resolveClinicCurrency(completeConfirmOp?.clinicId);
  const completeBalance = completeConfirmOp
    ? Math.max(0, completeConfirmOp.balanceDue ?? completeConfirmOp.totalCost - (completeConfirmOp.paidAmount ?? completeConfirmOp.downPayment))
    : 0;
  const completeCollectionN = Number.parseFloat(completeCollectionAmount || "0");
  const completeCollectionValid =
    canEditFees &&
    (completeBalance <= 0.001 ||
      (Number.isFinite(completeCollectionN) &&
        completeCollectionN > 0 &&
        Math.abs(completeCollectionN - completeBalance) < 0.001));

  const statusMut = useMutation({
    mutationFn: ({
      id,
      status,
      collectionAmount,
      allowPipelineSkip,
    }: {
      id: string;
      status: "COMPLETED" | "CANCELLED";
      collectionAmount?: number;
      allowPipelineSkip?: boolean;
    }) =>
      apiPatch<OperationDto>(`/api/v1/operations/${id}/status`, {
        status,
        ...(collectionAmount !== undefined ? { collectionAmount } : {}),
        ...(allowPipelineSkip ? { allowPipelineSkip: true } : {}),
      }),
    onSuccess: (_data, variables) => {
      setCompleteConfirmOp(null);
      setCompleteCollectionAmount("");
      setCompleteFormErr(null);
      setCompletePromptOp(null);
      setCancelConfirmOp(null);
      if (editOp?.id === variables.id) closeEditDialog();
      void qc.invalidateQueries({ queryKey: ["operations"] });
      void qc.invalidateQueries({ queryKey: ["revenue"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
    },
    onError: (e: unknown) => {
      if (e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body) {
        setCompleteFormErr(String((e.body as { message?: unknown }).message));
      } else setCompleteFormErr(e instanceof Error ? e.message : String(e));
    },
  });

  const editMut = useMutation({
    mutationFn: (opts?: { forceContract?: boolean }) => saveEditOperation(opts),
    onSuccess: (saved) => {
      setEditFormErr(null);
      void qc.invalidateQueries({ queryKey: ["operations"] });
      void qc.invalidateQueries({ queryKey: ["operation"] });
      void qc.invalidateQueries({ queryKey: ["revenue"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
      if (pendingCompleteAfterSave) {
        setPendingCompleteAfterSave(false);
        closeEditDialog();
        openCompleteDialog(saved);
        return;
      }
      closeEditDialog();
    },
    onError: (e: unknown) => {
      setPendingCompleteAfterSave(false);
      editValidation.showError(e);
      if (e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body) {
        setEditFormErr(String((e.body as { message?: unknown }).message));
      } else setEditFormErr(e instanceof Error ? e.message : String(e));
    },
  });

  const showEditValidationIssues = (issues: string[], invalidDocRowIds = new Set<string>()) => {
    setEditDocInvalidRowIds(invalidDocRowIds);
    editValidation.showIssues(issues);
  };

  const handleEditClick = () => {
    if (!editOp) return;
    const validation = collectEditValidation();
    const zeroWithoutContract = isZeroCostWithoutContract({
      totalCost: editTotalCost,
      isContract: editIsContract,
      feesOptional: !canEditFees,
    });
    const zeroContractGateMsg = t(
      "operations.errorContractRequiredForZero",
      "Enter the total cost or check if the operation is contract.",
    );
    const otherIssues = zeroWithoutContract
      ? validation.issues.filter((issue) => issue !== zeroContractGateMsg)
      : validation.issues;
    if (otherIssues.length > 0) {
      showEditValidationIssues(otherIssues, validation.invalidDocRowIds);
      return;
    }
    if (zeroWithoutContract) {
      setContractZeroDialogIntent("edit");
      setContractZeroDialogOpen(true);
      return;
    }
    setEditDocInvalidRowIds(new Set());
    editValidation.clear();
    setEditFormErr(null);
    editMut.mutate({});
  };

  const handleEditCompleteClick = () => {
    if (!editOp || !editIsScheduled || !canCompleteOperation) return;
    const validation = collectEditValidation();
    if (validation.issues.length > 0) {
      showEditValidationIssues(validation.issues, validation.invalidDocRowIds);
      return;
    }
    setEditDocInvalidRowIds(new Set());
    editValidation.clear();
    setEditFormErr(null);
    setEditCompleteConfirmOpen(true);
  };

  const handleConfirmEditComplete = () => {
    setEditCompleteConfirmOpen(false);
    setPendingCompleteAfterSave(true);
    editMut.mutate({});
  };

  const operationSummaryDetails = (o: OperationDto, currency: string) => (
    <dl className="space-y-2">
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("operations.patient", "Patient")}
        </dt>
        <dd className="font-medium">
          {resolvePatientListLabel({
            patientId: o.patientId,
            patientMrn: o.patientMrn,
            patientName: o.patientName,
            registryLabel: patientLabel.get(o.patientId),
          }).text}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("operations.operationDate", "Operation date")}
        </dt>
        <dd className="ltr-nums">
          {new Date(o.operationDate).toLocaleString(localeForLanguage(i18n.language))}
        </dd>
      </div>
      {o.financialsVisible ? (
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("operations.totalCost", "Total cost ({{currency}})", { currency })}
          </dt>
          <dd className="ltr-nums font-medium">{money(o.totalCost, currency)}</dd>
        </div>
      ) : null}
    </dl>
  );

  const showCreateValidationIssues = (issues: string[], invalidDocRowIds = new Set<string>()) => {
    setDocInvalidRowIds(invalidDocRowIds);
    createValidation.showIssues(issues);
  };

  const createMut = useMutation({
    mutationFn: async (opts?: { forceContract?: boolean }) => {
      const contractFlag = Boolean(opts?.forceContract || isContract);
      const op = await apiPost<OperationDto>("/api/v1/operations", {
        patientId,
        clinicianId,
        operationDate: toOperationIso(operationDate),
        totalCost: canEditFees && totalCost.trim() ? Number.parseFloat(totalCost) : 0,
        downPayment: canEditFees && downPayment.trim() ? Number.parseFloat(downPayment) : 0,
        isContract: canEditFees ? contractFlag : false,
        comments: comments.trim() || undefined,
        clinicId: schedulingClinicId || undefined,
        noMedications: medTab === "none",
        feeCurrency,
        ...patientAcquisitionFormToBody(acquisition),
      });

      for (const row of docRows) {
        if (!row.category) continue;
        const description = pendingDocumentDescription(row, t, operationDocumentCategoryLabel);
        for (const file of row.files) {
          const fd = new FormData();
          appendOperationDocumentFormData(fd, {
            file,
            category: row.category as OperationDocumentCategory,
            description,
            phase: "pre",
          });
          await apiPostFormData(`/api/v1/operations/${op.id}/documents`, fd);
        }
      }

      if (medTab !== "none") {
        for (const m of medications) {
          await apiPost(`/api/v1/operations/${op.id}/medications`, {
            drugName: m.drugName,
            dosage: m.dosage.trim() || undefined,
            frequency: m.frequency.trim() || undefined,
          });
        }
        const pendingRx =
          medTab === "prescription"
            ? [...prescriptionFiles, ...(generatedPrescriptionFile ? [generatedPrescriptionFile] : [])]
            : generatedPrescriptionFile
              ? [generatedPrescriptionFile]
              : [];
        for (const rxFile of pendingRx) {
          const fd = new FormData();
          fd.append("file", rxFile);
          fd.append("kind", "PRESCRIPTION");
          await apiPostFormData(`/api/v1/operations/${op.id}/documents`, fd);
        }
      }

      return op;
    },
    onSuccess: () => {
      setFormErr(null);
      setCreateOk(null);
      setShowCreatePanel(false);
      toast.success(t("operations.created", "Operation scheduled."));
      void qc.invalidateQueries({ queryKey: ["operations"] });
      resetCreateForm();
    },
    onError: (e: unknown) => {
      setCreateOk(null);
      createValidation.showError(e);
    },
  });

  const proceedCreateAfterValidation = (opts?: { forceContract?: boolean; skipDuplicateCheck?: boolean }) => {
    const zeroWithoutContract = isZeroCostWithoutContract({
      totalCost,
      isContract: opts?.forceContract ? true : isContract,
      feesOptional: !canEditFees,
    });
    if (zeroWithoutContract && !opts?.forceContract) {
      setContractZeroDialogIntent("create");
      setContractZeroDialogOpen(true);
      return;
    }
    setFormErr(null);
    setDocInvalidRowIds(new Set());
    if (opts?.skipDuplicateCheck) {
      createMut.mutate({ forceContract: opts?.forceContract });
      return;
    }
    void (async () => {
      setDuplicateChecking(true);
      try {
        const q = new URLSearchParams({
          patientId,
          clinicianId,
          operationDate: toOperationIso(operationDate),
        });
        const found = await apiGet<OperationDto[]>(`/api/v1/operations/same-day-duplicates?${q.toString()}`);
        if (found.length > 0) {
          setDuplicateOps(found);
          setDuplicateDialogOpen(true);
          return;
        }
        createMut.mutate({ forceContract: opts?.forceContract });
      } catch (e: unknown) {
        createValidation.showError(e);
      } finally {
        setDuplicateChecking(false);
      }
    })();
  };

  const handleCreateClick = () => {
    if (!canStage1) {
      setStage1BlockedMsg(
        t(
          "operations.stage1Restricted",
          "Only a group supervisor or doctor assistant can fill booking details (patient, doctor, date, and cost). Call center can complete clinical prep on an existing operation.",
        ),
      );
      return;
    }
    const validation = collectOperationCreateValidationIssues(
      {
        patientId,
        clinicianId,
        operationDate,
        totalCost,
        downPayment,
        docRows,
        medTab,
        prescriptionFiles,
        generatedPrescriptionFile,
        feesOptional: !canEditFees,
        isContract,
        acquisition,
        requireAcquisition: Boolean(authUser?.operationAcquisitionRequired),
      },
      t,
    );
    const zeroWithoutContract = isZeroCostWithoutContract({
      totalCost,
      isContract,
      feesOptional: !canEditFees,
    });
    const zeroContractGateMsg = t(
      "operations.errorContractRequiredForZero",
      "Enter the total cost or check if the operation is contract.",
    );
    const otherIssues = zeroWithoutContract
      ? validation.issues.filter((issue) => issue !== zeroContractGateMsg)
      : validation.issues;
    if (otherIssues.length > 0) {
      // Prefer jumping to the stage that owns the first failing field.
      const stage1Hints = [
        t("operations.validationPatient", "Select a patient."),
        t("operations.validationDoctor", "Select a performing doctor."),
        t("operations.validationDate", "Enter the operation date."),
        t("operations.validationTotalCost", "Enter a valid total cost."),
        zeroContractGateMsg,
      ];
      if (otherIssues.some((issue) => stage1Hints.includes(issue))) {
        setCreateWizardStage(1);
      } else {
        setCreateWizardStage(2);
      }
      showCreateValidationIssues(otherIssues, validation.invalidDocRowIds);
      return;
    }
    proceedCreateAfterValidation();
  };

  const loc = localeForLanguage(i18n.language);
  const tableMoneyColSpan = showMoneyColumns ? 4 : 0;
  const tableColSpan = 6 + tableMoneyColSpan + 3;
  const tableHeaderCurrency = resolveClinicCurrency(
    filterClinicId || singleManagedClinic?.id || undefined,
  );
  const operationCurrency = (o: OperationDto) =>
    (o.feeCurrency?.trim() || resolveClinicCurrency(o.clinicId)) as string;
  const money = (n: number, currency?: string) => formatMoneyAmount(n, currency ?? orgBaseCurrency, loc);

  const completePipelineSkip =
    completeConfirmOp != null && operationNeedsPipelineSkip(completeConfirmOp.status ?? "BOOKED", "COMPLETED");
  const skippedStageKeys = completeConfirmOp
    ? skippedPipelineStageKeys(completeConfirmOp.status ?? "BOOKED", "COMPLETED")
    : [];
  const stageLabel = (key: string) => {
    const map: Record<string, string> = {
      PRE_OP: t("operations.statusPreOp", "Pre-op"),
      IN_PROGRESS: t("operations.statusInProgress", "In progress"),
      RECOVERY: t("operations.statusRecovery", "Recovery"),
      BOOKED: t("operations.statusBooked", "Booked"),
    };
    return map[key] ?? key;
  };

  return (
    <div className="space-y-6">
      <ValidationIssuesDialog {...createValidation.dialogProps} />
      <OperationContractZeroDialog
        open={contractZeroDialogOpen}
        onOpenChange={setContractZeroDialogOpen}
        onConfirmContract={() => {
          if (contractZeroDialogIntent === "edit") {
            setEditIsContract(true);
            editMut.mutate({ forceContract: true });
            return;
          }
          setIsContract(true);
          proceedCreateAfterValidation({ forceContract: true });
        }}
      />
      <OperationDuplicateDialog
        open={duplicateDialogOpen}
        onOpenChange={setDuplicateDialogOpen}
        duplicates={duplicateOps}
        pending={createMut.isPending || duplicateChecking}
        currencyFallback={feeCurrency}
        onConfirmCreate={() => {
          setDuplicateDialogOpen(false);
          createMut.mutate({});
        }}
      />
      <Dialog
        open={completeConfirmOp != null}
        onOpenChange={(open) => {
          if (!open) {
            setCompleteConfirmOp(null);
            setCompleteCollectionAmount("");
            setCompleteFormErr(null);
          }
        }}
      >
        <DialogContent aria-describedby={undefined} className="max-w-md border-[hsl(var(--warning)/0.8)] ">
          <div className="space-y-4">
            <DialogHeader className="space-y-3 text-start">
              <div className="flex size-10 items-center justify-center rounded-full bg-[hsl(var(--warning)/0.12)] text-[hsl(var(--warning))] ">
                <Lock className="size-5" aria-hidden />
              </div>
              <DialogTitle className="text-start text-xl">
                {t("operations.confirmCompleteTitle", "Mark operation as completed?")}
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              {canEditFees
                ? t(
                    "operations.confirmCompleteBody",
                    "Collect any remaining balance below. The full operation cost is posted to revenue only when you mark it complete.",
                  )
                : t(
                    "operations.confirmCompleteBodyNoFees",
                    "Clinic staff must record the full fee and payments before discharge.",
                  )}
            </p>
            {completePipelineSkip ? (
              <div className="rounded-lg border border-[hsl(var(--warning)/0.35)] bg-amber-500/10 p-3 text-sm text-[hsl(var(--warning))] ">
                <div className="flex gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--warning))]" aria-hidden />
                  <div className="space-y-1">
                    <p className="font-medium">{t("operations.pipelineSkipTitle", "Skip in-progress stages?")}</p>
                    <p className="text-xs opacity-90">
                      {t(
                        "operations.pipelineSkipBody",
                        "This operation has not moved through pre-op, surgery, or recovery. Marking complete now will skip:",
                      )}
                    </p>
                    <ul className="list-inside list-disc text-xs">
                      {skippedStageKeys.map((k) => (
                        <li key={k}>{stageLabel(k)}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : null}
            {completeConfirmOp ? (
              <div className="space-y-3 text-sm">
                <p className="font-medium">
                  {resolvePatientListLabel({
                    patientId: completeConfirmOp.patientId,
                    patientMrn: completeConfirmOp.patientMrn,
                    patientName: completeConfirmOp.patientName,
                    registryLabel: patientLabel.get(completeConfirmOp.patientId),
                  }).text}
                </p>
                {canEditFees ? (
                  <>
                    <div className="grid gap-1 rounded-md border border-border bg-muted/30 p-3 text-muted-foreground">
                      <p>
                        {t("operations.totalCost", "Total cost ({{currency}})", { currency: completeCurrency })}:{" "}
                        <span className="font-medium text-foreground">{money(completeConfirmOp.totalCost, completeCurrency)}</span>
                      </p>
                      <p>
                        {t("operations.downPayment", "Down payment ({{currency}})", { currency: completeCurrency })}:{" "}
                        <span className="font-medium text-foreground">{money(completeConfirmOp.downPayment, completeCurrency)}</span>
                      </p>
                      <p>
                        {t("operations.paidAmount", "Paid ({{currency}})", { currency: completeCurrency })}:{" "}
                        <span className="font-medium text-foreground">{money(completeConfirmOp.paidAmount ?? 0, completeCurrency)}</span>
                      </p>
                      <p className="font-medium text-foreground">
                        {t("operations.confirmCompleteRemaining", "Remaining to collect")}: {money(completeBalance, completeCurrency)}
                      </p>
                    </div>
                    {completeBalance > 0.001 ? (
                      <div className="space-y-1">
                        <Label htmlFor="complete-collection" required>
                          {t("operations.collectRemaining", "Amount collected now ({{currency}})", {
                            currency: completeCurrency,
                          })}
                        </Label>
                        <Input
                          id="complete-collection"
                          className="ltr-nums"
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={completeCollectionAmount}
                          onChange={(e) => {
                            setCompleteCollectionAmount(e.target.value);
                            setCompleteFormErr(null);
                          }}
                          placeholder={money(completeBalance, completeCurrency)}
                        />
                        {!completeCollectionValid && completeCollectionAmount.trim() ? (
                          <p className="text-xs text-destructive">
                            {t("operations.collectRemainingHint", "Enter the full remaining amount to continue.")}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    <p className="text-xs text-muted-foreground">
                      {t(
                        "operations.confirmCompleteRevenueNote",
                        "On completion, {{amount}} will be added to clinic revenue ({{currency}}).",
                        { amount: money(completeConfirmOp.totalCost, completeCurrency), currency: completeCurrency },
                      )}
                    </p>
                  </>
                ) : null}
              </div>
            ) : null}
            {completeFormErr ? <p className="text-sm text-destructive">{completeFormErr}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCompleteConfirmOp(null);
                  setCompleteCollectionAmount("");
                  setCompleteFormErr(null);
                }}
                disabled={statusMut.isPending}
              >
                {t("common.cancel", "Cancel")}
              </Button>
              <Button
                type="button"
                disabled={statusMut.isPending || !completeConfirmOp || !completeCollectionValid}
                onClick={() => {
                  if (!completeConfirmOp) return;
                  statusMut.mutate({
                    id: completeConfirmOp.id,
                    status: "COMPLETED",
                    ...(completeBalance > 0.001 ? { collectionAmount: completeCollectionN } : {}),
                    ...(completePipelineSkip ? { allowPipelineSkip: true } : {}),
                  });
                }}
              >
                {t("operations.markCompleted", "Mark completed")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ValidationIssuesDialog {...editValidation.dialogProps} />

      <ConfirmDialog
        open={rxDocToDelete != null}
        onOpenChange={(open) => {
          if (!removeEditPrescriptionMutation.isPending && !open) setRxDocToDelete(null);
        }}
        title={t("encounters.deleteDocTitle", "Delete document?")}
        description={t("encounters.deleteDocBody", "Delete \"{{name}}\"? This cannot be undone.", {
          name: rxDocToDelete?.originalFileName ?? "",
        })}
        confirmLabel={t("common.remove")}
        cancelLabel={t("common.cancel", "Cancel")}
        pending={removeEditPrescriptionMutation.isPending}
        variant="destructive"
        onConfirm={() => {
          if (rxDocToDelete) removeEditPrescriptionMutation.mutate(rxDocToDelete.id);
        }}
      />

      {rxViewer ? (
        <DocumentViewerOverlay
          fileName={rxViewer.doc.originalFileName}
          url={rxViewer.url}
          contentType={rxViewer.contentType}
          onClose={closeRxViewer}
          gallery={(() => {
            const list = editExistingPrescriptions;
            const index = list.findIndex((d) => d.id === rxViewer.doc.id);
            if (list.length < 2 || index < 0) return undefined;
            return {
              index,
              total: list.length,
              canPrevious: index > 0,
              canNext: index < list.length - 1,
              onPrevious: () => {
                const prev = list[index - 1];
                if (prev) void openRxDocument(prev);
              },
              onNext: () => {
                const next = list[index + 1];
                if (next) void openRxDocument(next);
              },
            };
          })()}
        />
      ) : null}

      <ConfirmDialog
        open={editCompleteConfirmOpen}
        onOpenChange={(open) => !editMut.isPending && setEditCompleteConfirmOpen(open)}
        title={t("operations.confirmEditCompleteTitle", "Complete this operation?")}
        description={t(
          "operations.confirmEditCompleteBody",
          "This will save all changes in the form, then mark the operation as completed. You may be asked to record any remaining balance to collect.",
        )}
        confirmLabel={t("operations.saveAndComplete", "Save & complete")}
        cancelLabel={t("common.cancel", "Cancel")}
        pending={editMut.isPending}
        variant="default"
        onConfirm={handleConfirmEditComplete}
        details={
          editOp
            ? operationSummaryDetails(
                editOp,
                editFeeCurrency,
              )
            : null
        }
      />

      <ConfirmDialog
        open={completePromptOp != null}
        onOpenChange={(open) => !open && setCompletePromptOp(null)}
        title={t("operations.confirmCompleteTitle", "Mark operation as completed?")}
        description={t(
          "operations.confirmCompleteListBody",
          "This will mark the operation as completed and post the full cost to clinic revenue. You may be asked to record any remaining balance to collect.",
        )}
        confirmLabel={t("operations.markCompleted", "Mark completed")}
        cancelLabel={t("common.cancel", "Cancel")}
        variant="default"
        onConfirm={() => {
          if (!completePromptOp) return;
          const op = completePromptOp;
          setCompletePromptOp(null);
          openCompleteDialog(op);
        }}
        details={
          completePromptOp
            ? operationSummaryDetails(
                completePromptOp,
                completePromptOp.feeCurrency ?? resolveClinicCurrency(completePromptOp.clinicId),
              )
            : null
        }
      />

      <ConfirmDialog
        open={deleteConfirmOp != null}
        onOpenChange={(open) => !deleteOperationMut.isPending && !open && setDeleteConfirmOp(null)}
        title={t("operations.confirmDeleteTitle", "Delete this operation?")}
        description={t(
          "operations.confirmDeleteBody",
          "The operation and its documents will be removed. Posted revenue for it is voided; invoices are kept. This is recorded in the audit log and cannot be undone.",
        )}
        confirmLabel={t("operations.delete", "Delete")}
        cancelLabel={t("common.back", "Go back")}
        pending={deleteOperationMut.isPending}
        variant="destructive"
        onConfirm={() => {
          if (!deleteConfirmOp) return;
          deleteOperationMut.mutate(deleteConfirmOp.id);
        }}
        details={
          deleteConfirmOp
            ? operationSummaryDetails(
                deleteConfirmOp,
                deleteConfirmOp.feeCurrency ?? resolveClinicCurrency(deleteConfirmOp.clinicId),
              )
            : null
        }
      />

      <ConfirmDialog
        open={cancelConfirmOp != null}
        onOpenChange={(open) => !statusMut.isPending && !open && setCancelConfirmOp(null)}
        title={t("operations.confirmCancelTitle", "Cancel this operation?")}
        description={t(
          "operations.confirmCancelBody",
          "The operation will be marked as cancelled. Any linked revenue entries will be voided. This cannot be undone.",
        )}
        confirmLabel={t("operations.markCancelled", "Cancel operation")}
        cancelLabel={t("common.back", "Go back")}
        pending={statusMut.isPending}
        variant="destructive"
        onConfirm={() => {
          if (!cancelConfirmOp) return;
          statusMut.mutate({ id: cancelConfirmOp.id, status: "CANCELLED" });
        }}
        details={
          cancelConfirmOp
            ? operationSummaryDetails(
                cancelConfirmOp,
                cancelConfirmOp.feeCurrency ?? resolveClinicCurrency(cancelConfirmOp.clinicId),
              )
            : null
        }
      />

      <Dialog open={editOp != null} onOpenChange={(open) => !open && closeEditDialog()}>
        <DialogContent
          className="fixed inset-x-3 bottom-3 top-auto flex max-h-[min(92dvh,44rem)] w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(100%-2rem,70vw)] sm:max-w-none sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg"
          aria-describedby={undefined}
        >
          <DialogHeader className="shrink-0 space-y-3 border-b border-border px-4 py-4 pe-14 sm:px-6">
            <div className="min-w-0 space-y-1 text-start">
              <DialogTitle>
                {editFormLocked
                  ? t("operations.viewTitle", "Operation details")
                  : editOp?.status === "COMPLETED"
                    ? t("operations.editCompletedTitle", "Edit completed operation")
                    : t("operations.editTitle", "Edit operation")}
              </DialogTitle>
              {editFormLocked ? (
                <p className="text-sm font-normal text-muted-foreground">
                  {t("operations.viewHint", "Review details and generate invoices for this operation.")}
                </p>
              ) : editOp?.status === "COMPLETED" ? (
                <p className="text-sm font-normal text-muted-foreground">
                  {t(
                    "operations.editCompletedHint",
                    "Administrator correction — you can update details and re-assign the performing doctor. Linked revenue is updated automatically.",
                  )}
                </p>
              ) : null}
            </div>
            {editOp && canInvoice && editOp.financialsVisible ? (
              <Button
                type="button"
                variant="outline"
                data-testid="operation-generate-invoice"
                className="me-1 w-full max-w-full shrink-0 touch-manipulation justify-center sm:me-2 sm:w-auto sm:self-start"
                onClick={() => openOperationInvoice(editOp)}
              >
                <FileText className="me-2 h-4 w-4" />
                {t("invoices.generate", "Generate invoice")}
              </Button>
            ) : null}
          </DialogHeader>
          {editOp ? (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
                {editFormLocked ? (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-border bg-muted/20 p-4 text-sm">
                      <dl className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs text-muted-foreground">{t("operations.operationDate", "Operation date")}</dt>
                          <dd className="font-medium ltr-nums">
                            {new Date(editOp.operationDate).toLocaleString(localeForLanguage(i18n.language))}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">{t("operations.status", "Status")}</dt>
                          <dd>
                            <OperationStatusBadge status={editOp.status ?? "SCHEDULED"} />
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-muted-foreground">{t("operations.patient", "Patient")}</dt>
                          <dd className="font-medium">
                            {resolvePatientListLabel({
                              patientId: editOp.patientId,
                              patientMrn: editOp.patientMrn,
                              patientName: editOp.patientName,
                              registryLabel: patientLabel.get(editOp.patientId),
                            }).text}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-muted-foreground">{t("operations.doctor", "Performing doctor")}</dt>
                          <dd className="font-medium">{formatClinicianDisplayName(editOp, i18n.language)}</dd>
                        </div>
                        {editOp.financialsVisible ? (
                          <>
                            <div>
                              <dt className="text-xs text-muted-foreground">
                                {t("operations.totalCost", "Total cost ({{currency}})", {
                                  currency: editOp.feeCurrency ?? editFeeCurrency,
                                })}
                              </dt>
                              <dd className="font-medium ltr-nums">
                                {money(editOp.totalCost, editOp.feeCurrency ?? editFeeCurrency)}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">
                                {t("operations.balanceDue", "Balance ({{currency}})", {
                                  currency: editOp.feeCurrency ?? editFeeCurrency,
                                })}
                              </dt>
                              <dd className="font-medium ltr-nums">
                                {money(
                                  editOp.balanceDue ?? editOp.totalCost - (editOp.paidAmount ?? 0),
                                  editOp.feeCurrency ?? editFeeCurrency,
                                )}
                              </dd>
                            </div>
                          </>
                        ) : null}
                        {editOp.comments?.trim() ? (
                          <div className="sm:col-span-2">
                            <dt className="text-xs text-muted-foreground">{t("operations.comments", "Comments")}</dt>
                            <dd className="whitespace-pre-wrap">{editOp.comments}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>
                    {editOp.financialsVisible ? (
                      <LinkedInvoicesSection
                        operationId={editOp.id}
                        clinicId={editClinicId || editOp.clinicId}
                        onGenerate={canInvoice ? () => openOperationInvoice(editOp) : undefined}
                      />
                    ) : null}
                    {editIsDischarged && editOpDetailPending ? (
                      <p className="text-sm text-muted-foreground">{t("common.loading", "Loading…")}</p>
                    ) : null}
                    {editIsDischarged && editOpDetail ? (
                      <OperationPostSurgeryDocumentsSection
                        operationId={editOp.id}
                        documents={editOpDetail.documents}
                        canUpload={canStage2}
                      />
                    ) : null}
                  </div>
                ) : (
                <div className="space-y-4">
                {editIsScheduled ? (
                  <>
                    <OperationWizardSteps
                      stage={editWizardStage}
                      stage1Enabled={canStage1}
                      onStageChange={(s) => {
                        setStage1BlockedMsg(null);
                        setEditWizardStage(s);
                      }}
                      onStage1Blocked={() =>
                        setStage1BlockedMsg(
                          t(
                            "operations.stage1Restricted",
                            "Only a group supervisor or doctor assistant can fill booking details (patient, doctor, date, and cost). Call center can complete clinical prep on an existing operation.",
                          ),
                        )
                      }
                    />
                    {stage1BlockedMsg ? (
                      <p
                        className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50"
                        role="status"
                        data-testid="operation-stage1-restricted"
                      >
                        {stage1BlockedMsg}
                      </p>
                    ) : null}
                  </>
                ) : null}
                <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
                {editIsScheduled && editOpDetailPending ? (
                  <p className="text-sm text-muted-foreground lg:col-span-2">{t("common.loading", "Loading…")}</p>
                ) : null}

                {( !editIsScheduled || editWizardStage === 1) ? (
                <>
                <fieldset className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
                  <legend className="px-1 text-sm font-medium">{t("operations.sectionWhen", "When & where")}</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="edit-op-date" required>
                        {t("operations.operationDate", "Operation date")}
                      </Label>
                      <DatetimeLocalField id="edit-op-date" value={editOperationDate} onChange={setEditOperationDate} />
                    </div>
                    {clinics.length > 1 ? (
                      <div className="space-y-1">
                        <Label htmlFor="edit-op-clinic">{t("operations.clinic", "Clinic")}</Label>
                        <select
                          id="edit-op-clinic"
                          className={nativeSelectClassName}
                          value={editClinicId}
                          onChange={(e) => {
                            setEditClinicId(e.target.value);
                            setEditClinicianId("");
                            setEditFeeCurrency(resolveClinicCurrency(e.target.value));
                          }}
                        >
                          {clinics.map((c) => (
                            <option key={c.id} value={c.id}>
                              {formatClinicName(c, i18n.language)}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </div>
                </fieldset>

                <fieldset className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
                  <legend className="px-1 text-sm font-medium">{t("operations.sectionPeople", "Patient & doctor")}</legend>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label required>{t("operations.patient", "Patient")}</Label>
                      <p className="text-xs text-muted-foreground">
                        {t("encounters.selectPatientHint", "Search by name or MRN, then choose a row.")}
                      </p>
                      <SearchablePickList
                        items={editPatientItems}
                        value={editPatientId}
                        selectedItem={editPatientSelectedItem}
                        onValueChange={setEditPatientId}
                        onSearchQueryChange={editPatientPickSearch.setSearch}
                        onOpen={editPatientPickSearch.handleOpen}
                        searchPlaceholder={t("encounters.patientSearchPlaceholder", "Type name or MRN to filter…")}
                        placeholder={t("operations.selectPatient", "Select patient")}
                        emptyMessage={
                          editPatientsPending ? t("common.loading") : t("encounters.noPatientsMatch", "No patients match.")
                        }
                        localFilter={false}
                        minSearchLength={1}
                        idleMessage={t("encounters.patientSearchIdle", "Start typing to show matching patients.")}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label required>{t("operations.doctor", "Performing doctor")}</Label>
                      <p className="text-xs text-muted-foreground">
                        {t("operations.doctorHint", "Doctors assigned to the selected clinic. Type a name to filter.")}
                      </p>
                      <SearchablePickList
                        items={editPhysicianItems}
                        value={editClinicianId}
                        selectedItem={editPhysicianSelectedItem}
                        onValueChange={setEditClinicianId}
                        onSearchQueryChange={editDoctorPickSearch.setSearch}
                        onOpen={editDoctorPickSearch.handleOpen}
                        searchPlaceholder={t("appointments.filterPhysician", "Type physician name…")}
                        placeholder={t("operations.selectDoctor", "Select doctor")}
                        emptyMessage={
                          editPhysiciansFetching && editPhysicianItems.length === 0
                            ? t("common.loading")
                            : t("operations.noDoctors", "No physicians found.")
                        }
                        localFilter={false}
                        minSearchLength={0}
                        idleMessage={t("operations.doctorSearchIdle", "Type a name or pick from the list.")}
                      />
                    </div>
                  </div>
                </fieldset>

                <fieldset className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
                  <legend className="px-1 text-sm font-medium">{t("operations.sectionPayment", "Cost & payment")}</legend>
                  {canEditFees ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="edit-op-total" required>
                        {t("operations.totalCost", "Total cost ({{currency}})", { currency: editFeeCurrency })}
                      </Label>
                      <Input
                        id="edit-op-total"
                        className="ltr-nums bg-background"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={editTotalCost}
                        onChange={(e) => setEditTotalCost(e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit-op-down">
                        {t("operations.downPayment", "Down payment ({{currency}})", { currency: editFeeCurrency })}
                      </Label>
                      <Input
                        id="edit-op-down"
                        className="ltr-nums bg-background"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={editDownPayment}
                        onChange={(e) => setEditDownPayment(e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {t(
                        "operations.feesAddedLater",
                        "Fees can be added later by clinic staff. You can book the procedure now without payment amounts.",
                      )}
                    </p>
                  )}
                  {canEditFees ? (
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                      <input
                        type="checkbox"
                        className="mt-1 size-4 accent-emerald-600"
                        checked={editIsContract}
                        onChange={(e) => setEditIsContract(e.target.checked)}
                        data-testid="edit-operation-is-contract"
                      />
                      <span className="space-y-0.5">
                        <span className="block text-sm font-medium">
                          {t("operations.contractLabel", "Contract")}{" "}
                          <span className="text-muted-foreground">({t("operations.contractLabelAr", "تعاقد")})</span>
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t(
                            "operations.contractCheckboxHint",
                            "Required when total cost is zero. Contract operations can be filtered in the list and reports.",
                          )}
                        </span>
                      </span>
                    </label>
                  ) : null}
                  {canEditFees ? (
                    <>
                      <div className="space-y-1">
                        <Label htmlFor="edit-op-fee-currency">{t("operations.paymentCurrency", "Payment currency")}</Label>
                        <BaseCurrencySelect
                          id="edit-op-fee-currency"
                          value={editFeeCurrency}
                          onChange={setEditFeeCurrency}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t(
                            "operations.paymentCurrencyHint",
                            "Defaults to the clinic currency ({{currency}}). Choose another if the patient paid in a different currency.",
                            { currency: editClinicDefaultCurrency },
                          )}
                        </p>
                      </div>
                      {(editOp.paidAmount ?? 0) > 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t("operations.paidAmount", "Paid ({{currency}})", { currency: editFeeCurrency })}:{" "}
                          {money(editOp.paidAmount ?? 0, editFeeCurrency)} ·{" "}
                          {t("operations.balanceDue", "Balance ({{currency}})", { currency: editFeeCurrency })}:{" "}
                          {money(editOp.balanceDue ?? 0, editFeeCurrency)}
                        </p>
                      ) : null}
                    </>
                  ) : null}
                </fieldset>
                </>
                ) : null}

                {(!editIsScheduled || editWizardStage === 2) ? (
                <>
                <fieldset className="space-y-3 rounded-lg border border-border p-3 sm:p-4 lg:col-span-2">
                  <legend className="px-1 text-sm font-medium">{t("operations.comments", "Comments")}</legend>
                  <Textarea
                    id="edit-op-comments"
                    className="bg-background"
                    rows={3}
                    value={editComments}
                    onChange={(e) => setEditComments(e.target.value)}
                    placeholder={t("operations.commentsPlaceholder", "Notes about the procedure…")}
                  />
                </fieldset>

                {editOp.financialsVisible ? (
                  <LinkedInvoicesSection
                    className="lg:col-span-2"
                    operationId={editOp.id}
                    clinicId={editClinicId || editOp.clinicId}
                    onGenerate={canInvoice ? () => openOperationInvoice(editOp) : undefined}
                  />
                ) : null}

                {editIsDischarged && !editIsScheduled && editOpDetail ? (
                  <div className="lg:col-span-2">
                    <OperationPostSurgeryDocumentsSection
                      operationId={editOp.id}
                      documents={editOpDetail.documents}
                      canUpload={canStage2}
                    />
                  </div>
                ) : null}

                {editIsScheduled && !editOpDetailPending ? (
                  <>
                    {editExistingAttachments.length > 0 ? (
                      <div className="space-y-2 rounded-lg border border-border p-3 sm:p-4 lg:col-span-2">
                        <p className="text-sm font-medium">{t("operations.existingDocuments", "Saved documents")}</p>
                        <ul className="space-y-2 text-sm text-muted-foreground">
                          {editExistingAttachments.map((doc) => (
                            <li
                              key={doc.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-foreground">
                                  {operationDocumentKindLabel(doc.kind, t)}
                                  {doc.description ? ` — ${doc.description}` : ` — ${doc.originalFileName}`}
                                </p>
                              </div>
                              <OperationDocumentFileActions operationId={editOp.id} doc={doc} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    <fieldset className="space-y-3 rounded-lg border border-border p-3 sm:p-4 lg:col-span-2">
                      <legend className="px-1 text-sm font-medium">{t("patients.attachDocuments", "Documents")}</legend>
                      <PendingDocumentAttachments
                        rows={editDocRows}
                        onChange={(next) => {
                          setEditDocRows(next);
                          if (editDocInvalidRowIds.size > 0) setEditDocInvalidRowIds(new Set());
                        }}
                        invalidRowIds={editDocInvalidRowIds.size > 0 ? editDocInvalidRowIds : undefined}
                        categories={OPERATION_DOCUMENT_CATEGORIES}
                        categoryLabel={operationDocumentCategoryLabel}
                        uniqueCategories
                        reservedCategories={reservedOperationDocumentCategories(editExistingAttachments, t)}
                        optionalHint={t(
                          "operations.documentsOptionalHint",
                          "Optional — attach consent, operation report, labs, imaging, or other files.",
                        )}
                      />
                    </fieldset>
                    <fieldset className="space-y-3 rounded-lg border border-border p-3 sm:p-4 lg:col-span-2">
                      <legend className="px-1 text-sm font-medium">{t("encounters.medications")}</legend>
                      <MedicationsPrescriptionDraftPanel
                        medTab={editMedTab}
                        onMedTabChange={setEditMedTab}
                        medications={editMedications}
                        onMedicationsChange={setEditMedications}
                        prescriptionFiles={editPrescriptionFiles}
                        onPrescriptionFilesChange={setEditPrescriptionFiles}
                        generatedPrescriptionFile={editGeneratedPrescriptionFile}
                        onGeneratedPrescriptionFileChange={setEditGeneratedPrescriptionFile}
                        prescriptionContext={editPrescriptionContext}
                        existingPrescriptions={editExistingPrescriptions}
                        onPickPrescriptionFiles={(files) =>
                          uploadEditPrescriptionMutation.mutate({ files })
                        }
                        uploadDisabled={uploadEditPrescriptionMutation.isPending}
                        existingBusy={
                          uploadEditPrescriptionMutation.isPending || removeEditPrescriptionMutation.isPending
                        }
                        onViewExisting={(docId) => {
                          const doc = editExistingPrescriptions.find((d) => d.id === docId);
                          if (doc) void openRxDocument(doc);
                        }}
                        onReplaceExisting={(docId) => {
                          void pickDocuments("ENCOUNTER_PRESCRIPTION").then((files) => {
                            const file = files?.[0];
                            if (file) uploadEditPrescriptionMutation.mutate({ files: [file], replaceDocumentId: docId });
                          });
                        }}
                        onRemoveExisting={(docId) => {
                          const doc = editExistingPrescriptions.find((d) => d.id === docId);
                          if (doc) setRxDocToDelete(doc);
                        }}
                      />
                    </fieldset>
                  </>
                ) : null}
                </>
                ) : null}

                {editFormErr ? <p className="text-sm text-destructive lg:col-span-2">{editFormErr}</p> : null}
                </div>
                </div>
                )}
              </div>
              <div className="flex shrink-0 flex-col gap-3 border-t border-border px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6">
                {!editFormLocked ? (
                  <div className="flex flex-wrap gap-2">
                    {editIsScheduled ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={editMut.isPending || statusMut.isPending}
                        onClick={() => editOp && setCancelConfirmOp(editOp)}
                      >
                        {t("operations.markCancelled", "Cancel operation")}
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div />
                )}
                <div className="flex flex-wrap gap-2 sm:justify-end">
                <Button type="button" variant="outline" className="flex-1 touch-manipulation sm:flex-none" onClick={closeEditDialog} disabled={editMut.isPending}>
                  {editFormLocked ? t("common.close", "Close") : t("common.cancel", "Cancel")}
                </Button>
                {!editFormLocked && editIsScheduled && canCompleteOperation ? (
                  <Button
                    type="button"
                    variant="secondary"
                    className="flex-1 touch-manipulation sm:flex-none"
                    disabled={
                      editMut.isPending ||
                      editOpDetailPending ||
                      !editPatientId ||
                      !editClinicianId ||
                      !editOperationDate ||
                      !editTotalCost.trim() ||
                      Number.isNaN(Number.parseFloat(editTotalCost))
                    }
                    onClick={handleEditCompleteClick}
                  >
                    {t("operations.markCompleted", "Mark completed")}
                  </Button>
                ) : null}
                {!editFormLocked ? (
                <Button
                  type="button"
                  className="flex-1 touch-manipulation sm:flex-none"
                  disabled={
                    editMut.isPending ||
                    (editIsScheduled && editOpDetailPending) ||
                    !editPatientId ||
                    !editClinicianId ||
                    !editOperationDate ||
                    !editTotalCost.trim() ||
                    Number.isNaN(Number.parseFloat(editTotalCost))
                  }
                  onClick={handleEditClick}
                >
                  {t("operations.saveChanges", "Save changes")}
                </Button>
                ) : null}
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("operations.title", "Operations")}</h1>
        <p className="text-sm text-muted-foreground">
          {isPhysician
            ? t("operations.subtitlePhysician", "Procedures assigned to you.")
            : t("operations.subtitle", "Schedule and track surgical procedures.")}
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("dateRange.label", "Reporting period")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className={filterToolbarClassName}>
            <div className={filterFieldClassName}>
              <Label htmlFor="op-from">{t("dateRange.from", "From")}</Label>
              <Input id="op-from" className="ltr-nums" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
            </div>
            <div className={filterFieldClassName}>
              <Label htmlFor="op-to">{t("dateRange.to", "To")}</Label>
              <Input id="op-to" className="ltr-nums" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
            </div>
            {clinics.length > 1 ? (
              <div className={filterFieldClassName}>
                <Label htmlFor="op-clinic-filter">{t("operations.clinic", "Clinic")}</Label>
                <select
                  id="op-clinic-filter"
                  className={nativeSelectClassName}
                  value={filterClinicId}
                  onChange={(e) => { setFilterClinicId(e.target.value); setPage(1); }}
                >
                  <option value="">{t("operations.allClinics", "All clinics")}</option>
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatClinicName(c, i18n.language)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className={filterFieldClassName}>
              <Label htmlFor="op-contract-filter">{t("operations.contractFilter", "Contract type")}</Label>
              <select
                id="op-contract-filter"
                className={nativeSelectClassName}
                value={filterContract}
                onChange={(e) => {
                  setFilterContract(e.target.value);
                  setPage(1);
                }}
                data-testid="operations-contract-filter"
              >
                <option value="">{t("operations.contractFilterAll", "All operations")}</option>
                <option value="contract">{t("operations.contractFilterContract", "Contract (تعاقد)")}</option>
                <option value="standard">{t("operations.contractFilterStandard", "Standard (paid)")}</option>
              </select>
            </div>
          </div>
          {showSummaryMoney ? (
            <>
              <OperationsPeriodStats summary={opSummary.data} loading={opSummary.isPending} language={i18n.language} />
              <div className="flex justify-end border-t border-border pt-3">
                <OperationsSummaryBreakdown summary={opSummary.data} loading={opSummary.isPending} language={i18n.language} />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("operations.revenueHiddenForRole", "Revenue totals are hidden for your role.")}
            </p>
          )}
        </CardContent>
      </Card>

      {canCreate ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">{t("operations.schedule", "Schedule operation")}</CardTitle>
            <CreateActionButton
              type="button"
              onClick={() => {
                if (showCreatePanel) {
                  setShowCreatePanel(false);
                  resetCreateForm();
                } else {
                  resetCreateForm();
                  setShowCreatePanel(true);
                }
              }}
            >
              {showCreatePanel ? t("common.hide", "Hide") : t("operations.new", "New operation")}
            </CreateActionButton>
          </CardHeader>
          {showCreatePanel ? (
            <CardContent className="space-y-6 overflow-visible">
              <OperationWizardSteps
                stage={createWizardStage}
                stage1Enabled
                onStageChange={(s) => {
                  setStage1BlockedMsg(null);
                  setCreateWizardStage(s);
                }}
              />
              {stage1BlockedMsg ? (
                <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-50" role="status">
                  {stage1BlockedMsg}
                </p>
              ) : null}
              {createWizardStage === 1 ? (
                <div className="space-y-6">
              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">{t("operations.sectionWhen", "When & where")}</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="op-date" required>{t("operations.operationDate", "Operation date")}</Label>
                    <DatetimeLocalField id="op-date" value={operationDate} onChange={setOperationDate} />
                  </div>
                  {clinics.length > 1 ? (
                    <div className="space-y-1">
                      <Label htmlFor="op-clinic">{t("operations.clinic", "Clinic")}</Label>
                      <select
                        id="op-clinic"
                        className={nativeSelectClassName}
                        value={clinicId}
                        onChange={(e) => {
                          setClinicId(e.target.value);
                          setClinicianId("");
                          setFeeCurrency(resolveClinicCurrency(e.target.value || undefined));
                        }}
                      >
                        <option value="">{t("operations.autoClinic", "Patient home branch")}</option>
                        {clinics.map((c) => (
                          <option key={c.id} value={c.id}>
                            {formatClinicName(c, i18n.language)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>
              </fieldset>

              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">{t("operations.sectionPeople", "Patient & doctor")}</legend>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <Label required>{t("operations.patient", "Patient")}</Label>
                    {lockedCreatePatientId ? (
                      <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm">
                        <p className="font-medium text-foreground">
                          {bookPatientSelectedItem?.label ??
                            (createPatientDetail
                              ? patientToPickListItem(createPatientDetail).label
                              : lockedCreatePatientId)}
                        </p>
                        {bookPatientSelectedItem?.hint || createPatientDetail?.mrn ? (
                          <p className="mt-0.5 font-mono text-xs text-muted-foreground ltr-nums">
                            {bookPatientSelectedItem?.hint ?? createPatientDetail?.mrn}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-muted-foreground">
                          {t("encounters.selectPatientHint", "Search by name or MRN, then choose a row.")}
                        </p>
                        <SearchablePickList
                          items={bookPatientItems}
                          value={patientId}
                          selectedItem={bookPatientSelectedItem}
                          onValueChange={setPatientId}
                          onSearchQueryChange={bookPatientPickSearch.setSearch}
                          onOpen={bookPatientPickSearch.handleOpen}
                          searchPlaceholder={t("encounters.patientSearchPlaceholder", "Type name or MRN to filter…")}
                          placeholder={t("operations.selectPatient", "Select patient")}
                          emptyMessage={
                            bookPatientsPending
                              ? t("common.loading")
                              : t("encounters.noPatientsMatch", "No patients match.")
                          }
                          localFilter={false}
                          minSearchLength={1}
                          idleMessage={t(
                            "encounters.patientSearchIdle",
                            "Start typing to show matching patients.",
                          )}
                        />
                      </>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label required>{t("operations.doctor", "Performing doctor")}</Label>
                    <p className="text-xs text-muted-foreground">
                      {t("operations.doctorHint", "Doctors assigned to the selected clinic. Type a name to filter.")}
                    </p>
                    <SearchablePickList
                      items={physicianItems}
                      value={clinicianId}
                      selectedItem={bookPhysicianSelectedItem}
                      onValueChange={(id, item) => {
                        setClinicianId(id);
                        if (item) setPinnedPhysicianItem(item);
                        else {
                          const fromList = physicianItems.find((d) => d.value === id);
                          if (fromList) setPinnedPhysicianItem(fromList);
                        }
                      }}
                      onSearchQueryChange={bookDoctorPickSearch.setSearch}
                      onOpen={bookDoctorPickSearch.handleOpen}
                      searchPlaceholder={t("appointments.filterPhysician", "Type physician name, Arabic name, or email…")}
                      placeholder={t("operations.selectDoctor", "Select doctor")}
                      emptyMessage={
                        physiciansFetching && physicianItems.length === 0
                          ? t("common.loading")
                          : t("operations.noDoctors", "No physicians found.")
                      }
                      localFilter={false}
                      minSearchLength={0}
                      idleMessage={t("operations.doctorSearchIdle", "Type a name or pick from the list.")}
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">{t("operations.sectionPayment", "Cost & payment")}</legend>
                {canEditFees ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="op-total" required>
                      {t("operations.totalCost", "Total cost ({{currency}})", { currency: feeCurrency })}
                    </Label>
                    <Input
                      id="op-total"
                      className="ltr-nums bg-background"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={totalCost}
                      onChange={(e) => setTotalCost(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="op-down">
                      {t("operations.downPayment", "Down payment ({{currency}})", { currency: feeCurrency })}
                    </Label>
                    <Input
                      id="op-down"
                      className="ltr-nums bg-background"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={downPayment}
                      onChange={(e) => setDownPayment(e.target.value)}
                      placeholder="0.00"
                    />
                  </div>
                </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t(
                      "operations.feesAddedLater",
                      "Fees can be added later by clinic staff. You can book the procedure now without payment amounts.",
                    )}
                  </p>
                )}
                {canEditFees ? (
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-muted/20 px-3 py-2.5">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 accent-emerald-600"
                      checked={isContract}
                      onChange={(e) => setIsContract(e.target.checked)}
                      data-testid="operation-is-contract"
                    />
                    <span className="space-y-0.5">
                      <span className="block text-sm font-medium">
                        {t("operations.contractLabel", "Contract")}{" "}
                        <span className="text-muted-foreground">({t("operations.contractLabelAr", "تعاقد")})</span>
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t(
                          "operations.contractCheckboxHint",
                          "Required when total cost is zero. Contract operations can be filtered in the list and reports.",
                        )}
                      </span>
                    </span>
                  </label>
                ) : null}
                {canEditFees ? (
                <div className="space-y-1">
                  <Label htmlFor="op-fee-currency">{t("operations.paymentCurrency", "Payment currency")}</Label>
                  <BaseCurrencySelect id="op-fee-currency" value={feeCurrency} onChange={setFeeCurrency} />
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "operations.paymentCurrencyHint",
                      "Defaults to the clinic currency ({{currency}}). Choose another if the patient paid in a different currency.",
                      { currency: createCurrency },
                    )}
                  </p>
                </div>
                ) : null}
              </fieldset>

              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">
                  {t("patients.howDidTheyFindUs", "How did they find us?")}
                  {authUser?.operationAcquisitionRequired ? (
                    <span className="ms-1 text-destructive" aria-hidden>
                      *
                    </span>
                  ) : null}
                </legend>
                <PatientAcquisitionFields
                  required={Boolean(authUser?.operationAcquisitionRequired)}
                  values={acquisition}
                  onChange={setAcquisition}
                />
                <p className="text-xs text-muted-foreground">
                  {authUser?.operationAcquisitionRequired
                    ? t(
                        "operations.acquisitionRequiredHint",
                        "Required by your organization settings. Updates how this patient is recorded as having found the clinic.",
                      )
                    : t(
                        "operations.acquisitionHint",
                        "Optional. Updates how this patient is recorded as having found the clinic on their profile.",
                      )}
                </p>
              </fieldset>

                </div>
              ) : (
                <div className="space-y-6">
              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">{t("operations.comments", "Comments")}</legend>
                <Textarea
                  id="op-comments"
                  className="bg-background"
                  rows={3}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder={t("operations.commentsPlaceholder", "Notes about the procedure…")}
                />
              </fieldset>

              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">{t("patients.attachDocuments", "Documents")}</legend>
                <PendingDocumentAttachments
                  rows={docRows}
                  onChange={(next) => {
                    setDocRows(next);
                    if (docInvalidRowIds.size > 0) setDocInvalidRowIds(new Set());
                  }}
                  invalidRowIds={docInvalidRowIds.size > 0 ? docInvalidRowIds : undefined}
                  categories={OPERATION_DOCUMENT_CATEGORIES}
                  categoryLabel={operationDocumentCategoryLabel}
                  uniqueCategories
                  optionalHint={t(
                    "operations.documentsOptionalHint",
                    "Optional — attach consent, operation report, labs, imaging, or other files.",
                  )}
                />
              </fieldset>

              <fieldset className="space-y-3 rounded-lg border border-border p-4">
                <legend className="px-1 text-sm font-medium">{t("encounters.medications")}</legend>
                <MedicationsPrescriptionDraftPanel
                  medTab={medTab}
                  onMedTabChange={setMedTab}
                  medications={medications}
                  onMedicationsChange={setMedications}
                  prescriptionFiles={prescriptionFiles}
                  onPrescriptionFilesChange={setPrescriptionFiles}
                  generatedPrescriptionFile={generatedPrescriptionFile}
                  onGeneratedPrescriptionFileChange={setGeneratedPrescriptionFile}
                  prescriptionContext={prescriptionContext}
                />
              </fieldset>

                </div>
              )}
              {formErr ? <p className="text-sm text-destructive">{formErr}</p> : null}
              {createOk ? <p className="text-sm text-[hsl(var(--success))]">{createOk}</p> : null}
              <div className="flex flex-wrap gap-2">
                {createWizardStage === 2 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateWizardStage(1)}
                  >
                    {t("operations.wizardBack", "Back to booking")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateWizardStage(2)}
                  >
                    {t("operations.wizardNext", "Next: clinical prep")}
                  </Button>
                )}
                <CreateActionButton
                  type="button"
                  disabled={createMut.isPending || duplicateChecking}
                  onClick={handleCreateClick}
                >
                  {t("operations.save", "Save operation")}
                </CreateActionButton>
              </div>
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {isPhysician
              ? t("operations.myOperations", "My operations")
              : t("operations.list", "Scheduled operations")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <p className="text-sm text-muted-foreground">{t("common.loading", "Loading…")}</p>
          ) : isError ? (
            <p className="text-sm text-destructive">{error instanceof Error ? error.message : String(error)}</p>
          ) : (
            <>
              <div className="space-y-3 sm:hidden">
                {filteredRows.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    {t("operations.empty", "No operations in this period.")}
                  </p>
                ) : (
                  filteredRows.map((o) => {
                    const clinic = clinicById.get(o.clinicId);
                    const clinicLabel = clinic
                      ? formatClinicName({ nameEn: clinic.en, nameAr: clinic.ar }, i18n.language)
                      : null;
                    const patientResolved = resolvePatientListLabel({
                      patientId: o.patientId,
                      patientMrn: o.patientMrn,
                      patientName: o.patientName,
                      registryLabel: patientLabel.get(o.patientId),
                    });
                    const rowOpenable = canOpenOperation(o);
                    return (
                      <div
                        key={o.id}
                        className={cn(
                          "rounded-lg border bg-card p-3",
                          rowOpenable && "cursor-pointer touch-manipulation active:bg-muted/40",
                        )}
                        role={rowOpenable ? "button" : undefined}
                        tabIndex={rowOpenable ? 0 : undefined}
                        onClick={() => {
                          if (rowOpenable) openEdit(o);
                        }}
                        onKeyDown={(e) => {
                          if (!rowOpenable) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openEdit(o);
                          }
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium ltr-nums">{new Date(o.operationDate).toLocaleString(loc)}</p>
                            {clinicLabel ? <p className="text-xs text-muted-foreground">{clinicLabel}</p> : null}
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <OperationStatusBadge status={o.status ?? "SCHEDULED"} />
                            {o.isContract ? (
                              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                                {t("operations.contractBadge", "Contract · تعاقد")}
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-2 truncate text-sm">{patientResolved.text}</p>
                        <p className="truncate text-xs text-muted-foreground">{formatClinicianDisplayName(o, i18n.language)}</p>
                        {o.financialsVisible ? (
                          <p className="mt-2 text-sm font-medium ltr-nums">
                            {money(o.totalCost, operationCurrency(o))}
                          </p>
                        ) : null}
                        {rowOpenable ? (
                          <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                            <Button type="button" size="sm" variant="secondary" className="flex-1" onClick={() => openEdit(o)}>
                              {canEditOperationForm(o) ? t("operations.edit", "Edit") : t("operations.view", "View")}
                            </Button>
                            {canInvoice && o.financialsVisible ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="flex-1"
                                onClick={() => openOperationInvoice(o)}
                              >
                                <FileText className="me-1 h-3.5 w-3.5" />
                                {t("invoices.generateShort", "Invoice")}
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
              <ResponsiveTable className="hidden sm:block">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <SortableTh
                      label={t("operations.operationDate", "Operation date")}
                      column="operationDate"
                      sortBy={sortBy}
                      sortOrder={sortOrder}
                      onSort={onSort}
                      filterValue={efDate}
                      onFilterChange={setEfDate}
                    />
                    <FilterTh
                      label={t("operations.patient", "Patient")}
                      value={efPatient}
                      onChange={setEfPatient}
                    />
                    <FilterTh
                      label={t("operations.doctor", "Performing doctor")}
                      value={efDoctor}
                      onChange={setEfDoctor}
                    />
                    {showMoneyColumns ? (
                      <>
                        <SortableTh
                          label={t("operations.totalCost", "Total cost ({{currency}})", { currency: tableHeaderCurrency })}
                          column="totalCost"
                          sortBy={sortBy}
                          sortOrder={sortOrder}
                          onSort={onSort}
                          filterValue={efTotal}
                          onFilterChange={setEfTotal}
                        />
                        <SortableTh
                          label={t("operations.downPayment", "Down payment ({{currency}})", { currency: tableHeaderCurrency })}
                          column="downPayment"
                          sortBy={sortBy}
                          sortOrder={sortOrder}
                          onSort={onSort}
                          filterValue={efDown}
                          onFilterChange={setEfDown}
                        />
                        <th className="px-3 py-2 text-start font-medium">
                          {t("operations.paidAmount", "Paid ({{currency}})", { currency: tableHeaderCurrency })}
                        </th>
                        <th className="px-3 py-2 text-start font-medium">
                          {t("operations.balanceDue", "Balance ({{currency}})", { currency: tableHeaderCurrency })}
                        </th>
                      </>
                    ) : null}
                    <SortableTh
                      label={t("operations.status", "Status")}
                      column="status"
                      sortBy={sortBy}
                      sortOrder={sortOrder}
                      onSort={onSort}
                      filterValue={efStatus}
                      onFilterChange={setEfStatus}
                    />
                    <th className="px-3 py-2 text-start font-medium">{t("operations.comments", "Comments")}</th>
                    <th className="px-3 py-2 text-end font-medium">{t("common.actions", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={tableColSpan} className="px-3 py-8 text-center text-muted-foreground">
                        {t("operations.empty", "No operations in this period.")}
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((o) => {
                      const clinic = clinicById.get(o.clinicId);
                      const clinicLabel = clinic ? formatClinicName({ nameEn: clinic.en, nameAr: clinic.ar }, i18n.language) : null;
                      const patientResolved = resolvePatientListLabel({
                        patientId: o.patientId,
                        patientMrn: o.patientMrn,
                        patientName: o.patientName,
                        registryLabel: patientLabel.get(o.patientId),
                      });
                      const rowOpenable = canOpenOperation(o);
                      const rowEditable = canEditOperationForm(o);
                      return (
                        <tr
                          key={o.id}
                          className={`border-b last:border-0 ${rowOpenable ? "cursor-pointer hover:bg-muted/50" : ""}`}
                          role={rowOpenable ? "button" : undefined}
                          tabIndex={rowOpenable ? 0 : undefined}
                          onClick={() => {
                            if (rowOpenable) openEdit(o);
                          }}
                          onKeyDown={(e) => {
                            if (!rowOpenable) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openEdit(o);
                            }
                          }}
                        >
                          <td className="px-3 py-2 align-top">
                            <div>{new Date(o.operationDate).toLocaleString(loc)}</div>
                            {clinicLabel ? (
                              <div className="text-xs text-muted-foreground">{clinicLabel}</div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 align-top">
                            {patientResolved.isIdFallback ? (
                              <span className="font-mono text-xs text-muted-foreground ltr-nums">{patientResolved.text}</span>
                            ) : (
                              patientResolved.text
                            )}
                          </td>
                          <td className="px-3 py-2 align-top">{formatClinicianDisplayName(o, i18n.language)}</td>
                          {showMoneyColumns ? (
                            <>
                              <td className="px-3 py-2 align-top ltr-nums">
                                {o.financialsVisible ? money(o.totalCost, operationCurrency(o)) : "—"}
                              </td>
                              <td className="px-3 py-2 align-top ltr-nums">
                                {o.financialsVisible ? money(o.downPayment, operationCurrency(o)) : "—"}
                              </td>
                              <td className="px-3 py-2 align-top">
                                {o.financialsVisible ? money(o.paidAmount ?? 0, operationCurrency(o)) : "—"}
                              </td>
                              <td className="px-3 py-2 align-top">
                                {o.financialsVisible
                                  ? money(o.balanceDue ?? o.totalCost - (o.paidAmount ?? 0), operationCurrency(o))
                                  : "—"}
                              </td>
                            </>
                          ) : null}
                          <td className="px-3 py-2 align-top">
                            <div className="flex flex-col gap-1">
                              <OperationStatusBadge status={o.status ?? "SCHEDULED"} />
                              {o.isContract ? (
                                <span className="w-fit rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                                  {t("operations.contractBadge", "Contract · تعاقد")}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="max-w-[200px] px-3 py-2 align-top text-muted-foreground">
                            {o.comments?.trim() || "—"}
                          </td>
                          <td className="px-3 py-2 align-top text-end" onClick={(e) => e.stopPropagation()}>
                            {operationShowsBookedRowActions(o.status ?? "BOOKED") ? (
                              <div className="flex flex-wrap justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={statusMut.isPending || editMut.isPending}
                                  onClick={() => openEdit(o)}
                                >
                                  {t("operations.edit", "Edit")}
                                </Button>
                                {canInvoice && o.financialsVisible ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openOperationInvoice(o)}
                                  >
                                    <FileText className="me-1 h-3.5 w-3.5" />
                                    {t("invoices.generateShort", "Invoice")}
                                  </Button>
                                ) : null}
                                {canCompleteOperation ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={statusMut.isPending}
                                    onClick={() => setCompletePromptOp(o)}
                                  >
                                    {t("operations.markCompleted", "Mark completed")}
                                  </Button>
                                ) : null}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive"
                                  disabled={statusMut.isPending}
                                  onClick={() => setCancelConfirmOp(o)}
                                >
                                  {t("operations.markCancelled", "Cancel")}
                                </Button>
                              </div>
                            ) : o.status === "COMPLETED" && rowOpenable ? (
                              <div className="flex flex-wrap justify-end gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  disabled={statusMut.isPending || editMut.isPending}
                                  onClick={() => openEdit(o)}
                                >
                                  {rowEditable ? t("operations.edit", "Edit") : t("operations.view", "View")}
                                </Button>
                                {canInvoice && o.financialsVisible ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openOperationInvoice(o)}
                                  >
                                    <FileText className="me-1 h-3.5 w-3.5" />
                                    {t("invoices.generateShort", "Invoice")}
                                  </Button>
                                ) : null}
                              </div>
                            ) : !canDeleteOps ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : null}
                            {canDeleteOps ? (
                              <div className="mt-1 flex justify-end">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive"
                                  data-testid="operation-delete"
                                  disabled={deleteOperationMut.isPending}
                                  onClick={() => setDeleteConfirmOp(o)}
                                >
                                  <Trash2 className="me-1 h-3.5 w-3.5" />
                                  {t("operations.delete", "Delete")}
                                </Button>
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
              </ResponsiveTable>
              <TablePagination
                page={page}
                pageSize={pageSize}
                total={opTotal}
                totalPages={opTotalPages}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
              />
            </>
          )}
        </CardContent>
      </Card>

      {invoiceOperation && canInvoice && invoiceOperation.financialsVisible ? (
        <GenerateInvoiceDialog
          open={editInvoiceOpen}
          onOpenChange={(open) => {
            if (!open) closeInvoiceDialog();
            else setEditInvoiceOpen(true);
          }}
          clinicId={invoiceOperation.clinicId}
          operationId={invoiceOperation.id}
          patientName={
            invoiceOperation.patientName ??
            resolvePatientListLabel({
              patientId: invoiceOperation.patientId,
              patientMrn: invoiceOperation.patientMrn,
              patientName: invoiceOperation.patientName,
            }).text
          }
          defaultPurpose={t("operations.procedureFee", "Procedure fee")}
          defaultAmount={invoiceOperation.paidAmount > 0 ? invoiceOperation.paidAmount : invoiceOperation.totalCost}
          defaultCurrency={invoiceOperation.feeCurrency ?? resolveClinicCurrency(invoiceOperation.clinicId)}
        />
      ) : null}
    </div>
  );
}
