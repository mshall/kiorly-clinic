import { CompensationFields } from "@/features/hr/compensation-kit";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { PasswordInput } from "@/components/password-input";
import { ResponsiveTable } from "@/components/responsive-table";
import { TablePagination } from "@/components/table-pagination";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SearchInput } from "@/components/search-input";
import { Input } from "@/components/ui/input";
import { nativeSelectClassName } from "@/lib/form-control-styles";
import { Label } from "@/components/ui/label";
import { useClinicsQuery } from "@/lib/api-hooks";
import { BaseCurrencySelect } from "@/components/base-currency-select";
import { apiDelete, apiGet, apiPatch, apiPost, ApiError } from "@/lib/http";
import { formatEmployeeName } from "@/lib/employee-display";
import { formatClinicName, formatEmploymentType, formatUserRole } from "@/lib/locale-display";
import type { Paginated } from "@/lib/paginated";
import {
  apiErrorMessage,
  isClinicRequiredUserRole,
  isOrgWideUserRole,
  ORG_USER_ROLES,
  orgUserRolesForCreate,
  orgUserRolesForEdit,
} from "@/features/platform/platform-shared";
import { useOrgBaseCurrency } from "@/lib/use-org-base-currency";
import {
  ORG_USER_PASSWORD_MIN_LENGTH,
} from "@/features/platform/org-user-form-validation";
import { AdminOrgUserDeleteConfirmDialog, type OrgUserDeleteTarget } from "@/features/admin/admin-org-user-delete-confirm-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ValidationIssuesDialog } from "@/components/validation-issues-dialog";
import { useAuthStore } from "@/stores/auth-store";
import { useValidationIssuesDialog } from "@/hooks/use-validation-issues-dialog";
import { collectOrgUserCreateIssues } from "@/lib/create-form-validation";
import { OrgUserPermissionsEditor } from "@/features/admin/org-user-permissions-editor";
import { mapApiRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

type OrgUserRow = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  createdAt: string;
  deactivatedAt?: string | null;
  deletedAt?: string | null;
  archived?: boolean;
  clinicIds: string[];
  clinics: { id: string; nameEn: string }[];
  employeeId: string | null;
  employeeNumber: string | null;
  employeeFirstNameEn: string | null;
  employeeLastNameEn: string | null;
  employeeEmploymentType?: string | null;
  employeeSalaryBase?: number | null;
  employeeSalaryCurrency?: string | null;
  employeeSalaryCurrencyEffective?: string | null;
};

const EMP_TYPE_VALUES = ["FULL_TIME", "PART_TIME", "CONTRACTOR", "LOCUM"] as const;

type UserDetail = OrgUserRow & { tenantId: string | null; tenantName: string | null };

type DialogMode = null | "create" | { edit: string; tab?: "account" | "access" };

export function AdminOrgUsersPanel() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const authUser = useAuthStore((s) => s.user);
  const orgBaseCurrency = useOrgBaseCurrency();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [usersView, setUsersView] = useState<"active" | "archived">("active");
  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const [uEmail, setUEmail] = useState("");
  const [uPassword, setUPassword] = useState("");
  const [uName, setUName] = useState("");
  const [uRole, setURole] = useState<(typeof ORG_USER_ROLES)[number]>("NURSE");
  const [uClinicIds, setUClinicIds] = useState<string[]>([]);
  const [uEmploymentType, setUEmploymentType] = useState<(typeof EMP_TYPE_VALUES)[number]>("FULL_TIME");
  const [uSalaryBase, setUSalaryBase] = useState("");
  const [uSalaryCurrency, setUSalaryCurrency] = useState<string>(orgBaseCurrency);
  const [userErr, setUserErr] = useState<string | null>(null);
  const [legacyUsersApi, setLegacyUsersApi] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [userToDelete, setUserToDelete] = useState<OrgUserDeleteTarget | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const createValidation = useValidationIssuesDialog({ intent: "create" });

  async function fetchLegacyOrgUsers(pageNum: number, size: number, q: string, role: string): Promise<Paginated<OrgUserRow>> {
    const qParam = q.trim() ? `&q=${encodeURIComponent(q.trim())}` : "";
    const first = await apiGet<Paginated<OrgUserRow>>(
      `/api/v1/users?page=1&pageSize=${Math.max(size, 100)}${qParam}`,
    );
    let items = [...first.items];
    if (!q.trim() && first.totalPages > 1) {
      for (let p = 2; p <= first.totalPages; p += 1) {
        const next = await apiGet<Paginated<OrgUserRow>>(
          `/api/v1/users?page=${p}&pageSize=${Math.max(size, 100)}${qParam}`,
        );
        items.push(...next.items);
      }
    }
    if (role) items = items.filter((u) => u.role === role);
    const start = (pageNum - 1) * size;
    const pageItems = items.slice(start, start + size).map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      createdAt: u.createdAt ?? "",
      clinicIds: u.clinicIds ?? [],
      clinics: u.clinics ?? [],
      employeeId: u.employeeId ?? null,
      employeeNumber: u.employeeNumber ?? null,
      employeeFirstNameEn: u.employeeFirstNameEn ?? null,
      employeeLastNameEn: u.employeeLastNameEn ?? null,
    }));
    const total = q.trim() || role ? items.length : first.total;
    const totalPages = Math.max(1, Math.ceil(total / size));
    return {
      items: pageItems,
      total,
      page: pageNum,
      pageSize: size,
      totalPages,
    };
  }

  async function fetchOrgUsers(pageNum: number, size: number, q: string, role: string, archived: boolean) {
    const query = q.trim() ? `&q=${encodeURIComponent(q.trim())}` : "";
    const roleQuery = role ? `&role=${encodeURIComponent(role)}` : "";
    const archivedQuery = archived ? "&archived=true" : "";
    try {
      const data = await apiGet<Paginated<OrgUserRow>>(
        `/api/v1/admin/users?page=${pageNum}&pageSize=${size}${query}${roleQuery}${archivedQuery}`,
      );
      setLegacyUsersApi(false);
      return data;
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) throw err;
      setLegacyUsersApi(true);
      return fetchLegacyOrgUsers(pageNum, size, q, role);
    }
  }

  const editUserId = dialogMode && typeof dialogMode === "object" ? dialogMode.edit : null;
  const editUserTab =
    dialogMode && typeof dialogMode === "object" ? (dialogMode.tab ?? "account") : "account";
  const isCreate = dialogMode === "create";
  const isEdit = Boolean(editUserId);
  const dialogOpen = isCreate || isEdit;
  const isOrgAdmin = authUser?.role === "group_admin";

  const { data: clinics = [] } = useClinicsQuery();

  const usersQuery = useQuery({
    queryKey: ["admin", "org-users", usersView, page, pageSize, search, roleFilter],
    queryFn: () => fetchOrgUsers(page, pageSize, search, roleFilter, usersView === "archived"),
  });

  const userDetailQuery = useQuery({
    queryKey: ["admin", "org-user", editUserId],
    queryFn: () => apiGet<UserDetail>(`/api/v1/admin/users/${editUserId}`),
    enabled: isEdit && Boolean(editUserId),
  });

  const assignableRoles = isCreate
    ? orgUserRolesForCreate(authUser?.role)
    : orgUserRolesForEdit(userDetailQuery.data?.role ?? uRole);

  useSyncOnChange([isEdit, userDetailQuery.data, clinics.length], () => {
    if (!isEdit || !userDetailQuery.data) return;
    const u = userDetailQuery.data;
    setUEmail(u.email);
    setUName(u.displayName);
    setURole(u.role as (typeof ORG_USER_ROLES)[number]);
    setUClinicIds(u.clinicIds);
    setUEmploymentType((u.employeeEmploymentType ?? "FULL_TIME") as (typeof EMP_TYPE_VALUES)[number]);
    setUSalaryBase(u.employeeSalaryBase != null ? String(u.employeeSalaryBase) : "0");
    setUSalaryCurrency(u.employeeSalaryCurrency ?? u.employeeSalaryCurrencyEffective ?? orgBaseCurrency);
    setUPassword("");
  });

  useSyncOnChange([isEdit, userDetailQuery.data?.employeeSalaryCurrency, orgBaseCurrency], () => {
    if (!isEdit || userDetailQuery.data?.employeeSalaryCurrency) return;
    setUSalaryCurrency(orgBaseCurrency);
  });

  useSyncOnChange([uRole], () => {
    if (isOrgWideUserRole(uRole)) {
      setUClinicIds([]);
    }
  });

  const resetCreateForm = () => {
    setUEmail("");
    setUPassword("");
    setUName("");
    setURole("NURSE");
    setUClinicIds([]);
    setUserErr(null);
  };

  const closeDialog = () => {
    setDialogMode(null);
    setUserErr(null);
    setUPassword("");
  };

  const createMut = useMutation({
    mutationFn: () =>
      apiPost("/api/v1/admin/users", {
        email: uEmail.trim(),
        password: uPassword,
        displayName: uName.trim(),
        role: uRole,
        ...(uClinicIds.length ? { clinicIds: uClinicIds } : {}),
      }),
    onSuccess: () => {
      setUserErr(null);
      closeDialog();
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["org-hierarchy"] });
    },
    onError: (e: unknown) => {
      setUserErr(apiErrorMessage(e));
      createValidation.showError(e);
    },
  });

  const patchMut = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        email: uEmail.trim(),
        displayName: uName.trim(),
        role: uRole,
      };
      if (uPassword.length >= 8) body.password = uPassword;
      body.clinicIds = uClinicIds;
      body.employmentType = uEmploymentType;
      body.salaryBase = Number.parseFloat(uSalaryBase);
      body.salaryCurrency = uSalaryCurrency === orgBaseCurrency ? null : uSalaryCurrency;
      return apiPatch(`/api/v1/admin/users/${editUserId}`, body);
    },
    onSuccess: () => {
      setUserErr(null);
      closeDialog();
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["org-hierarchy"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      void qc.invalidateQueries({ queryKey: ["expenses"] });
    },
    onError: (e: unknown) => setUserErr(apiErrorMessage(e)),
  });

  const deleteMut = useMutation({
    mutationFn: (userId: string) => apiDelete(`/api/v1/admin/users/${userId}`),
    onSuccess: () => {
      setUserToDelete(null);
      closeDialog();
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["org-hierarchy"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      toast.success(t("admin.orgUsersArchiveSuccess", "User archived."));
    },
    onError: (e: unknown) => {
      const msg = apiErrorMessage(e);
      setUserErr(msg);
      toast.error(msg);
    },
  });

  const deactivateMut = useMutation({
    mutationFn: (userId: string) =>
      apiPost(`/api/v1/admin/users/${userId}/deactivate`, {
        resignationDate: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      toast.success(t("admin.orgUsersDeactivateSuccess", "User deactivated."));
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const reactivateMut = useMutation({
    mutationFn: (userId: string) =>
      apiPost(`/api/v1/admin/users/${userId}/reactivate`, {
        startDate: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      toast.success(t("admin.orgUsersReactivateSuccess", "User reactivated."));
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const restoreMut = useMutation({
    mutationFn: (userId: string) =>
      apiPost(`/api/v1/admin/users/${userId}/restore`, {
        startDate: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      toast.success(t("admin.orgUsersRestoreSuccess", "User restored."));
    },
    onError: (e: unknown) => toast.error(apiErrorMessage(e)),
  });

  const bulkDeleteMut = useMutation({
    mutationFn: () => {
      if (selectAllMatching) {
        return apiPost<{ ok: true; deleted: number; failed: { id: string; message: string }[] }>(
          "/api/v1/admin/users/bulk-delete",
          {
            all: true,
            search: search.trim() || undefined,
            role: roleFilter || undefined,
          },
        );
      }
      return apiPost<{ ok: true; deleted: number; failed: { id: string; message: string }[] }>(
        "/api/v1/admin/users/bulk-delete",
        { ids: [...selectedIds] },
      );
    },
    onSuccess: (result) => {
      setBulkDeleteOpen(false);
      setSelectedIds(new Set());
      setSelectAllMatching(false);
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["org-hierarchy"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      if (result.failed.length > 0) {
        const lines = result.failed.slice(0, 5).map((f) => `${f.id.slice(0, 8)}…: ${f.message}`);
        toast.error(
          t("admin.orgUsersBulkDeletePartial", "Deleted {{deleted}} user(s). {{failed}} could not be deleted:\n{{details}}", {
            deleted: result.deleted,
            failed: result.failed.length,
            details: lines.join("\n"),
          }),
        );
      } else {
        toast.success(
          t("admin.orgUsersBulkDeleteSuccess", "Deleted {{count}} user(s).", { count: result.deleted }),
        );
      }
    },
    onError: (e: unknown) => {
      toast.error(apiErrorMessage(e));
    },
  });

  const requiresClinicAssignment = isClinicRequiredUserRole(uRole);
  const showClinicAssignment = !isOrgWideUserRole(uRole) && clinics.length > 0;
  const createFormValues = {
    email: uEmail,
    password: uPassword,
    displayName: uName,
    role: uRole,
    clinicIds: uClinicIds,
  };
  const passwordTooShort = isCreate && uPassword.length > 0 && uPassword.length < ORG_USER_PASSWORD_MIN_LENGTH;
  const canSaveEdit =
    Boolean(uEmail.trim()) && Boolean(uName.trim()) && (!requiresClinicAssignment || uClinicIds.length > 0);

  const handleCreateUser = () => {
    if (createMut.isPending) return;
    const issues = collectOrgUserCreateIssues(createFormValues, t);
    if (issues.length > 0) {
      createValidation.showIssues(issues);
      return;
    }
    createMut.mutate();
  };

  const handleSaveUser = () => {
    if (patchMut.isPending) return;
    patchMut.mutate();
  };

  const clinicLabel = useMemo(
    () => (row: OrgUserRow) =>
      row.clinics.length
        ? row.clinics.map((c) => formatClinicName(c, i18n.language)).join(", ")
        : t("admin.orgUsersNoClinics", "—"),
    [i18n.language, t],
  );

  const employeeLabel = useMemo(
    () => (row: OrgUserRow) => {
      if (!row.employeeId || !row.employeeNumber) {
        return t("admin.orgUsersNoEmployee", "Not linked");
      }
      const name = formatEmployeeName(
        {
          firstNameEn: row.employeeFirstNameEn ?? "",
          lastNameEn: row.employeeLastNameEn ?? "",
        },
        i18n.language,
      );
      return name ? `${row.employeeNumber} · ${name}` : row.employeeNumber;
    },
    [i18n.language, t],
  );

  const rows = useMemo(() => usersQuery.data?.items ?? [], [usersQuery.data?.items]);
  const total = usersQuery.data?.total ?? 0;
  const totalPages = usersQuery.data?.totalPages ?? 1;

  const selectablePageIds = useMemo(
    () => rows.filter((r) => r.id !== authUser?.id).map((r) => r.id),
    [rows, authUser?.id],
  );
  const allPageSelected =
    selectablePageIds.length > 0 && selectablePageIds.every((id) => selectedIds.has(id) || selectAllMatching);
  const somePageSelected = selectablePageIds.some((id) => selectedIds.has(id) || selectAllMatching);
  const selectedCount = selectAllMatching
    ? Math.max(0, total - (authUser?.id && rows.some((r) => r.id === authUser.id) ? 1 : 0))
    : selectedIds.size;

  const toggleRow = (id: string, on: boolean) => {
    if (id === authUser?.id) return;
    setSelectAllMatching(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePageAll = () => {
    if (allPageSelected) {
      setSelectAllMatching(false);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        selectablePageIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        selectablePageIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  useSyncOnChange([page, pageSize, search, roleFilter, usersView], () => {
    setSelectAllMatching(false);
    setSelectedIds(new Set());
  }, { skipMount: true });

  const formatWhen = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString() : t("admin.orgUsersNotApplicable", "—");

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{t("admin.tabOrgUsers", "Organization users")}</CardTitle>
            <CardDescription>
              {t(
                "admin.orgUsersHint",
                "Manage login accounts, upgrade or downgrade roles, assign clinics, and customize each user's sidebar permissions.",
              )}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={usersView === "active" ? "default" : "outline"} onClick={() => { setUsersView("active"); setPage(1); }}>
              {t("admin.orgUsersActiveTab", "Active users")}
            </Button>
            <Button type="button" variant={usersView === "archived" ? "default" : "outline"} onClick={() => { setUsersView("archived"); setPage(1); }}>
              {t("admin.orgUsersArchivedTab", "Archived users")}
            </Button>
            {usersView === "active" ? (
              <Button type="button" disabled={legacyUsersApi} onClick={() => { resetCreateForm(); setDialogMode("create"); }}>
                {t("admin.createUser", "Create user")}
              </Button>
            ) : null}
            {!legacyUsersApi && usersView === "active" && selectedCount > 0 ? (
              <Button
                type="button"
                variant="destructive"
                disabled={bulkDeleteMut.isPending}
                onClick={() => setBulkDeleteOpen(true)}
              >
                {t("admin.orgUsersBulkArchive", "Archive selected ({{count}})", { count: selectedCount })}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {legacyUsersApi ? (
            <p className="text-sm text-[hsl(var(--warning))] ">
              {total < 10
                ? t(
                    "admin.orgUsersLegacyApiEmpty",
                    "Only {{count}} users found — the API deploy is still rolling out or demo seed has not finished. Refresh in a few minutes after the GitHub Deploy workflow succeeds.",
                    { count: total },
                  )
                : t(
                    "admin.orgUsersLegacyApi",
                    "Read-only list — full user management will be available after the API deploy completes.",
                  )}
            </p>
          ) : null}
          {usersQuery.isError ? (
            <p className="text-sm text-destructive">
              {usersQuery.error instanceof ApiError
                ? usersQuery.error.message
                : t("common.error")}
            </p>
          ) : null}
          <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="org-users-search">{t("admin.orgUsersSearch", "Search users")}</Label>
              <SearchInput
                id="org-users-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("admin.orgUsersSearchPh", "Email or display name…")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="org-users-role-filter">{t("admin.role", "Role")}</Label>
              <select
                id="org-users-role-filter"
                className={nativeSelectClassName}
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">{t("admin.orgUsersRoleAll", "All roles")}</option>
                {ORG_USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {formatUserRole(r, t)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {usersQuery.isPending ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : (
            <>
              {!legacyUsersApi && allPageSelected && selectablePageIds.length > 0 && total > rows.length ? (
                <p className="text-sm text-muted-foreground">
                  {selectAllMatching ? (
                    <>
                      {t("admin.orgUsersAllMatchingSelected", "All {{count}} users matching this search are selected.", { count: selectedCount })}{" "}
                      <button type="button" className="underline" onClick={() => { setSelectAllMatching(false); setSelectedIds(new Set()); }}>
                        {t("admin.orgUsersClearSelection", "Clear selection")}
                      </button>
                    </>
                  ) : (
                    <>
                      {t("admin.orgUsersSelectAllPrompt", "All {{count}} users on this page are selected.", { count: selectablePageIds.length })}{" "}
                      <button type="button" className="font-medium underline" onClick={() => setSelectAllMatching(true)}>
                        {t("admin.orgUsersSelectAllMatching", "Select all {{count}} matching users", { count: total - (authUser?.id ? 1 : 0) })}
                      </button>
                    </>
                  )}
                </p>
              ) : null}
              <ResponsiveTable>
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="bg-muted/60">
                    <tr>
                      {!legacyUsersApi && usersView === "active" ? (
                        <th className="w-10 px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label={t("admin.orgUsersSelectAllPage", "Select all on this page")}
                            checked={allPageSelected}
                            disabled={selectablePageIds.length === 0}
                            ref={(el) => {
                              if (el) el.indeterminate = somePageSelected && !allPageSelected;
                            }}
                            onChange={togglePageAll}
                          />
                        </th>
                      ) : null}
                      <th className="px-3 py-2 text-start">{t("admin.displayName")}</th>
                      <th className="px-3 py-2 text-start">{t("auth.email")}</th>
                      <th className="px-3 py-2 text-start">{t("admin.role", "Role")}</th>
                      <th className="px-3 py-2 text-start">{t("admin.orgUsersHrEmployee", "HR employee")}</th>
                      <th className="px-3 py-2 text-start">{t("admin.assignedClinics", "Assigned clinics")}</th>
                      {usersView === "archived" ? (
                        <>
                          <th className="px-3 py-2 text-start">{t("admin.orgUsersCreatedAt", "Created")}</th>
                          <th className="px-3 py-2 text-start">{t("admin.orgUsersDeactivatedAt", "Deactivated")}</th>
                          <th className="px-3 py-2 text-start">{t("admin.orgUsersArchivedAt", "Archived")}</th>
                        </>
                      ) : null}
                      {!legacyUsersApi ? (
                        <th className="px-3 py-2 text-end">{t("common.actions", "Actions")}</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const isSelf = row.id === authUser?.id;
                      const checked = selectAllMatching ? !isSelf : selectedIds.has(row.id);
                      return (
                      <tr
                        key={row.id}
                        className="border-t border-border hover:bg-muted/40"
                      >
                        {!legacyUsersApi && usersView === "active" ? (
                          <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={t("admin.orgUsersSelectRow", "Select user")}
                              checked={checked}
                              disabled={isSelf}
                              onChange={(e) => toggleRow(row.id, e.target.checked)}
                            />
                          </td>
                        ) : null}
                        <td className="cursor-pointer px-3 py-2" onClick={() => setDialogMode({ edit: row.id })}>{row.displayName}</td>
                        <td className="cursor-pointer px-3 py-2" onClick={() => setDialogMode({ edit: row.id })}><span dir="ltr">{row.email}</span></td>
                        <td className="cursor-pointer px-3 py-2" onClick={() => setDialogMode({ edit: row.id })}>{formatUserRole(row.role, t)}</td>
                        <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                          {row.employeeId ? (
                            <Link
                              to={`/hr/employees/${row.employeeId}`}
                              className="font-mono text-xs text-primary underline-offset-4 hover:underline ltr-nums"
                            >
                              {employeeLabel(row)}
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">{employeeLabel(row)}</span>
                          )}
                        </td>
                        <td className="cursor-pointer px-3 py-2 text-muted-foreground" onClick={() => setDialogMode({ edit: row.id })}>{clinicLabel(row)}</td>
                        {usersView === "archived" ? (
                          <>
                            <td className="px-3 py-2 text-xs text-muted-foreground ltr-nums">{formatWhen(row.createdAt)}</td>
                            <td className="px-3 py-2 text-xs text-muted-foreground ltr-nums">{formatWhen(row.deactivatedAt)}</td>
                            <td className="px-3 py-2 text-xs text-muted-foreground ltr-nums">{formatWhen(row.deletedAt)}</td>
                          </>
                        ) : null}
                        {!legacyUsersApi ? (
                          <td className="px-3 py-2 text-end whitespace-nowrap">
                            {usersView === "active" ? (
                              <>
                                <Button type="button" size="sm" variant="outline" onClick={() => setDialogMode({ edit: row.id, tab: "account" })}>
                                  {t("common.edit", "Edit")}
                                </Button>
                                {isOrgAdmin ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => setDialogMode({ edit: row.id, tab: "access" })}
                                  >
                                    {t("admin.orgUserPermissionsShort", "Permissions")}
                                  </Button>
                                ) : null}
                                {!isSelf ? (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      disabled={deactivateMut.isPending}
                                      onClick={() => deactivateMut.mutate(row.id)}
                                    >
                                      {t("admin.deactivateUser", "Deactivate")}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="text-destructive"
                                      disabled={deleteMut.isPending}
                                      onClick={() =>
                                        setUserToDelete({
                                          id: row.id,
                                          displayName: row.displayName,
                                          email: row.email,
                                          role: row.role,
                                          clinics: row.clinics,
                                          clinicLabel: clinicLabel(row),
                                        })
                                      }
                                    >
                                      {t("admin.archiveUser", "Archive")}
                                    </Button>
                                  </>
                                ) : null}
                              </>
                            ) : (
                              <>
                                {row.deactivatedAt && !row.deletedAt ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={reactivateMut.isPending}
                                    onClick={() => reactivateMut.mutate(row.id)}
                                  >
                                    {t("admin.reactivateUser", "Reactivate")}
                                  </Button>
                                ) : null}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="default"
                                  disabled={restoreMut.isPending}
                                  onClick={() => restoreMut.mutate(row.id)}
                                >
                                  {t("admin.restoreUser", "Restore")}
                                </Button>
                              </>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );})}
                  </tbody>
                </table>
              </ResponsiveTable>
              <TablePagination
                page={page}
                pageSize={pageSize}
                total={total}
                totalPages={totalPages}
                onPageChange={setPage}
                onPageSizeChange={(ps) => {
                  setPageSize(ps);
                  setPage(1);
                }}
              />
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent
          className={cn(
            "max-h-[90vh] overflow-y-auto",
            isEdit && editUserTab === "access" ? "max-w-3xl" : "max-w-2xl",
          )}
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            const active = document.activeElement as HTMLElement | null;
            if (active && active !== document.body && !active.closest("[role=\"dialog\"]")) openerRef.current = active;
          }}
          onCloseAutoFocus={(e) => {
            const opener = openerRef.current;
            if (opener && opener.isConnected !== false) {
              e.preventDefault();
              opener.focus();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {isEdit ? t("admin.orgUsersEdit", "Edit user") : t("admin.createUser", "Create user")}
            </DialogTitle>
          </DialogHeader>

          {isEdit && isOrgAdmin ? (
            <div className="flex flex-wrap gap-2 border-b border-border pb-3">
              <Button
                type="button"
                size="sm"
                variant={editUserTab === "account" ? "default" : "outline"}
                onClick={() => editUserId && setDialogMode({ edit: editUserId, tab: "account" })}
              >
                {t("admin.orgUserTabAccount", "Account & role")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={editUserTab === "access" ? "default" : "outline"}
                onClick={() => editUserId && setDialogMode({ edit: editUserId, tab: "access" })}
              >
                {t("admin.orgUserTabAccess", "Permissions & access")}
              </Button>
            </div>
          ) : null}

          {isEdit && editUserTab === "access" && editUserId ? (
            <OrgUserPermissionsEditor
              userId={editUserId}
              userRole={mapApiRole(userDetailQuery.data?.role ?? uRole)}
              displayName={userDetailQuery.data?.displayName ?? uName}
              onPrimaryRoleChanged={(roleApi) => {
                setURole(roleApi as (typeof ORG_USER_ROLES)[number]);
                void qc.invalidateQueries({ queryKey: ["admin", "org-user", editUserId] });
                void qc.invalidateQueries({ queryKey: ["admin", "org-users"] });
                void userDetailQuery.refetch();
              }}
            />
          ) : null}

          {isEdit && userDetailQuery.isPending && editUserTab === "account" ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : editUserTab === "account" || isCreate ? (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="org-user-email" required>{t("auth.email")}</Label>
                <Input id="org-user-email" type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} autoComplete="off" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="org-user-password" required={isCreate}>{isEdit ? t("platform.newPasswordOptional", "New password (optional)") : t("admin.tempPassword", "Temporary password")}</Label>
                <PasswordInput
                  id="org-user-password"
                  value={uPassword}
                  onChange={setUPassword}
                  placeholder={isEdit ? t("platform.leaveBlankPassword", "Leave blank to keep current") : undefined}
                  requirePromptToEdit={isEdit}
                />
                {isCreate ? (
                  <p className={`text-xs ${passwordTooShort ? "text-destructive" : "text-muted-foreground"}`}>
                    {t("admin.orgUserPasswordMinHint", "Temporary password must be at least 8 characters.")}
                  </p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label htmlFor="org-user-name" required>{t("admin.displayName")}</Label>
                <Input id="org-user-name" value={uName} onChange={(e) => setUName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="org-user-role">{t("admin.role", "Role")}</Label>
                <select
                  id="org-user-role"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={uRole}
                  onChange={(e) => setURole(e.target.value as (typeof ORG_USER_ROLES)[number])}
                >
                  {assignableRoles.map((r) => (
                    <option key={r} value={r}>
                      {formatUserRole(r, t)}
                    </option>
                  ))}
                </select>
                {isEdit && isOrgAdmin ? (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "admin.orgUserRoleAccessHint",
                      "Changing role upgrades or downgrades baseline access. Use the Permissions tab to add or remove extra modules for this person.",
                    )}
                  </p>
                ) : null}
              </div>
              {showClinicAssignment ? (
                <div className="space-y-2 md:col-span-2">
                  <Label required={requiresClinicAssignment}>
                    {t("admin.assignedClinics", "Assigned clinics")}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {requiresClinicAssignment
                      ? t("admin.assignedClinicsRequiredHint", "Select at least one clinic for this role.")
                      : t(
                          "admin.assignedClinicsOptionalHint",
                          "Optional — assign the clinic or branch this user primarily works at.",
                        )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {clinics.map((c) => {
                      const on = uClinicIds.includes(c.id);
                      return (
                        <Button
                          key={c.id}
                          type="button"
                          size="sm"
                          variant={on ? "default" : "outline"}
                          onClick={() => setUClinicIds((ids) => (on ? ids.filter((x) => x !== c.id) : [...ids, c.id]))}
                        >
                          {formatClinicName(c, i18n.language)}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              ) : isOrgWideUserRole(uRole) ? (
                <p className="text-xs text-muted-foreground md:col-span-2">
                  {t(
                    "admin.orgWideRoleClinicHint",
                    "This role works across the whole organization — no clinic assignment is required.",
                  )}
                </p>
              ) : null}
              {isEdit ? (
                <>
                  <CompensationFields
                    title={t("admin.orgUserHrSection", "HR & payroll")}
                    hint={t("admin.orgUserHrSectionHint", "Contract type and monthly salary for the linked employee record. Salaries appear automatically in monthly PAYROLL expenses.")}
                  >
                  <div className="space-y-2">
                    <Label>{t("hr.contractType", "Contract type")}</Label>
                    <select
                      className={nativeSelectClassName}
                      value={uEmploymentType}
                      onChange={(e) => setUEmploymentType(e.target.value as (typeof EMP_TYPE_VALUES)[number])}
                    >
                      {EMP_TYPE_VALUES.map((value) => (
                        <option key={value} value={value}>
                          {formatEmploymentType(value, t)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t("hr.salaryBase", { currency: orgBaseCurrency })}</Label>
                    <Input
                      className="ltr-nums"
                      type="number"
                      min="0"
                      step="0.01"
                      value={uSalaryBase}
                      onChange={(e) => setUSalaryBase(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("hr.salaryCurrency", "Salary currency")}</Label>
                    <BaseCurrencySelect value={uSalaryCurrency} onChange={setUSalaryCurrency} />
                    <p className="text-xs text-muted-foreground">
                      {t("hr.salaryCurrencyOrgDefaultHint", { currency: orgBaseCurrency })}
                    </p>
                  </div>
                  </CompensationFields>
                </>
              ) : null}
              <div className="flex flex-wrap gap-2 pt-2 md:col-span-2">
                <Button
                  type="button"
                  disabled={isCreate ? createMut.isPending : !canSaveEdit || patchMut.isPending}
                  onClick={() => (isCreate ? handleCreateUser() : handleSaveUser())}
                >
                  {isEdit ? t("common.save", "Save") : t("admin.createUser", "Create user")}
                </Button>
                {isEdit && editUserId && editUserId !== authUser?.id ? (
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={deleteMut.isPending}
                    onClick={() => {
                      if (editUserId) {
                        const u = userDetailQuery.data;
                        setUserToDelete({
                          id: editUserId,
                          displayName: u?.displayName ?? uName,
                          email: u?.email ?? uEmail,
                          role: u?.role ?? uRole,
                          clinics: u?.clinics ?? [],
                          clinicLabel: u ? clinicLabel(u) : undefined,
                        });
                      }
                    }}
                  >
                    {t("common.delete", "Delete")}
                  </Button>
                ) : null}
                <Button type="button" variant="outline" onClick={closeDialog}>
                  {t("common.cancel")}
                </Button>
              </div>
              {userErr ? <p className="text-sm text-destructive md:col-span-2">{userErr}</p> : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <AdminOrgUserDeleteConfirmDialog
        open={userToDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleteMut.isPending) setUserToDelete(null);
        }}
        user={userToDelete}
        pending={deleteMut.isPending}
        onConfirm={() => {
          if (userToDelete) deleteMut.mutate(userToDelete.id);
        }}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => {
          if (!open && !bulkDeleteMut.isPending) setBulkDeleteOpen(false);
        }}
        title={t("admin.orgUsersBulkDeleteTitle", "Delete selected users?")}
        description={
          selectAllMatching
            ? t(
                "admin.orgUsersBulkDeleteAllConfirm",
                "Delete all {{count}} users matching this search? This cannot be undone.",
                { count: selectedCount },
              )
            : t(
                "admin.orgUsersBulkDeleteConfirm",
                "Delete {{count}} selected users? This cannot be undone.",
                { count: selectedCount },
              )
        }
        confirmLabel={t("admin.orgUsersBulkDeleteAction", "Delete users")}
        cancelLabel={t("common.cancel", "Cancel")}
        pending={bulkDeleteMut.isPending}
        onConfirm={() => bulkDeleteMut.mutate()}
      />

      <ValidationIssuesDialog {...createValidation.dialogProps} />
    </div>
  );
}
