import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Pencil, Receipt } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FilterTh, SortableTh } from "@/components/sortable-th";
import { type SortOrder } from "@/components/sort-utils";
import { toggleSort } from "@/components/sort-utils";
import { ResponsiveTable } from "@/components/responsive-table";
import { TablePagination } from "@/components/table-pagination";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { DocumentViewerOverlay } from "@/components/document-viewer-overlay";
import { CreateActionButton } from "@/components/create-action-button";
import { BaseCurrencySelect } from "@/components/base-currency-select";
import { ValidationIssuesDialog } from "@/components/validation-issues-dialog";
import { Badge } from "@/components/ui/badge";
import { DocumentPickButton } from "@/components/document-pick-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClinicsQuery, useExpensesQuery } from "@/lib/api-hooks";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import type { ExpenseDto } from "@/lib/api-types";
import { ApiError, apiFetchBlob, apiPatch, apiPatchFormData, apiPostFormData } from "@/lib/http";
import { canEditExpenses, canEditPendingExpense } from "@/lib/expense-edit-policy";
import { columnFilterIncludes } from "@/lib/utils";
import {
  formatClinicName,
  formatExpenseCategory,
  formatExpenseStatus,
  localeForLanguage,
} from "@/lib/locale-display";
import { defaultMonthRange } from "@/stores/date-range-store";
import { useValidationIssuesDialog } from "@/hooks/use-validation-issues-dialog";
import { collectExpenseSubmitIssues } from "@/lib/create-form-validation";
import { formatMoneyAmount } from "@/lib/money-display";
import { useClinicCurrencyResolver } from "@/lib/use-clinic-currency-resolver";
import { useOrgBaseCurrency } from "@/lib/use-org-base-currency";
import { useAuthStore } from "@/stores/auth-store";
import {
  filterActionsClassName,
  filterFieldClassName,
  filterToolbarClassName,
  nativeSelectClassName,
} from "@/lib/form-control-styles";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

/** Proof files over this size are refused before upload (same 15 MB rule as before the SDK picker). */
const EXPENSE_PROOF_MAX_BYTES = 15 * 1024 * 1024;

function expenseDateInputValue(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function dateInputToIso(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00`).toISOString();
}

export function ExpensesPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const navTabKeys = useAuthStore((s) => s.user?.navTabKeys);
  const navTabAccessModes = useAuthStore((s) => s.user?.navTabAccessModes);
  const canMutateExpense = canEditExpenses(role, navTabKeys, navTabAccessModes);
  const initialRange = useMemo(() => defaultMonthRange(), []);
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [filterClinicId, setFilterClinicId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState("incurredAt");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const { data: expData, isPending, isError, error } = useExpensesQuery({
    page,
    pageSize,
    sortBy,
    sortOrder,
    from,
    to,
    clinicId: filterClinicId || undefined,
  });

  const onSort = (column: string) => {
    const next = toggleSort(sortBy, sortOrder, column);
    setSortBy(next.sortBy);
    setSortOrder(next.sortOrder);
    setPage(1);
  };
  const expenses = useMemo(() => expData?.items ?? [], [expData?.items]);
  const expTotal = expData?.total ?? 0;
  const expTotalPages = expData?.totalPages ?? 1;
  const { data: clinics = [] } = useClinicsQuery();
  const orgBaseCurrency = useOrgBaseCurrency();
  const resolveClinicCurrency = useClinicCurrencyResolver();
  const singleManagedClinic = clinics.length === 1 ? clinics[0]! : null;
  const [clinicId, setClinicId] = useState("");
  const viewerUrlRef = useRef<string | null>(null);
  useSyncOnChange([singleManagedClinic?.id], () => {
    if (singleManagedClinic) {
      setClinicId(singleManagedClinic.id);
      setFilterClinicId(singleManagedClinic.id);
    }
  });

  useEffect(() => {
    return () => {
      if (viewerUrlRef.current) {
        URL.revokeObjectURL(viewerUrlRef.current);
        viewerUrlRef.current = null;
      }
    };
  }, []);

  const closeProofViewer = () => {
    if (viewerUrlRef.current) {
      URL.revokeObjectURL(viewerUrlRef.current);
      viewerUrlRef.current = null;
    }
    setProofViewer(null);
  };
  const [category, setCategory] = useState("UTILITIES");
  const [vendor, setVendor] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseCurrency, setExpenseCurrency] = useState<string>(orgBaseCurrency);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofViewer, setProofViewer] = useState<{ filename: string; url: string; contentType: string } | null>(null);
  const validation = useValidationIssuesDialog({ intent: "submit" });
  const [efCategory, setEfCategory] = useState("");
  const [efVendor, setEfVendor] = useState("");
  const [efAmount, setEfAmount] = useState("");
  const [efStatus, setEfStatus] = useState("");
  const [efDate, setEfDate] = useState("");
  const [efProof, setEfProof] = useState("");
  const [detail, setDetail] = useState<ExpenseDto | null>(null);
  const [editExpense, setEditExpense] = useState<ExpenseDto | null>(null);
  const [editClinicId, setEditClinicId] = useState("");
  const [editCategory, setEditCategory] = useState("UTILITIES");
  const [editVendor, setEditVendor] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editCurrency, setEditCurrency] = useState<string>(orgBaseCurrency);
  const [editIncurredDate, setEditIncurredDate] = useState("");
  const [editProofFile, setEditProofFile] = useState<File | null>(null);
  const editValidation = useValidationIssuesDialog({ intent: "submit" });
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  const clinicById = useMemo(() => new Map(clinics.map((c) => [c.id, c])), [clinics]);
  const createClinicCurrency = resolveClinicCurrency(clinicId || singleManagedClinic?.id);
  const editClinicCurrency = resolveClinicCurrency(editClinicId || editExpense?.clinicId);
  const displayCurrency = resolveClinicCurrency(filterClinicId || clinicId || singleManagedClinic?.id);

  useSyncOnChange([createClinicCurrency], () => {
    setExpenseCurrency(createClinicCurrency);
  });

  const clinicLabelForExpense = (e: ExpenseDto) => {
    const c = clinicById.get(e.clinicId);
    return c ? formatClinicName(c, i18n.language) : e.clinicId;
  };

  const createMut = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("clinicId", clinicId);
      fd.append("category", category);
      if (vendor.trim()) fd.append("vendorName", vendor.trim());
      fd.append("amount", String(Number.parseFloat(amount)));
      fd.append("currency", expenseCurrency);
      fd.append("incurredAt", new Date().toISOString());
      if (proofFile) fd.append("proof", proofFile);
      return apiPostFormData<unknown>("/api/v1/expenses", fd);
    },
    onSuccess: () => {
      validation.clear();
      setSubmitConfirmOpen(false);
      toast.success(t("expenses.submittedPending", "Expense submitted and pending approval."));
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
      setAmount("");
      setVendor("");
      setProofFile(null);
    },
    onError: (e: unknown) => {
      validation.showError(e);
    },
  });

  const handleSubmitExpense = () => {
    const issues = collectExpenseSubmitIssues({ clinicId, amount, proofFile }, t);
    if (issues.length > 0) {
      validation.showIssues(issues);
      return;
    }
    setSubmitConfirmOpen(true);
  };

  const submitClinicLabel = useMemo(() => {
    const c = clinicById.get(clinicId);
    return c ? formatClinicName(c, i18n.language) : clinicId;
  }, [clinicById, clinicId, i18n.language]);

  const loc = localeForLanguage(i18n.language);
  const money = (n: number, currency?: string) => formatMoneyAmount(n, currency ?? displayCurrency, loc);

  const parsedSubmitAmount = Number.parseFloat(amount);
  const submitConfirmDetails = (
    <dl className="space-y-3">
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("expenses.clinic")}</dt>
        <dd className="font-medium">{submitClinicLabel}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("expenses.category")}</dt>
        <dd className="font-medium">{formatExpenseCategory(category, t)}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("expenses.vendor")}</dt>
        <dd className="font-medium">{vendor.trim() || "—"}</dd>
      </div>
      <div className="rounded-md border border-border bg-background px-3 py-2">
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("expenses.amount")}</dt>
        <dd className="text-xl font-semibold ltr-nums">
          {Number.isFinite(parsedSubmitAmount) ? money(parsedSubmitAmount, expenseCurrency) : amount}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("expenses.proof")}</dt>
        <dd className="font-medium">{proofFile?.name ?? t("expenses.noProof", "No file attached")}</dd>
      </div>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("expenses.status")}</dt>
        <dd>
          <Badge variant="secondary">{formatExpenseStatus("PENDING", t)}</Badge>
        </dd>
      </div>
    </dl>
  );

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) =>
      apiPatch<unknown>(`/api/v1/expenses/${id}/status`, { status }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
    },
  });

  const closeEditExpense = () => {
    setEditExpense(null);
    setEditProofFile(null);
    editValidation.clear();
  };

  const openEditExpense = (e: ExpenseDto) => {
    setDetail(null);
    setEditExpense(e);
    setEditClinicId(e.clinicId);
    setEditCategory(e.category);
    setEditVendor(e.vendorName ?? "");
    setEditAmount(String(e.amount));
    setEditCurrency(e.currency);
    setEditIncurredDate(expenseDateInputValue(e.incurredAt));
    setEditProofFile(null);
    editValidation.clear();
  };

  const handleExpenseRowActivate = (e: ExpenseDto) => {
    if (canEditPendingExpense(e, role, navTabKeys, navTabAccessModes)) {
      openEditExpense(e);
      return;
    }
    setDetail(e);
  };

  const editMut = useMutation({
    mutationFn: () => {
      if (!editExpense) throw new Error("No expense selected");
      const fd = new FormData();
      fd.append("clinicId", editClinicId);
      fd.append("category", editCategory);
      fd.append("vendorName", editVendor.trim());
      fd.append("amount", String(Number.parseFloat(editAmount)));
      fd.append("currency", editCurrency);
      fd.append("incurredAt", dateInputToIso(editIncurredDate));
      if (editProofFile) fd.append("proof", editProofFile);
      return apiPatchFormData<ExpenseDto>(`/api/v1/expenses/${editExpense.id}`, fd);
    },
    onSuccess: () => {
      editValidation.clear();
      toast.success(t("expenses.editSuccess", "Expense updated."));
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
      closeEditExpense();
    },
    onError: (e: unknown) => {
      editValidation.showError(e);
    },
  });

  const handleSaveEditExpense = () => {
    const issues = collectExpenseSubmitIssues(
      { clinicId: editClinicId, amount: editAmount, proofFile: editProofFile },
      t,
    );
    if (!editIncurredDate.trim()) {
      issues.push(t("expenses.errorDateRequired", "Enter a date."));
    }
    if (issues.length > 0) {
      editValidation.showIssues(issues);
      return;
    }
    editMut.mutate();
  };

  const filteredExpenses = useMemo(() => {
    const memoLocale = localeForLanguage(i18n.language);
    const formatMoney = (x: number, currency: string) => formatMoneyAmount(x, currency, memoLocale);
    return expenses.filter((e) => {
      if (efCategory.trim() && !columnFilterIncludes(formatExpenseCategory(e.category, t), efCategory)) return false;
      if (efVendor.trim() && !columnFilterIncludes(e.vendorName ?? "", efVendor)) return false;
      if (efAmount.trim()) {
        const hay = `${e.amount} ${formatMoney(e.amount, e.currency)}`;
        if (!columnFilterIncludes(hay, efAmount)) return false;
      }
      if (efStatus.trim() && !columnFilterIncludes(formatExpenseStatus(e.status, t), efStatus)) return false;
      if (efDate.trim()) {
        const ds = new Date(e.incurredAt).toLocaleDateString(memoLocale);
        if (!columnFilterIncludes(ds, efDate) && !columnFilterIncludes(e.incurredAt, efDate)) return false;
      }
      if (efProof.trim()) {
        const proofHay = e.hasProof ? "yes y view download proof file" : "no none —";
        if (!columnFilterIncludes(proofHay, efProof)) return false;
      }
      return true;
    });
  }, [expenses, efCategory, efVendor, efAmount, efStatus, efDate, efProof, i18n.language, t]);
  const selectedPeriodTotal = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);

  const viewProof = async (id: string, filename: string | null) => {
    try {
      const { blob, contentType } = await apiFetchBlob(`/api/v1/expenses/${id}/proof`);
      const url = URL.createObjectURL(blob);
      if (viewerUrlRef.current) URL.revokeObjectURL(viewerUrlRef.current);
      viewerUrlRef.current = url;
      setProofViewer({ filename: filename?.trim() || "expense-proof", url, contentType });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e));
    }
  };

  const downloadProof = async (id: string, filename: string | null) => {
    try {
      const { blob } = await apiFetchBlob(`/api/v1/expenses/${id}/proof`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename?.trim() || "expense-proof";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-6">
      <ValidationIssuesDialog {...validation.dialogProps} />
      <ValidationIssuesDialog {...editValidation.dialogProps} />
      <ConfirmDialog
        open={submitConfirmOpen}
        onOpenChange={(open) => !createMut.isPending && setSubmitConfirmOpen(open)}
        title={t("expenses.confirmSubmitTitle", "Submit this expense?")}
        description={t(
          "expenses.confirmSubmitBody",
          "Review the details below. After you confirm, the expense will be created and remain pending until it is approved.",
        )}
        confirmLabel={t("expenses.confirmSubmitAction", "Submit expense")}
        cancelLabel={t("common.cancel", "Cancel")}
        pending={createMut.isPending}
        variant="default"
        icon={<Receipt className="h-5 w-5" aria-hidden />}
        onConfirm={() => createMut.mutate()}
        details={submitConfirmDetails}
      />
      {proofViewer ? (
        <DocumentViewerOverlay
          fileName={proofViewer.filename}
          url={proofViewer.url}
          contentType={proofViewer.contentType}
          onClose={closeProofViewer}
          headerActions={
            <Button type="button" variant="outline" size="sm" asChild>
              <a href={proofViewer.url} download={proofViewer.filename}>
                {t("expenses.downloadProof", "Download")}
              </a>
            </Button>
          }
        />
      ) : null}

      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t("expenses.title")}</h1>
        <p className="text-sm text-muted-foreground sm:text-base">{t("expenses.subtitle")}</p>
      </div>

      {isError ? <p className="text-sm text-destructive">{error instanceof Error ? error.message : t("common.error")}</p> : null}

      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="min-w-0 lg:max-w-2xl">
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-medium">{t("expenses.reportingScope", "Reporting scope")}</CardTitle>
            <CardDescription className="text-xs">
              {t(
                "expenses.reportingScopeHint",
                "Choose a date range and clinic scope for the expenses ledger.",
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className={`${filterToolbarClassName} pb-4`}>
            <div className={filterFieldClassName}>
              <Label className="text-xs">{t("expenses.from", "From")}</Label>
              <Input className="ltr-nums" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
            </div>
            <div className={filterFieldClassName}>
              <Label className="text-xs">{t("expenses.to", "To")}</Label>
              <Input className="ltr-nums" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
            </div>
            <div className={filterFieldClassName}>
              <Label className="text-xs">{t("expenses.clinicScope", "Clinic scope")}</Label>
              {singleManagedClinic ? (
                <p className="flex min-h-11 items-center rounded-md border border-input bg-muted/40 px-2 text-sm">
                  {formatClinicName(singleManagedClinic, i18n.language)}
                </p>
              ) : (
                <select
                  className={nativeSelectClassName}
                  value={filterClinicId}
                  onChange={(e) => {
                    setFilterClinicId(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">{t("expenses.allClinics", "All clinics")}</option>
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatClinicName(c, i18n.language)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className={filterActionsClassName}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-11 w-full min-[420px]:w-auto"
                onClick={() => {
                  const r = defaultMonthRange();
                  setFrom(r.from);
                  setTo(r.to);
                  setPage(1);
                }}
              >
                {t("expenses.thisMonth", "This month")}
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1 pt-4">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Receipt className="h-4 w-4 text-rose-500" />
              {t("expenses.periodTotal", "Total expenses")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 pb-4 pt-0">
            <p className="text-lg font-semibold ltr-nums">{money(selectedPeriodTotal, displayCurrency)}</p>
            <p className="text-xs text-muted-foreground ltr-nums">
              {from} → {to}
            </p>
          </CardContent>
        </Card>
      </div>

      {canMutateExpense ? (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("expenses.add")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-2">
            <Label required>{t("expenses.clinic")}</Label>
            {singleManagedClinic ? (
              <p className="flex min-h-10 items-center rounded-md border border-input bg-muted/40 px-3 py-2 text-sm">
                {formatClinicName(singleManagedClinic, i18n.language)}
              </p>
            ) : (
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={clinicId}
                onChange={(e) => {
                  setClinicId(e.target.value);
                  setExpenseCurrency(resolveClinicCurrency(e.target.value || undefined));
                }}
              >
                <option value="">{t("expenses.pickClinic")}</option>
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatClinicName(c, i18n.language)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="space-y-2">
            <Label>{t("expenses.category")}</Label>
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {formatExpenseCategory(c, t)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>{t("expenses.vendor")}</Label>
            <Input value={vendor} onChange={(e) => setVendor(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label required>{t("expenses.amount", "Amount ({{currency}})", { currency: expenseCurrency })}</Label>
            <Input className="ltr-nums" value={amount} onChange={(e) => setAmount(e.target.value)} type="number" min="0" step="0.01" />
          </div>
          <div className="space-y-2">
            <Label>{t("expenses.currency", "Currency")}</Label>
            <BaseCurrencySelect value={expenseCurrency} onChange={setExpenseCurrency} />
            <p className="text-xs text-muted-foreground">
              {t("expenses.currencyHint", "Defaults to the clinic currency ({{currency}}).", {
                currency: createClinicCurrency,
              })}
            </p>
          </div>
          <div className="space-y-2 sm:col-span-2 lg:col-span-5">
            <Label>{t("expenses.paymentProof")}</Label>
            <div>
              <DocumentPickButton
                slot="EXPENSE_PROOF"
                docName={t("expenses.paymentProof")}
                maxBytes={EXPENSE_PROOF_MAX_BYTES}
                onTooLarge={(msg) => { validation.showIssues([msg]); setProofFile(null); }}
                onFiles={(files) => { validation.clear(); setProofFile(files[0] ?? null); }}
              />
            </div>
            <p className="text-xs text-muted-foreground">{t("expenses.paymentProofHint")}</p>
            {proofFile ? (
              <p className="text-xs text-muted-foreground">
                {t("expenses.selectedFile")}: <span className="font-medium text-foreground">{proofFile.name}</span>
              </p>
            ) : null}
          </div>
          <div className="flex items-end">
            <CreateActionButton
              type="button"
              disabled={createMut.isPending}
              onClick={handleSubmitExpense}
            >
              {t("expenses.submit")}
            </CreateActionButton>
          </div>
          {validation.formErr ? <p className="text-sm text-destructive sm:col-span-full">{validation.formErr}</p> : null}
        </CardContent>
      </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">{t("expenses.ledger")}</CardTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            disabled={!efCategory.trim() && !efVendor.trim() && !efAmount.trim() && !efStatus.trim() && !efDate.trim() && !efProof.trim()}
            onClick={() => {
              setEfCategory("");
              setEfVendor("");
              setEfAmount("");
              setEfStatus("");
              setEfDate("");
              setEfProof("");
            }}
          >
            {t("patients.clearFilters")}
          </Button>
        </CardHeader>
        <CardContent>
          <ResponsiveTable>
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-muted/60">
                <tr>
                  <SortableTh
                    label={t("expenses.category")}
                    column="category"
                    sortBy={sortBy}
                    sortOrder={sortOrder}
                    onSort={onSort}
                    filterValue={efCategory}
                    onFilterChange={setEfCategory}
                  />
                  <SortableTh
                    label={t("expenses.vendor")}
                    column="vendorName"
                    sortBy={sortBy}
                    sortOrder={sortOrder}
                    onSort={onSort}
                    filterValue={efVendor}
                    onFilterChange={setEfVendor}
                  />
                  <SortableTh
                    label={t("expenses.amount")}
                    column="amount"
                    sortBy={sortBy}
                    sortOrder={sortOrder}
                    onSort={onSort}
                    filterValue={efAmount}
                    onFilterChange={setEfAmount}
                  />
                  <SortableTh
                    label={t("expenses.status")}
                    column="status"
                    sortBy={sortBy}
                    sortOrder={sortOrder}
                    onSort={onSort}
                    filterValue={efStatus}
                    onFilterChange={setEfStatus}
                  />
                  <SortableTh
                    label={t("expenses.date")}
                    column="incurredAt"
                    sortBy={sortBy}
                    sortOrder={sortOrder}
                    onSort={onSort}
                    filterValue={efDate}
                    onFilterChange={setEfDate}
                  />
                  <FilterTh label={t("expenses.proof")} value={efProof} onChange={setEfProof} />
                  <th className="align-top px-2 py-2 text-xs font-medium text-muted-foreground">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {isPending ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                      {t("common.loading")}
                    </td>
                  </tr>
                ) : null}
                {!isPending &&
                  filteredExpenses.map((e) => {
                    const rowEditable = canEditPendingExpense(e, role, navTabKeys, navTabAccessModes);
                    return (
                    <tr
                      key={e.id}
                      className={`border-t border-border ${rowEditable ? "cursor-pointer hover:bg-muted/50" : "cursor-pointer hover:bg-muted/50"}`}
                      onClick={() => handleExpenseRowActivate(e)}
                    >
                      <td className="px-3 py-2">
                        <button type="button" className="rounded text-start font-medium hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" onClick={(ev) => { ev.stopPropagation(); handleExpenseRowActivate(e); }}>
                          {formatExpenseCategory(e.category, t)}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{e.vendorName ?? "—"}</td>
                      <td className="px-3 py-2 ltr-nums">{money(e.amount, e.currency)}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={e.status === "APPROVED" ? "default" : "secondary"}
                          className={e.status === "REJECTED" ? "border-destructive/60 text-destructive" : undefined}
                        >
                          {formatExpenseStatus(e.status, t)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 ltr-nums text-xs text-muted-foreground">
                        {new Date(e.incurredAt).toLocaleDateString(localeForLanguage(i18n.language))}
                      </td>
                      <td className="px-3 py-2" onClick={(ev) => ev.stopPropagation()}>
                        {e.hasProof ? (
                          <div className="flex flex-wrap gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 gap-1 text-xs"
                              onClick={() => void viewProof(e.id, e.proofOriginalName)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden />
                              {t("expenses.viewProof", "View")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-8 text-xs"
                              onClick={() => void downloadProof(e.id, e.proofOriginalName)}
                            >
                              {t("expenses.downloadProof", "Download")}
                            </Button>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-end" onClick={(ev) => ev.stopPropagation()}>
                        {e.status === "PENDING" ? (
                          <div className="flex flex-wrap justify-end gap-1">
                            {rowEditable ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 gap-1 text-xs"
                                onClick={() => openEditExpense(e)}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden />
                                {t("operations.edit", "Edit")}
                              </Button>
                            ) : null}
                            {canMutateExpense ? (
                              <>
                            <Button size="sm" variant="secondary" onClick={() => statusMut.mutate({ id: e.id, status: "APPROVED" })}>
                              {t("expenses.approve")}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => statusMut.mutate({ id: e.id, status: "REJECTED" })}>
                              {t("expenses.reject")}
                            </Button>
                              </>
                            ) : null}
                          </div>
                        ) : (
                          <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setDetail(e)}>
                            {t("common.view", "View")}
                          </Button>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                {!isPending && expenses.length > 0 && filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">
                      {t("expenses.noLedgerMatch", "No rows match the column filters.")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </ResponsiveTable>
          <TablePagination
            page={page}
            pageSize={pageSize}
            total={expTotal}
            totalPages={expTotalPages}
            disabled={isPending}
            onPageChange={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      <Dialog open={Boolean(editExpense)} onOpenChange={(o) => !o && !editMut.isPending && closeEditExpense()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("expenses.editTitle", "Edit expense")}</DialogTitle>
          </DialogHeader>
          {editExpense ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <p className="text-sm text-muted-foreground sm:col-span-2">
                {t("expenses.editPendingHint", "Pending expenses can be corrected before approval.")}
              </p>
              <div className="space-y-2 sm:col-span-2">
                <Label required>{t("expenses.clinic")}</Label>
                {singleManagedClinic ? (
                  <p className="flex min-h-10 items-center rounded-md border border-input bg-muted/40 px-3 py-2 text-sm">
                    {formatClinicName(singleManagedClinic, i18n.language)}
                  </p>
                ) : (
                  <select
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={editClinicId}
                    onChange={(ev) => {
                      setEditClinicId(ev.target.value);
                      setEditCurrency(resolveClinicCurrency(ev.target.value || undefined));
                    }}
                  >
                    <option value="">{t("expenses.pickClinic")}</option>
                    {clinics.map((c) => (
                      <option key={c.id} value={c.id}>
                        {formatClinicName(c, i18n.language)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="space-y-2">
                <Label>{t("expenses.category")}</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={editCategory}
                  onChange={(ev) => setEditCategory(ev.target.value)}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {formatExpenseCategory(c, t)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("expenses.date")}</Label>
                <Input
                  className="h-10 ltr-nums"
                  type="date"
                  value={editIncurredDate}
                  onChange={(ev) => setEditIncurredDate(ev.target.value)}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("expenses.vendor")}</Label>
                <Input value={editVendor} onChange={(ev) => setEditVendor(ev.target.value)} />
              </div>
              <div className="space-y-2">
                <Label required>{t("expenses.amount", "Amount ({{currency}})", { currency: editCurrency })}</Label>
                <Input
                  className="ltr-nums"
                  value={editAmount}
                  onChange={(ev) => setEditAmount(ev.target.value)}
                  type="number"
                  min="0"
                  step="0.01"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("expenses.currency", "Currency")}</Label>
                <BaseCurrencySelect value={editCurrency} onChange={setEditCurrency} />
                <p className="text-xs text-muted-foreground">
                  {t("expenses.currencyHint", "Defaults to the clinic currency ({{currency}}).", {
                    currency: editClinicCurrency,
                  })}
                </p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("expenses.paymentProof")}</Label>
                {editExpense.hasProof ? (
                  <p className="text-xs text-muted-foreground">
                    {t("expenses.currentProof", "Current file")}:{" "}
                    <span className="font-medium text-foreground">{editExpense.proofOriginalName ?? t("expenses.proof")}</span>
                  </p>
                ) : null}
                <div>
                  <DocumentPickButton
                    slot="EXPENSE_PROOF"
                    docName={t("expenses.paymentProof")}
                    maxBytes={EXPENSE_PROOF_MAX_BYTES}
                    onTooLarge={(msg) => { editValidation.showIssues([msg]); setEditProofFile(null); }}
                    onFiles={(files) => { editValidation.clear(); setEditProofFile(files[0] ?? null); }}
                  />
                </div>
                {editProofFile ? (
                  <p className="text-xs text-muted-foreground">
                    {t("expenses.selectedFile")}: <span className="font-medium text-foreground">{editProofFile.name}</span>
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {editExpense.hasProof
                    ? t("expenses.replaceProofHint", "Upload a new file to replace the existing proof.")
                    : t("expenses.paymentProofHint")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="button" disabled={editMut.isPending} onClick={handleSaveEditExpense}>
                  {t("expenses.saveChanges", "Save changes")}
                </Button>
                <Button type="button" variant="outline" disabled={editMut.isPending} onClick={closeEditExpense}>
                  {t("common.cancel", "Cancel")}
                </Button>
              </div>
              {editValidation.formErr ? (
                <p className="text-sm text-destructive sm:col-span-2">{editValidation.formErr}</p>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detail)} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("expenses.detailTitle")}</DialogTitle>
          </DialogHeader>
          {detail ? (
            <dl className="space-y-3 text-sm">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.clinic")}</dt>
                <dd className="font-medium">{clinicLabelForExpense(detail)}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.category")}</dt>
                <dd className="font-medium">{formatExpenseCategory(detail.category, t)}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.vendor")}</dt>
                <dd className="font-medium">{detail.vendorName?.trim() || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.amount")}</dt>
                <dd className="font-medium ltr-nums">{money(detail.amount, detail.currency)}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.status")}</dt>
                <dd>
                  <Badge
                    variant={detail.status === "APPROVED" ? "default" : "secondary"}
                    className={detail.status === "REJECTED" ? "border-destructive/60 text-destructive" : undefined}
                  >
                    {formatExpenseStatus(detail.status, t)}
                  </Badge>
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.date")}</dt>
                <dd className="font-medium ltr-nums">
                  {new Date(detail.incurredAt).toLocaleString(localeForLanguage(i18n.language))}
                </dd>
              </div>
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.proof")}</dt>
                <dd>
                  {detail.hasProof ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs"
                        onClick={() => void viewProof(detail.id, detail.proofOriginalName)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden />
                        {t("expenses.viewProof")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs"
                        onClick={() => void downloadProof(detail.id, detail.proofOriginalName)}
                      >
                        {t("expenses.downloadProof")}
                      </Button>
                      {detail.proofOriginalName?.trim() ? (
                        <span className="self-center text-xs text-muted-foreground">{detail.proofOriginalName}</span>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">{t("expenses.noProof")}</span>
                  )}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="min-w-28 shrink-0 text-muted-foreground">{t("expenses.entryId")}</dt>
                <dd className="font-mono text-xs text-muted-foreground">{detail.id}</dd>
              </div>
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
