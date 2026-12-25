import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, MoreHorizontal, Trash2, UserCheck, UserX, Users, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CreateActionButton } from "@/components/create-action-button";
import { BaseCurrencySelect } from "@/components/base-currency-select";
import { ValidationIssuesDialog } from "@/components/validation-issues-dialog";
import { PageHeader, Skeleton, StatCard } from "@/brand/ui-kit";
import { SectionNav } from "@/components/section-nav";
import { SearchablePickList, type PickListItem } from "@/components/searchable-pick-list";
import { FilterTh, SortableTh } from "@/components/sortable-th";
import { type SortOrder } from "@/components/sort-utils";
import { toggleSort } from "@/components/sort-utils";
import { ResponsiveTable } from "@/components/responsive-table";
import { TablePagination } from "@/components/table-pagination";
import { Badge } from "@/components/ui/badge";
import { DocumentPickButton } from "@/components/document-pick-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAttendanceQuery, useClinicsQuery, useEmployeesQuery, useHrManageContextQuery, useHrSummaryQuery, useLeaveRequestsQuery, useUnlinkedUsersQuery } from "@/lib/api-hooks";
import type { CreateEmployeeResultDto } from "@/lib/api-types";
import type { EmployeeDto } from "@/lib/api-types";
import { EmployeeDeleteConfirmDialog, type EmployeeDeleteTarget } from "@/features/hr/employee-delete-confirm-dialog";
import { EmployeeDeactivateConfirmDialog } from "@/features/hr/employee-deactivate-confirm-dialog";
import { EmployeeReactivateDialog } from "@/features/hr/employee-reactivate-dialog";
import {
  isClinicRequiredUserRole,
  isOrgWideUserRole,
  isProvisionLoginClinicRequired,
  HR_PROVISION_ASSIGNABLE_ROLES,
} from "@/features/platform/platform-shared";
import { CLINICAL_SPECIALTY_VALUES } from "@/lib/clinical-specialties";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  canArchiveEmployees,
  canManageEmployees,
  canHrDeactivateOrArchiveLinkedUser,
  defaultHrClinicScopeRestricted,
  resolveHrProvisionCreateUi,
  usesHrProvisionerCreateFlow,
} from "@/lib/employee-manage-policy";
import { ApiError, apiDelete, apiPatch, apiPost, apiPostFormData } from "@/lib/http";
import { columnFilterIncludes } from "@/lib/utils";
import {
  filterActionsClassName,
  filterFieldClassName,
  filterToolbarClassName,
} from "@/lib/form-control-styles";
import {
  formatEmployeeSalaryAmount,
  formatMultiCurrencyAmounts,
} from "@/lib/money-display";
import { useOrgBaseCurrency } from "@/lib/use-org-base-currency";
import {
  formatAttendanceStatus,
  formatClinicNameFields,
  formatLeaveStatus,
  formatLeaveType,
  formatEmploymentType,
  formatClinicalSpecialty,
  formatClinicName,
  formatUserRole,
  localeForLanguage,
} from "@/lib/locale-display";
import { employeeToPickListItem, formatEmployeeName, splitDisplayName } from "@/lib/employee-display";
import { resolveClinicIdFromQuery, resolvePickListSelectedItem, useDebouncedPickListSearch } from "@/lib/pick-list-utils";
import {
  defaultEmployeeLoginPassword,
  suggestEmployeeLoginEmail,
} from "@/lib/employee-login-suggest";
import { useAuthStore } from "@/stores/auth-store";
import { OrgHierarchyPanel } from "@/features/org-hierarchy/org-hierarchy-panel";
import { OrgInsightsPanel } from "@/features/admin/org-insights-panel";
import { canViewHrInsightsTab } from "@/lib/org-insights-access";
import { useValidationIssuesDialog } from "@/hooks/use-validation-issues-dialog";
import {
  collectAttendanceCreateIssues,
  collectEmployeeCreateIssues,
  collectHrProvisionClinicScopeIssues,
  collectLeaveCreateIssues,
} from "@/lib/create-form-validation";
import { useSyncOnChange } from "@/lib/use-sync-on-change";

type Tab = "summary" | "employees" | "attendance" | "leave" | "insights";

const HR_TABS: Tab[] = ["summary", "employees", "attendance", "leave", "insights"];

function parseHrTab(value: string | null): Tab {
  if (value && HR_TABS.includes(value as Tab)) return value as Tab;
  return "summary";
}

const EMP_TYPE_VALUES = ["FULL_TIME", "PART_TIME", "CONTRACTOR", "LOCUM"] as const;
const HR_CREATE_EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACTOR"] as const;

export function HrPage() {
  const { t, i18n } = useTranslation();
  const leaveTypeItems: PickListItem[] = useMemo(
    () =>
      (["ANNUAL", "SICK", "UNPAID", "OTHER"] as const).map((value) => ({
        value,
        label: formatLeaveType(value, t),
      })),
    [t],
  );
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const authUser = useAuthStore((s) => s.user);
  const privilegeGrants = authUser?.employeePrivilegeGrants;
  const canManage = canManageEmployees(
    authUser?.role,
    privilegeGrants,
    authUser?.navTabKeys,
    authUser?.navTabAccessModes,
  );
  const canArchive = canArchiveEmployees(authUser?.role, privilegeGrants);
  const usesProvisionerUi = usesHrProvisionerCreateFlow(authUser?.role, privilegeGrants);

  const canHrLifecycleChange = (employee: EmployeeDto) =>
    canHrDeactivateOrArchiveLinkedUser(
      authUser?.role,
      authUser?.platformSuperAdmin,
      authUser?.id,
      employee.linkedUserRole,
      employee.userId,
    );
  const hrManageContext = useHrManageContextQuery(usesProvisionerUi && canManage);
  const { data: clinics = [] } = useClinicsQuery();
  const orgBaseCurrency = useOrgBaseCurrency();
  const [tab, setTab] = useState<Tab>(() => parseHrTab(searchParams.get("tab")));

  useSyncOnChange([searchParams], () => {
    setTab(parseHrTab(searchParams.get("tab")));
  });
  const summary = useHrSummaryQuery();
  const employeesPick = useEmployeesQuery({ page: 1, pageSize: 100, recordStatus: "ACTIVE" });
  const pickEmployees = useMemo(() => employeesPick.data?.items ?? [], [employeesPick.data?.items]);
  const employeePickItems: PickListItem[] = useMemo(
    () => pickEmployees.map((e) => employeeToPickListItem(e, i18n.language)),
    [pickEmployees, i18n.language],
  );

  const [empPage, setEmpPage] = useState(1);
  const [empPs, setEmpPs] = useState(25);
  const [empSortBy, setEmpSortBy] = useState("lastNameEn");
  const [empSortOrder, setEmpSortOrder] = useState<SortOrder>("asc");

  const [attPage, setAttPage] = useState(1);
  const [attPs, setAttPs] = useState(10);
  const [attListEmp, setAttListEmp] = useState("");
  const [attFrom, setAttFrom] = useState("");
  const [attTo, setAttTo] = useState("");
  const [attListStatus, setAttListStatus] = useState("");
  const [attSortBy, setAttSortBy] = useState("workDate");
  const [attSortOrder, setAttSortOrder] = useState<SortOrder>("desc");
  const attendance = useAttendanceQuery({
    page: attPage,
    pageSize: attPs,
    employeeId: attListEmp || undefined,
    workDateFrom: attFrom || undefined,
    workDateTo: attTo || undefined,
    status: attListStatus || undefined,
    sortBy: attSortBy,
    sortOrder: attSortOrder,
  });
  const attRows = useMemo(() => attendance.data?.items ?? [], [attendance.data?.items]);
  const attTotal = attendance.data?.total ?? 0;
  const attTotalPages = attendance.data?.totalPages ?? 1;

  const [leavePage, setLeavePage] = useState(1);
  const [leavePs, setLeavePs] = useState(10);
  const [leaveListEmp, setLeaveListEmp] = useState("");
  const [leaveListStatus, setLeaveListStatus] = useState("");
  const [leaveFrom, setLeaveFrom] = useState("");
  const [leaveTo, setLeaveTo] = useState("");
  const [leaveSortBy, setLeaveSortBy] = useState("startDate");
  const [leaveSortOrder, setLeaveSortOrder] = useState<SortOrder>("desc");
  const leave = useLeaveRequestsQuery({
    page: leavePage,
    pageSize: leavePs,
    employeeId: leaveListEmp || undefined,
    status: leaveListStatus || undefined,
    startFrom: leaveFrom || undefined,
    startTo: leaveTo || undefined,
    sortBy: leaveSortBy,
    sortOrder: leaveSortOrder,
  });
  const leaveRows = useMemo(() => leave.data?.items ?? [], [leave.data?.items]);
  const leaveTotal = leave.data?.total ?? 0;
  const leaveTotalPages = leave.data?.totalPages ?? 1;

  const [ecfNum, setEcfNum] = useState("");
  const [ecfClinic, setEcfClinic] = useState("");
  const [ecfName, setEcfName] = useState("");
  const [ecfTitle, setEcfTitle] = useState("");
  const [ecfSalary, setEcfSalary] = useState("");
  const [empView, setEmpView] = useState<"active" | "archived">("active");
  const [acfDate, setAcfDate] = useState("");
  const [acfEmp, setAcfEmp] = useState("");
  const [acfClinic, setAcfClinic] = useState("");
  const [acfStat, setAcfStat] = useState("");
  const [lcfType, setLcfType] = useState("");
  const [lcfDates, setLcfDates] = useState("");
  const [lcfStat, setLcfStat] = useState("");

  const [debouncedNameFilter, setDebouncedNameFilter] = useState("");
  const [debouncedClinicFilter, setDebouncedClinicFilter] = useState("");
  useEffect(() => {
    const tid = window.setTimeout(() => setDebouncedNameFilter(ecfName), 300);
    return () => window.clearTimeout(tid);
  }, [ecfName]);
  useEffect(() => {
    const tid = window.setTimeout(() => setDebouncedClinicFilter(ecfClinic), 300);
    return () => window.clearTimeout(tid);
  }, [ecfClinic]);
  useSyncOnChange([debouncedNameFilter, debouncedClinicFilter, empView], () => {
    setEmpPage(1);
  }, { skipMount: true });

  const employees = useEmployeesQuery({
    page: empPage,
    pageSize: empPs,
    nameFilter: debouncedNameFilter.trim() || undefined,
    clinicFilter: debouncedClinicFilter.trim() || undefined,
    sortBy: empSortBy,
    sortOrder: empSortOrder,
    archived: empView === "archived",
  });
  const empRows = useMemo(() => employees.data?.items ?? [], [employees.data?.items]);
  const empTotal = employees.data?.total ?? 0;
  const empTotalPages = employees.data?.totalPages ?? 1;

  const [leaveReqOpen, setLeaveReqOpen] = useState(false);
  const [createEmpOpen, setCreateEmpOpen] = useState(false);
  const [employeeToDelete, setEmployeeToDelete] = useState<EmployeeDeleteTarget | null>(null);
  const [employeeToDeactivate, setEmployeeToDeactivate] = useState<EmployeeDeleteTarget | null>(null);
  const [employeeToReactivate, setEmployeeToReactivate] = useState<EmployeeDto | null>(null);
  const [empClinic, setEmpClinic] = useState("");
  const [empClinicQuery, setEmpClinicQuery] = useState("");
  const [empAssignedClinicIds, setEmpAssignedClinicIds] = useState<string[]>([]);
  const [empLoginEmail, setEmpLoginEmail] = useState("");
  const [empLoginPassword, setEmpLoginPassword] = useState(() => defaultEmployeeLoginPassword());
  const [loginEmailTouched, setLoginEmailTouched] = useState(false);
  const [empLoginRole, setEmpLoginRole] = useState<(typeof HR_PROVISION_ASSIGNABLE_ROLES)[number]>("NURSE");
  const provisionAssignableRoles = useMemo(() => {
    const fromApi = hrManageContext.data?.assignableRoles;
    if (fromApi?.length) return fromApi;
    return [...HR_PROVISION_ASSIGNABLE_ROLES];
  }, [hrManageContext.data?.assignableRoles]);
  const [physicianAssignment, setPhysicianAssignment] = useState<"CLINIC" | "GROUP">("CLINIC");
  const [createdLoginCredentials, setCreatedLoginCredentials] = useState<{
    email: string;
    password: string;
    role: string;
  } | null>(null);
  const provisionLogin = resolveHrProvisionCreateUi(
    authUser?.role,
    privilegeGrants,
    hrManageContext.data?.provisionLogin,
  );
  const clinicScopeRestricted = defaultHrClinicScopeRestricted(
    authUser?.role,
    hrManageContext.data?.clinicScopeRestricted,
  );
  const [empLinkedUserId, setEmpLinkedUserId] = useState("");
  const [empLinkedUserRole, setEmpLinkedUserRole] = useState("");
  const [pinnedEmpClinicItem, setPinnedEmpClinicItem] = useState<PickListItem | null>(null);
  const [pinnedEmpTypeItem, setPinnedEmpTypeItem] = useState<PickListItem | null>(null);
  const [pinnedLinkedUserItem, setPinnedLinkedUserItem] = useState<PickListItem | null>(null);
  const linkedUserSearch = useDebouncedPickListSearch();
  const { data: unlinkedUsers = [] } = useUnlinkedUsersQuery(
    linkedUserSearch.debounced,
    createEmpOpen,
  );
  const [empFn, setEmpFn] = useState("");
  const [empLn, setEmpLn] = useState("");
  const [empFnAr, setEmpFnAr] = useState("");
  const [empLnAr, setEmpLnAr] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPhone, setEmpPhone] = useState("");
  const [empType, setEmpType] = useState("FULL_TIME");
  const [empSalary, setEmpSalary] = useState("9000");
  const [empSalaryCurrency, setEmpSalaryCurrency] = useState<string>(orgBaseCurrency);
  const [empIdDocFile, setEmpIdDocFile] = useState<File | null>(null);
  const [empClinicalSpecialty, setEmpClinicalSpecialty] = useState("");
  const [empCommissionPercent, setEmpCommissionPercent] = useState("");
  const empValidation = useValidationIssuesDialog({ intent: "create" });
  const attValidation = useValidationIssuesDialog({ intent: "create" });
  const leaveValidation = useValidationIssuesDialog({ intent: "create" });
  const lifecycleValidation = useValidationIssuesDialog({
    title: t("hr.cannotRemovePhysicianTitle", "Cannot deactivate or archive physician"),
    description: t(
      "hr.cannotRemovePhysicianDescription",
      "This physician still has active appointment or operation bookings. Resolve the items below before changing their status.",
    ),
  });

  const clinicItems: PickListItem[] = useMemo(
    () => clinics.map((c) => ({ value: c.id, label: formatClinicName(c, i18n.language) })),
    [clinics, i18n.language],
  );
  const assignableClinicIds = useMemo(() => hrManageContext.data?.assignableClinicIds ?? [], [hrManageContext.data?.assignableClinicIds]);
  const provisionClinicItems = useMemo(() => {
    if (!provisionLogin) return [];
    if (assignableClinicIds.length > 0) {
      return clinicItems.filter((c) => assignableClinicIds.includes(c.value));
    }
    if (!clinicScopeRestricted) return clinicItems;
    return [];
  }, [provisionLogin, clinicItems, assignableClinicIds, clinicScopeRestricted]);
  const resolvedProvisionClinicId = useMemo(() => {
    if (!provisionLogin) return "";
    if (empClinic && provisionClinicItems.some((c) => c.value === empClinic)) return empClinic;
    return resolveClinicIdFromQuery(empClinicQuery, provisionClinicItems);
  }, [provisionLogin, empClinic, empClinicQuery, provisionClinicItems]);
  const provisionClinicScopeError = useMemo(() => {
    if (!provisionLogin || provisionClinicItems.length === 0) return null;
    const query = empClinicQuery.trim();
    if (!query && !empClinic) return null;
    if (resolvedProvisionClinicId) return null;
    const issues = collectHrProvisionClinicScopeIssues(
      {
        clinicId: empClinic,
        clinicQuery: empClinicQuery,
        assignableItems: provisionClinicItems,
        scopeRestricted: clinicScopeRestricted,
      },
      t,
    );
    return issues[0] ?? null;
  }, [
    provisionLogin,
    provisionClinicItems,
    empClinicQuery,
    empClinic,
    resolvedProvisionClinicId,
    clinicScopeRestricted,
    t,
  ]);
  const empTypeItems: PickListItem[] = useMemo(
    () =>
      (provisionLogin ? HR_CREATE_EMPLOYMENT_TYPES : EMP_TYPE_VALUES).map((value) => ({
        value,
        label: formatEmploymentType(value, t),
      })),
    [t, provisionLogin],
  );
  const clinicalSpecialtyItems: PickListItem[] = useMemo(
    () =>
      CLINICAL_SPECIALTY_VALUES.map((value) => ({
        value,
        label: formatClinicalSpecialty(value, t),
      })),
    [t],
  );
  const linkedUserItems: PickListItem[] = useMemo(
    () =>
      unlinkedUsers.map((u) => ({
        value: u.id,
        label: u.displayName,
        hint: `${u.email} · ${formatUserRole(u.role, t)}`,
      })),
    [unlinkedUsers, t],
  );
  const linkedUserSelectedItem = useMemo(
    (): PickListItem | null =>
      resolvePickListSelectedItem(empLinkedUserId, linkedUserItems, pinnedLinkedUserItem),
    [empLinkedUserId, linkedUserItems, pinnedLinkedUserItem],
  );
  const showClinicAssignment =
    !provisionLogin && Boolean(empLinkedUserRole) && !isOrgWideUserRole(empLinkedUserRole) && clinics.length > 0;
  const requiresClinicAssignment = isClinicRequiredUserRole(empLinkedUserRole);
  const hideProvisionClinic =
    provisionLogin && empLoginRole === "PHYSICIAN" && physicianAssignment === "GROUP";
  const showProvisionClinicPicker =
    provisionLogin && isProvisionLoginClinicRequired(empLoginRole, physicianAssignment);
  const provisionClinicAnchor = hideProvisionClinic
    ? (provisionClinicItems[0]?.value ?? "")
    : resolvedProvisionClinicId;
  const primaryClinicForCreate = provisionLogin
    ? provisionClinicAnchor
    : showClinicAssignment
      ? (empAssignedClinicIds[0] ?? "")
      : empClinic;
  const provisionClinicNameEn =
    clinics.find((c) => c.id === primaryClinicForCreate)?.nameEn ?? hrManageContext.data?.clinicNameEn ?? "";
  useSyncOnChange([orgBaseCurrency], () => {
    setEmpSalaryCurrency(orgBaseCurrency);
  }, { skipMount: true });

  useSyncOnChange([createEmpOpen, provisionLogin], () => {
    if (!createEmpOpen || !provisionLogin) return;
    setEmpClinic("");
    setEmpClinicQuery("");
    setPinnedEmpClinicItem(null);
    setLoginEmailTouched(false);
    setEmpLoginPassword(defaultEmployeeLoginPassword());
    setEmpLoginEmail(suggestEmployeeLoginEmail("", "", ""));
  });

  useSyncOnChange([createEmpOpen, provisionLogin, loginEmailTouched, empFn, empLn, provisionClinicNameEn], () => {
    if (!createEmpOpen || !provisionLogin || loginEmailTouched) return;
    setEmpLoginEmail(
      suggestEmployeeLoginEmail(empFn, empLn, provisionClinicNameEn),
    );
  });

  const empClinicSelectedItem = useMemo(
    (): PickListItem | null =>
      resolvePickListSelectedItem(
        empClinic,
        provisionLogin ? provisionClinicItems : clinicItems,
        pinnedEmpClinicItem,
      ),
    [empClinic, clinicItems, provisionClinicItems, pinnedEmpClinicItem, provisionLogin],
  );
  const empTypeSelectedItem = useMemo(
    (): PickListItem | null => resolvePickListSelectedItem(empType, empTypeItems, pinnedEmpTypeItem),
    [empType, empTypeItems, pinnedEmpTypeItem],
  );

  const [attEmp, setAttEmp] = useState("");
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [leaveEmp, setLeaveEmp] = useState("");
  const [leaveType, setLeaveType] = useState("ANNUAL");
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const createAtt = useMutation({
    mutationFn: () =>
      apiPost("/api/v1/hr/attendance", {
        employeeId: attEmp,
        workDate: attDate,
      }),
    onSuccess: () => {
      attValidation.clear();
      void qc.invalidateQueries({ queryKey: ["hr", "attendance"] });
    },
    onError: (e: unknown) => {
      attValidation.showError(e);
    },
  });

  const createLeave = useMutation({
    mutationFn: () =>
      apiPost("/api/v1/hr/leave-requests", {
        employeeId: leaveEmp,
        type: leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
      }),
    onSuccess: () => {
      leaveValidation.clear();
      void qc.invalidateQueries({ queryKey: ["hr", "leave"] });
      void qc.invalidateQueries({ queryKey: ["hr"] });
      setLeaveReqOpen(false);
    },
    onError: (e: unknown) => {
      leaveValidation.showError(e);
    },
  });

  const leaveStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "APPROVED" | "REJECTED" }) =>
      apiPatch(`/api/v1/hr/leave-requests/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["hr"] }),
  });

  const createEmpMut = useMutation({
    mutationFn: async () => {
      const primaryClinicId = primaryClinicForCreate;
      const emp = await apiPost<CreateEmployeeResultDto>("/api/v1/hr/employees", {
        clinicId: primaryClinicId,
        ...(provisionLogin
          ? {
              loginEmail: empLoginEmail.trim(),
              loginPassword: empLoginPassword,
              loginRole: empLoginRole,
              ...(empLoginRole === "PHYSICIAN" ? { physicianAssignment } : {}),
            }
          : {
              userId: empLinkedUserId.trim(),
              ...(showClinicAssignment && empAssignedClinicIds.length
                ? { clinicIds: empAssignedClinicIds }
                : {}),
            }),
        firstNameEn: empFn.trim(),
        lastNameEn: empLn.trim(),
        firstNameAr: empFnAr.trim() || undefined,
        lastNameAr: empLnAr.trim() || undefined,
        email: (provisionLogin ? empLoginEmail : empEmail).trim() || undefined,
        phone: empPhone.replace(/\D/g, ""),
        employmentType: empType,
        hireDate: new Date().toISOString().slice(0, 10),
        salaryBase: Number.parseFloat(empSalary),
        salaryCurrency: empSalaryCurrency === orgBaseCurrency ? null : empSalaryCurrency,
        ...(empClinicalSpecialty.trim() ? { clinicalSpecialty: empClinicalSpecialty.trim() } : {}),
        ...(empCommissionPercent.trim()
          ? { commissionPercent: Number.parseFloat(empCommissionPercent) }
          : {}),
      });
      if (empIdDocFile) {
        const fd = new FormData();
        fd.append("file", empIdDocFile);
        await apiPostFormData<EmployeeDto>(`/api/v1/hr/employees/${emp.id}/id-document`, fd);
      }
      return emp;
    },
    onSuccess: (emp) => {
      empValidation.clear();
      setCreateEmpOpen(false);
      if (emp.createdLoginEmail && emp.createdLoginPassword) {
        setCreatedLoginCredentials({
          email: emp.createdLoginEmail,
          password: emp.createdLoginPassword,
          role: emp.createdLoginRole ?? empLoginRole,
        });
      }
      setEmpFn("");
      setEmpLn("");
      setEmpFnAr("");
      setEmpLnAr("");
      setEmpEmail("");
      setEmpPhone("");
      setEmpClinic("");
      setEmpClinicQuery("");
      setEmpAssignedClinicIds([]);
      setEmpLinkedUserId("");
      setEmpLinkedUserRole("");
      setEmpLoginEmail("");
      setEmpLoginPassword(defaultEmployeeLoginPassword());
      setLoginEmailTouched(false);
      setEmpLoginRole("NURSE");
      setPhysicianAssignment("CLINIC");
      setEmpClinicalSpecialty("");
      setEmpCommissionPercent("");
      setPinnedEmpClinicItem(null);
      setPinnedEmpTypeItem(null);
      setPinnedLinkedUserItem(null);
      linkedUserSearch.resetSearch();
      setEmpIdDocFile(null);
      void qc.invalidateQueries({ queryKey: ["hr"] });
      void qc.invalidateQueries({ queryKey: ["admin", "org-users"] });
      toast.success(t("hr.employeeCreated", "Employee created."));
      if (!emp.createdLoginEmail) {
        navigate(`/hr/employees/${emp.id}`);
      }
    },
    onError: (e: unknown) => {
      empValidation.showError(e);
    },
  });

  const deleteEmpMut = useMutation({
    mutationFn: (employeeId: string) => apiDelete(`/api/v1/hr/employees/${employeeId}`),
    onSuccess: () => {
      setEmployeeToDelete(null);
      void qc.invalidateQueries({ queryKey: ["hr"] });
      void qc.invalidateQueries({ queryKey: ["admin", "org-users"] });
      toast.success(t("hr.archiveSuccess", "Employee archived."));
    },
    onError: (e: unknown) => {
      setEmployeeToDelete(null);
      lifecycleValidation.showError(e);
    },
  });

  const deactivateEmpMut = useMutation({
    mutationFn: ({ employeeId, resignationDate }: { employeeId: string; resignationDate: string }) =>
      apiPost<EmployeeDto>(`/api/v1/hr/employees/${employeeId}/deactivate`, { resignationDate }),
    onSuccess: () => {
      setEmployeeToDeactivate(null);
      void qc.invalidateQueries({ queryKey: ["hr"] });
      void qc.invalidateQueries({ queryKey: ["admin", "org-users"] });
      toast.success(t("hr.deactivateSuccess", "Employee deactivated."));
    },
    onError: (e: unknown) => {
      setEmployeeToDeactivate(null);
      lifecycleValidation.showError(e);
    },
  });

  const reactivateEmpMut = useMutation({
    mutationFn: ({ employeeId, startDate }: { employeeId: string; startDate: string }) =>
      apiPost<EmployeeDto>(`/api/v1/hr/employees/${employeeId}/reactivate`, { startDate }),
    onSuccess: () => {
      setEmployeeToReactivate(null);
      void qc.invalidateQueries({ queryKey: ["hr"] });
      void qc.invalidateQueries({ queryKey: ["admin", "org-users"] });
      toast.success(t("hr.rehireSuccess", "Employee re-hired."));
    },
    onError: (e: unknown) => {
      const msg =
        e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body
          ? String((e.body as { message?: unknown }).message)
          : e instanceof Error
            ? e.message
            : String(e);
      toast.error(msg);
    },
  });


  const restoreEmpMut = useMutation({
    mutationFn: (employeeId: string) =>
      apiPost<EmployeeDto>(`/api/v1/hr/employees/${employeeId}/restore`, {
        startDate: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["hr"] });
      void qc.invalidateQueries({ queryKey: ["admin", "org-users"] });
      toast.success(t("hr.restoreSuccess", "Employee restored."));
    },
    onError: (e: unknown) => {
      const msg =
        e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body
          ? String((e.body as { message?: unknown }).message)
          : e instanceof Error
            ? e.message
            : String(e);
      toast.error(msg);
    },
  });

  const formatEmpWhen = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString() : t("hr.notApplicable", "—");

  const handleCreateEmployee = () => {
    const scopeIssues =
      provisionLogin && showProvisionClinicPicker
        ? collectHrProvisionClinicScopeIssues(
            {
              clinicId: empClinic,
              clinicQuery: empClinicQuery,
              assignableItems: provisionClinicItems,
              scopeRestricted: clinicScopeRestricted,
            },
            t,
          )
        : [];
    const issues = [
      ...scopeIssues,
      ...collectEmployeeCreateIssues(
        {
          userId: empLinkedUserId,
          linkedUserRole: provisionLogin ? empLoginRole : empLinkedUserRole,
          clinicId: primaryClinicForCreate,
          assignedClinicIds: empAssignedClinicIds,
          firstName: empFn,
          lastName: empLn,
          phone: empPhone,
          salary: empSalary,
          provisionLogin,
          loginEmail: empLoginEmail,
          loginPassword: empLoginPassword,
          loginRole: empLoginRole,
          physicianAssignment,
          clinicalSpecialty: empClinicalSpecialty,
          commissionPercent: empCommissionPercent,
          requireLinkedUser: !provisionLogin,
        },
        t,
      ),
    ];
    if (issues.length > 0) {
      empValidation.showIssues(issues);
      return;
    }
    createEmpMut.mutate();
  };

  const handleCreateAttendance = () => {
    const issues = collectAttendanceCreateIssues({ employeeId: attEmp }, t);
    if (issues.length > 0) {
      attValidation.showIssues(issues);
      return;
    }
    createAtt.mutate();
  };

  const handleCreateLeave = () => {
    const issues = collectLeaveCreateIssues({ employeeId: leaveEmp }, t);
    if (issues.length > 0) {
      leaveValidation.showIssues(issues);
      return;
    }
    createLeave.mutate();
  };

  const locale = localeForLanguage(i18n.language);

  const filteredEmpRows = useMemo(() => {
    return empRows.filter((e) => {
      if (ecfNum.trim() && !columnFilterIncludes(e.employeeNumber, ecfNum)) return false;
      if (ecfTitle.trim() && !columnFilterIncludes(e.jobTitle, ecfTitle)) return false;
      if (ecfSalary.trim()) {
        const hay = `${e.salaryBase} ${formatEmployeeSalaryAmount(e, clinics, locale, orgBaseCurrency)}`;
        if (!columnFilterIncludes(hay, ecfSalary)) return false;
      }
      return true;
    });
  }, [empRows, ecfNum, ecfTitle, ecfSalary, clinics, locale, orgBaseCurrency]);

  const filteredAttRows = useMemo(() => {
    return attRows.filter((a) => {
      if (acfDate.trim() && !columnFilterIncludes(a.workDate, acfDate)) return false;
      if (acfEmp.trim()) {
        const hay = `${a.employeeFullName ?? ""} ${a.employeeNumber ?? ""} ${a.employeeId}`;
        if (!columnFilterIncludes(hay, acfEmp)) return false;
      }
      if (acfClinic.trim() && !columnFilterIncludes(a.clinicNameEn ?? "", acfClinic)) return false;
      if (acfStat.trim() && !columnFilterIncludes(formatAttendanceStatus(a.status, t), acfStat)) return false;
      return true;
    });
  }, [attRows, acfDate, acfEmp, acfClinic, acfStat, t]);

  const filteredLeaveRows = useMemo(() => {
    return leaveRows.filter((l) => {
      if (lcfType.trim() && !columnFilterIncludes(formatLeaveType(l.type, t), lcfType)) return false;
      if (lcfDates.trim()) {
        const range = `${l.startDate} ${l.endDate}`;
        if (!columnFilterIncludes(range, lcfDates)) return false;
      }
      if (lcfStat.trim() && !columnFilterIncludes(formatLeaveStatus(l.status, t), lcfStat)) return false;
      return true;
    });
  }, [leaveRows, lcfType, lcfDates, lcfStat, t]);

  const onEmpSort = (column: string) => {
    const next = toggleSort(empSortBy, empSortOrder, column);
    setEmpSortBy(next.sortBy);
    setEmpSortOrder(next.sortOrder);
    setEmpPage(1);
  };
  const onAttSort = (column: string) => {
    const next = toggleSort(attSortBy, attSortOrder, column);
    setAttSortBy(next.sortBy);
    setAttSortOrder(next.sortOrder);
    setAttPage(1);
  };
  const onLeaveSort = (column: string) => {
    const next = toggleSort(leaveSortBy, leaveSortOrder, column);
    setLeaveSortBy(next.sortBy);
    setLeaveSortOrder(next.sortOrder);
    setLeavePage(1);
  };

  const showInsightsTab = canViewHrInsightsTab(authUser?.role, authUser?.employeePrivilegeGrants);
  const tabs: { id: Tab; label: string }[] = [
    { id: "summary", label: t("hr.tabSummary") },
    { id: "employees", label: t("hr.employees") },
    { id: "attendance", label: t("hr.attendance") },
    { id: "leave", label: t("hr.leave") },
    ...(showInsightsTab ? [{ id: "insights" as const, label: t("hr.tabInsights", "Insights & performance") }] : []),
  ];

  const attStatusItems: PickListItem[] = useMemo(
    () => [
      { value: "", label: t("hr.anyStatus", "Any") },
      { value: "PRESENT", label: "PRESENT" },
      { value: "LATE", label: "LATE" },
      { value: "ABSENT", label: "ABSENT" },
      { value: "ON_LEAVE", label: "ON_LEAVE" },
    ],
    [t]
  );
  const leaveStatusItems: PickListItem[] = useMemo(
    () => [
      { value: "", label: t("hr.anyStatus", "Any") },
      { value: "PENDING", label: "PENDING" },
      { value: "APPROVED", label: "APPROVED" },
      { value: "REJECTED", label: "REJECTED" },
    ],
    [t]
  );

  return (
    <div className="space-y-6">
      {!canManage && authUser ? (
        <div className="rounded-lg border border-[hsl(var(--warning)/0.4)] bg-amber-500/10 px-4 py-3 text-sm text-[hsl(var(--warning))] ">
          {t(
            "hr.readOnlyAccessHint",
            "You can view HR data but cannot add or edit employees. Ask a group or clinic administrator to assign you as HR for your clinic (Admin → RBAC → Clinic HR assignment). Then sign out and back in.",
          )}
        </div>
      ) : null}
      <ValidationIssuesDialog {...empValidation.dialogProps} />
      <ValidationIssuesDialog {...attValidation.dialogProps} />
      <ValidationIssuesDialog {...leaveValidation.dialogProps} />
      <ValidationIssuesDialog {...lifecycleValidation.dialogProps} />
      <PageHeader className="mb-0" title={t("hr.title")} description={t("hr.subtitle")} actions={<OrgHierarchyPanel scope="tenant" />} />

      <SectionNav
        label={t("hr.title")}
        value={tab}
        onChange={(id) => {
          setTab(id);
          setSearchParams(id === "summary" ? {} : { tab: id }, { replace: true });
        }}
        items={tabs.map((x) => ({ id: x.id, label: x.label }))}
      />

      {tab === "summary" ? (
        <div className="grid gap-4 sm:grid-cols-3" data-testid="hr-kpis">
          <StatCard
            label={t("hr.kpiHeadcount")}
            icon={<Users className="h-4 w-4" />}
            tone="brand"
            value={summary.isPending ? <Skeleton className="h-8 w-16" /> : <span className="ltr-nums">{summary.data?.employeeCount}</span>}
          />
          <StatCard
            label={t("hr.kpiPayroll")}
            icon={<Wallet className="h-4 w-4" />}
            tone="info"
            value={
              summary.isPending ? (
                <Skeleton className="h-8 w-32" />
              ) : (
                <span className="ltr-nums" dir="ltr">{formatMultiCurrencyAmounts(summary.data?.monthlyPayrollByCurrency ?? [], locale)}</span>
              )
            }
          />
          <StatCard
            label={t("hr.kpiPendingLeave")}
            icon={<CalendarClock className="h-4 w-4" />}
            tone={(summary.data?.pendingLeaveRequests ?? 0) > 0 ? "warn" : "good"}
            value={summary.isPending ? <Skeleton className="h-8 w-12" /> : <span className="ltr-nums">{summary.data?.pendingLeaveRequests}</span>}
          />
        </div>
      ) : null}

      {tab === "employees" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <div>
              <CardTitle className="text-base">{t("hr.employees")}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">{t("hr.employeesSubtitle", "Manage employees, attendance, and leave for your organization.")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant={empView === "active" ? "default" : "outline"} onClick={() => setEmpView("active")}>
                  {t("hr.activeEmployeesTab", "Active employees")}
                </Button>
                <Button type="button" size="sm" variant={empView === "archived" ? "default" : "outline"} onClick={() => setEmpView("archived")}>
                  {t("hr.archivedEmployeesTab", "Archived employees")}
                </Button>
              </div>
            </div>
            {canManage && empView === "active" ? (
              <Dialog open={createEmpOpen} onOpenChange={setCreateEmpOpen}>
                <DialogTrigger asChild>
                  <CreateActionButton type="button">{t("hr.addEmployee")}</CreateActionButton>
                </DialogTrigger>
                <DialogContent className="max-h-[min(90dvh,40rem)] max-w-2xl overflow-x-visible overflow-y-auto overscroll-contain pb-[max(1.5rem,env(safe-area-inset-bottom))]" aria-describedby={undefined}>
                  <DialogHeader>
                    <DialogTitle>{t("hr.addEmployee")}</DialogTitle>
                  </DialogHeader>
                  <div className="grid gap-3 pt-2 sm:grid-cols-2">
                    {empValidation.formErr ? <p className="text-sm text-destructive sm:col-span-full">{empValidation.formErr}</p> : null}
                    {provisionLogin ? (
                      <>
                        <div className="space-y-2">
                          <Label required>{t("patients.firstNameEn")}</Label>
                          <Input value={empFn} onChange={(e) => setEmpFn(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                          <Label required>{t("patients.lastNameEn")}</Label>
                          <Input value={empLn} onChange={(e) => setEmpLn(e.target.value)} />
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                          <Label required>{t("hr.loginEmail", "Login email")}</Label>
                          <Input
                            type="email"
                            className="ltr-nums"
                            value={empLoginEmail}
                            onChange={(e) => {
                              setLoginEmailTouched(true);
                              setEmpLoginEmail(e.target.value);
                            }}
                            autoComplete="off"
                          />
                          <p className="text-xs text-muted-foreground">
                            {t(
                              "hr.loginEmailSuggestHint",
                              "Suggested: firstname.lastname@clinicname.com — edit before saving.",
                            )}
                          </p>
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                          <Label required>{t("hr.loginPassword", "Login password")}</Label>
                          <Input
                            className="ltr-nums"
                            value={empLoginPassword}
                            onChange={(e) => setEmpLoginPassword(e.target.value)}
                            autoComplete="new-password"
                          />
                          <p className="text-xs text-muted-foreground">
                            {t(
                              "hr.loginPasswordDefaultHint",
                              "Change if needed. A linked user account is created with this password.",
                            )}
                          </p>
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                          <Label required>{t("admin.role", "Role")}</Label>
                          <select
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={empLoginRole}
                            onChange={(e) =>
                              setEmpLoginRole(e.target.value as (typeof HR_PROVISION_ASSIGNABLE_ROLES)[number])
                            }
                          >
                            {provisionAssignableRoles.map((r) => (
                              <option key={r} value={r}>
                                {formatUserRole(r, t)}
                              </option>
                            ))}
                          </select>
                        </div>
                        {empLoginRole === "PHYSICIAN" ? (
                          <div className="space-y-2 sm:col-span-2">
                            <Label>{t("hr.physicianAssignment", "Physician assignment")}</Label>
                            <div className="flex flex-col gap-2">
                              <label className="flex items-center gap-2 text-sm">
                                <input
                                  type="radio"
                                  name="physicianAssignment"
                                  checked={physicianAssignment === "CLINIC"}
                                  onChange={() => setPhysicianAssignment("CLINIC")}
                                />
                                {t("hr.physicianThisClinicOnly", "This clinic only")}
                              </label>
                              <label className="flex items-center gap-2 text-sm">
                                <input
                                  type="radio"
                                  name="physicianAssignment"
                                  checked={physicianAssignment === "GROUP"}
                                  onChange={() => setPhysicianAssignment("GROUP")}
                                />
                                {t(
                                  "hr.physicianGroupNetwork",
                                  "Group physician (all clinics in this clinic group)",
                                )}
                              </label>
                            </div>
                          </div>
                        ) : null}
                        {empLoginRole === "PHYSICIAN" || empLoginRole === "NURSE" ? (
                          <div className="space-y-2 sm:col-span-2">
                            <Label required>{t("hr.clinicalSpecialty", "Clinical specialty")}</Label>
                            <select
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                              value={empClinicalSpecialty}
                              onChange={(e) => setEmpClinicalSpecialty(e.target.value)}
                            >
                              <option value="">{t("hr.pickClinicalSpecialty", "Select specialty…")}</option>
                              {clinicalSpecialtyItems.map((item) => (
                                <option key={item.value} value={item.value}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}
                        {hideProvisionClinic ? (
                          <p className="text-xs text-muted-foreground sm:col-span-2">
                            {t(
                              "hr.groupPhysicianClinicHiddenHint",
                              "Group physicians are assigned across all clinics in the clinic group — no single clinic selection is required.",
                            )}
                          </p>
                        ) : null}
                        {provisionLogin && isOrgWideUserRole(empLoginRole) ? (
                          <p className="text-xs text-muted-foreground sm:col-span-2">
                            {t(
                              "hr.orgWideRoleClinicHiddenHint",
                              "This organization-wide role does not require clinic assignment — HR uses your scoped clinic only as the employee record home clinic.",
                            )}
                          </p>
                        ) : null}
                        {showProvisionClinicPicker ? (
                          <div className="space-y-2 sm:col-span-2">
                            <Label required>{t("hr.clinic")}</Label>
                            {provisionClinicItems.length === 0 ? (
                              <p className="text-sm text-muted-foreground">
                                {t(
                                  "hr.noAssignableClinics",
                                  "No clinics are assigned to your HR account yet. Ask a group administrator to grant clinic HR access.",
                                )}
                              </p>
                            ) : (
                              <SearchablePickList
                                items={provisionClinicItems}
                                value={empClinic}
                                selectedItem={empClinicSelectedItem}
                                alwaysEditable
                                invalid={Boolean(provisionClinicScopeError)}
                                onValueChange={(id, item) => {
                                  setEmpClinic(id);
                                  if (item) {
                                    setPinnedEmpClinicItem(item);
                                    setEmpClinicQuery(item.label);
                                  } else if (!id) {
                                    setPinnedEmpClinicItem(null);
                                    setEmpClinicQuery("");
                                  }
                                }}
                                onSearchQueryChange={setEmpClinicQuery}
                                searchPlaceholder={t("appointments.filterClinic", "Type clinic name…")}
                                placeholder={t("hr.pickClinic", "Select clinic…")}
                                emptyMessage={t("admin.rbacNoUsersMatch", "No matches.")}
                                localFilter
                              />
                            )}
                            {provisionClinicScopeError ? (
                              <p className="text-sm text-destructive">{provisionClinicScopeError}</p>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <>
                    <div className="space-y-2 sm:col-span-2">
                      <Label required>{t("hr.linkedLoginAccount", "Linked login account")}</Label>
                      <p className="text-xs text-muted-foreground">
                        {t(
                          "hr.linkedLoginAccountRequiredHint",
                          "Required — pick an organization user created by admin that does not already have an HR employee record.",
                        )}
                      </p>
                      <SearchablePickList
                        items={linkedUserItems}
                        value={empLinkedUserId}
                        selectedItem={linkedUserSelectedItem}
                        onValueChange={(id) => {
                          setEmpLinkedUserId(id);
                          const item = linkedUserItems.find((u) => u.value === id);
                          const user = unlinkedUsers.find((u) => u.id === id);
                          if (item) setPinnedLinkedUserItem(item);
                          if (user) {
                            setEmpLinkedUserRole(user.role);
                            setEmpEmail(user.email);
                            const { firstNameEn, lastNameEn } = splitDisplayName(user.displayName);
                            setEmpFn(firstNameEn);
                            setEmpLn(lastNameEn);
                            if (isOrgWideUserRole(user.role)) {
                              setEmpAssignedClinicIds([]);
                            } else {
                              setEmpAssignedClinicIds([]);
                              setEmpClinic("");
                              setPinnedEmpClinicItem(null);
                            }
                          }
                        }}
                        onSearchQueryChange={linkedUserSearch.setSearch}
                        onOpen={linkedUserSearch.handleOpen}
                        searchPlaceholder={t("hr.linkedLoginAccountSearch", "Type name, email, or role…")}
                        placeholder={t("hr.pickLinkedLoginAccount", "Select login account…")}
                        emptyMessage={t("hr.noUnlinkedUsers", "No unlinked organization users.")}
                        localFilter={false}
                        minSearchLength={0}
                        idleMessage={t("hr.linkedLoginAccountIdle", "Pick an unlinked user to continue.")}
                      />
                      {empLinkedUserId ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => {
                            setEmpLinkedUserId("");
                            setPinnedLinkedUserItem(null);
                            setEmpLinkedUserRole("");
                            setEmpAssignedClinicIds([]);
                            setEmpClinic("");
                            setPinnedEmpClinicItem(null);
                          }}
                        >
                          {t("hr.clearLinkedLoginAccount", "Clear linked account")}
                        </Button>
                      ) : null}
                    </div>
                    {empLinkedUserRole ? (
                      <div className="space-y-2 sm:col-span-2">
                        <Label>{t("admin.role", "Role")}</Label>
                        <Input value={formatUserRole(empLinkedUserRole, t)} readOnly />
                      </div>
                    ) : null}
                    <div className="space-y-2 sm:col-span-2">
                      {showClinicAssignment ? (
                        <>
                          <Label required={requiresClinicAssignment}>
                            {t("admin.assignedClinics", "Assigned clinics")}
                          </Label>
                          <p className="text-xs text-muted-foreground">
                            {requiresClinicAssignment
                              ? t(
                                  "admin.assignedClinicsRequiredHint",
                                  "Select at least one clinic for clinic administrator or branch manager.",
                                )
                              : t(
                                  "hr.assignedClinicsOptionalHint",
                                  "Select one or more clinics for this employee, same as organization admin user setup.",
                                )}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {clinics.map((c) => {
                              const on = empAssignedClinicIds.includes(c.id);
                              return (
                                <Button
                                  key={c.id}
                                  type="button"
                                  size="sm"
                                  variant={on ? "default" : "outline"}
                                  onClick={() => {
                                    setEmpAssignedClinicIds((ids) => {
                                      const next = on ? ids.filter((x) => x !== c.id) : [...ids, c.id];
                                      setEmpClinic(next[0] ?? "");
                                      return next;
                                    });
                                  }}
                                >
                                  {formatClinicName(c, i18n.language)}
                                </Button>
                              );
                            })}
                          </div>
                        </>
                      ) : empLinkedUserRole ? (
                        <>
                          <Label required>{t("hr.clinic")}</Label>
                          <SearchablePickList
                            items={clinicItems}
                            value={empClinic}
                            selectedItem={empClinicSelectedItem}
                            onValueChange={(id) => {
                              setEmpClinic(id);
                              const item = clinicItems.find((c) => c.value === id);
                              if (item) setPinnedEmpClinicItem(item);
                            }}
                            searchPlaceholder={t("appointments.filterClinic", "Type clinic name…")}
                            placeholder={t("hr.pickClinic")}
                          />
                        </>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          {t("hr.selectLinkedUserForClinic", "Select a linked login account to assign clinics.")}
                        </p>
                      )}
                    </div>
                      </>
                    )}
                    {!provisionLogin ? (
                      <>
                    <div className="space-y-2">
                      <Label required>{t("patients.firstNameEn")}</Label>
                      <Input value={empFn} onChange={(e) => setEmpFn(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label required>{t("patients.lastNameEn")}</Label>
                      <Input value={empLn} onChange={(e) => setEmpLn(e.target.value)} />
                    </div>
                      </>
                    ) : null}
                    <div className="space-y-2">
                      <Label>{t("patients.firstNameAr")}</Label>
                      <Input value={empFnAr} onChange={(e) => setEmpFnAr(e.target.value)} dir="auto" />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("patients.lastNameAr")}</Label>
                      <Input value={empLnAr} onChange={(e) => setEmpLnAr(e.target.value)} dir="auto" />
                    </div>
                    {!provisionLogin ? (
                    <div className="space-y-2">
                      <Label>{t("hr.email")}</Label>
                      <Input type="email" value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} />
                    </div>
                    ) : null}
                    <div className="space-y-2">
                      <Label required>{t("hr.phone")}</Label>
                      <Input
                        className="ltr-nums"
                        inputMode="numeric"
                        value={empPhone}
                        onChange={(e) => setEmpPhone(e.target.value.replace(/\D/g, "").slice(0, 20))}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("hr.employmentType")}</Label>
                      <SearchablePickList
                        items={empTypeItems}
                        value={empType}
                        selectedItem={empTypeSelectedItem}
                        onValueChange={(id) => {
                          setEmpType(id);
                          const item = empTypeItems.find((x) => x.value === id);
                          if (item) setPinnedEmpTypeItem(item);
                        }}
                        searchPlaceholder={t("hr.filterEmpType")}
                        placeholder={t("hr.employmentType")}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("hr.salaryBase", { currency: orgBaseCurrency })}</Label>
                      <Input className="ltr-nums" type="number" value={empSalary} onChange={(e) => setEmpSalary(e.target.value)} />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("hr.salaryCurrency", "Salary currency")}</Label>
                      <BaseCurrencySelect value={empSalaryCurrency} onChange={setEmpSalaryCurrency} />
                      <p className="text-xs text-muted-foreground">
                        {t("hr.salaryCurrencyOrgDefaultHint", { currency: orgBaseCurrency })}
                      </p>
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label>{t("hr.commissionPercent", "Commission (%)")}</Label>
                      <Input
                        className="ltr-nums"
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        inputMode="decimal"
                        value={empCommissionPercent}
                        onChange={(e) => setEmpCommissionPercent(e.target.value)}
                        placeholder="0"
                      />
                      <p className="text-xs text-muted-foreground">
                        {t(
                          "hr.commissionPercentHint",
                          "Optional — percentage of revenue this employee brings to the clinic or group.",
                        )}
                      </p>
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label>{t("hr.idDocument")}</Label>
                      <div>
                        <DocumentPickButton slot="EMPLOYEE_ID" docName={t("hr.idDocument")} onFiles={(files) => setEmpIdDocFile(files[0] ?? null)} />
                      </div>
                      {empIdDocFile ? <p className="text-xs text-muted-foreground ltr-nums">{empIdDocFile.name}</p> : null}
                    </div>
                    <div className="sm:col-span-2">
                      <CreateActionButton
                        type="button"
                        disabled={createEmpMut.isPending}
                        onClick={handleCreateEmployee}
                      >
                        {t("hr.saveEmployee")}
                      </CreateActionButton>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                disabled={!ecfNum.trim() && !ecfClinic.trim() && !ecfName.trim() && !ecfTitle.trim() && !ecfSalary.trim()}
                onClick={() => {
                  setEcfNum("");
                  setEcfClinic("");
                  setEcfName("");
                  setEcfTitle("");
                  setEcfSalary("");
                }}
              >
                {t("patients.clearColFilters", "Clear column filters")}
              </Button>
            </div>
            <ResponsiveTable>
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-muted/60">
                  <tr>
                    <SortableTh
                      label={t("hr.employeeId", "Employee ID")}
                      column="employeeNumber"
                      sortBy={empSortBy}
                      sortOrder={empSortOrder}
                      onSort={onEmpSort}
                      filterValue={ecfNum}
                      onFilterChange={setEcfNum}
                    />
                    <SortableTh
                      label={t("hr.name")}
                      column="lastNameEn"
                      sortBy={empSortBy}
                      sortOrder={empSortOrder}
                      onSort={onEmpSort}
                      filterValue={ecfName}
                      onFilterChange={setEcfName}
                    />
                    <SortableTh
                      label={t("hr.jobTitle")}
                      column="jobTitle"
                      sortBy={empSortBy}
                      sortOrder={empSortOrder}
                      onSort={onEmpSort}
                      filterValue={ecfTitle}
                      onFilterChange={setEcfTitle}
                    />
                    <FilterTh className="text-start" label={t("hr.clinic")} value={ecfClinic} onChange={setEcfClinic} />
                    <th className="px-2 py-2 text-start text-xs font-medium text-muted-foreground">
                      {t("hr.recordStatus", "Status")}
                    </th>
                    {empView === "archived" ? (
                      <>
                        <th className="px-2 py-2 text-start text-xs font-medium text-muted-foreground">
                          {t("hr.createdAt", "Created")}
                        </th>
                        <th className="px-2 py-2 text-start text-xs font-medium text-muted-foreground">
                          {t("hr.deactivatedAt", "Deactivated")}
                        </th>
                        <th className="px-2 py-2 text-start text-xs font-medium text-muted-foreground">
                          {t("hr.archivedAt", "Archived")}
                        </th>
                      </>
                    ) : null}
                    <SortableTh
                      label={t("hr.salaryBase", { currency: orgBaseCurrency })}
                      column="salaryBase"
                      sortBy={empSortBy}
                      sortOrder={empSortOrder}
                      onSort={onEmpSort}
                      filterValue={ecfSalary}
                      onFilterChange={setEcfSalary}
                    />
                    {canManage ? (
                      <th className="px-2 py-2 text-end text-xs font-medium text-muted-foreground">
                        {t("common.actions", "Actions")}
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {filteredEmpRows.map((e) => (
                    <tr
                      key={e.id}
                      role="link"
                      tabIndex={0}
                      className="cursor-pointer border-t border-border transition-colors hover:bg-muted/50"
                      onClick={() => navigate(`/hr/employees/${e.id}`)}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" || ev.key === " ") {
                          ev.preventDefault();
                          navigate(`/hr/employees/${e.id}`);
                        }
                      }}
                    >
                      <td className="px-2 py-2 font-mono text-xs ltr-nums">{e.employeeNumber}</td>
                      <td className="px-2 py-2">{formatEmployeeName(e, i18n.language)}</td>
                      <td className="px-2 py-2 text-muted-foreground">{e.jobTitle}</td>
                      <td className="px-2 py-2 text-start align-middle text-muted-foreground">
                        {formatClinicNameFields(e.clinicNameEn, e.clinicNameAr ?? null, i18n.language)}
                      </td>
                      <td className="px-2 py-2">
                        <Badge variant={e.recordStatus === "INACTIVE" ? "outline" : "secondary"}>
                          {t(`hr.recordStatuses.${e.recordStatus}`, e.recordStatus)}
                        </Badge>
                      </td>
                      {empView === "archived" ? (
                        <>
                          <td className="px-2 py-2 text-xs text-muted-foreground ltr-nums">{formatEmpWhen(e.createdAt)}</td>
                          <td className="px-2 py-2 text-xs text-muted-foreground ltr-nums">
                            {formatEmpWhen(e.linkedUserDeactivatedAt ?? e.resignationDate)}
                          </td>
                          <td className="px-2 py-2 text-xs text-muted-foreground ltr-nums">{formatEmpWhen(e.deletedAt)}</td>
                        </>
                      ) : null}
                      <td className="px-2 py-2 ltr-nums">{formatEmployeeSalaryAmount(e, clinics, locale, orgBaseCurrency)}</td>
                      {canManage ? (
                        <td className="px-2 py-2 text-end">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={t("hr.employeeActions", "Employee actions")}
                                disabled={deleteEmpMut.isPending || deactivateEmpMut.isPending || reactivateEmpMut.isPending || restoreEmpMut.isPending}
                                onClick={(ev) => {
                                  ev.preventDefault();
                                  ev.stopPropagation();
                                }}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onClick={(ev) => ev.stopPropagation()}>
                              {empView === "active" ? (
                                <>
                                  {e.recordStatus === "ACTIVE" && canHrLifecycleChange(e) ? (
                                    <DropdownMenuItem
                                      onSelect={() =>
                                        setEmployeeToDeactivate(employeeRowToTarget(e, i18n.language))
                                      }
                                    >
                                      <UserX className="me-2 h-4 w-4" />
                                      {t("hr.deactivate", "Deactivate")}
                                    </DropdownMenuItem>
                                  ) : e.recordStatus === "ACTIVE" ? null : (
                                    <DropdownMenuItem onSelect={() => setEmployeeToReactivate(e)}>
                                      <UserCheck className="me-2 h-4 w-4" />
                                      {t("hr.rehire", "Re-hire")}
                                    </DropdownMenuItem>
                                  )}
                                  {canArchive && canHrLifecycleChange(e) ? (
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      onSelect={() => setEmployeeToDelete(employeeRowToTarget(e, i18n.language))}
                                    >
                                      <Trash2 className="me-2 h-4 w-4" />
                                      {t("hr.archiveEmployee", "Archive")}
                                    </DropdownMenuItem>
                                  ) : null}
                                </>
                              ) : (
                                <>
                                  {e.deletedAt ? (
                                    <DropdownMenuItem
                                      onSelect={() => restoreEmpMut.mutate(e.id)}
                                    >
                                      <UserCheck className="me-2 h-4 w-4" />
                                      {t("hr.restoreEmployee", "Restore")}
                                    </DropdownMenuItem>
                                  ) : e.recordStatus === "INACTIVE" ? (
                                    <DropdownMenuItem onSelect={() => setEmployeeToReactivate(e)}>
                                      <UserCheck className="me-2 h-4 w-4" />
                                      {t("hr.rehire", "Re-hire")}
                                    </DropdownMenuItem>
                                  ) : null}
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
            <TablePagination
              page={empPage}
              pageSize={empPs}
              total={empTotal}
              totalPages={empTotalPages}
              disabled={employees.isFetching}
              onPageChange={setEmpPage}
              onPageSizeChange={(s) => {
                setEmpPs(s);
                setEmpPage(1);
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      <EmployeeReactivateDialog
        open={employeeToReactivate != null}
        onOpenChange={(open) => {
          if (!open && !reactivateEmpMut.isPending) setEmployeeToReactivate(null);
        }}
        employee={
          employeeToReactivate
            ? {
                employeeNumber: employeeToReactivate.employeeNumber,
                firstNameEn: employeeToReactivate.firstNameEn,
                lastNameEn: employeeToReactivate.lastNameEn,
                firstNameAr: employeeToReactivate.firstNameAr,
                lastNameAr: employeeToReactivate.lastNameAr,
                resignationDate: employeeToReactivate.resignationDate,
              }
            : null
        }
        pending={reactivateEmpMut.isPending}
        onConfirm={(startDate) => {
          if (employeeToReactivate) {
            reactivateEmpMut.mutate({ employeeId: employeeToReactivate.id, startDate });
          }
        }}
      />

      <EmployeeDeleteConfirmDialog
        open={employeeToDelete != null}
        onOpenChange={(open) => {
          if (!open && !deleteEmpMut.isPending) setEmployeeToDelete(null);
        }}
        employee={employeeToDelete}
        pending={deleteEmpMut.isPending}
        onConfirm={() => {
          if (employeeToDelete) deleteEmpMut.mutate(employeeToDelete.id);
        }}
      />

      <EmployeeDeactivateConfirmDialog
        open={employeeToDeactivate != null}
        onOpenChange={(open) => {
          if (!open && !deactivateEmpMut.isPending) setEmployeeToDeactivate(null);
        }}
        employee={employeeToDeactivate}
        pending={deactivateEmpMut.isPending}
        onConfirm={(resignationDate) => {
          if (employeeToDeactivate) {
            deactivateEmpMut.mutate({ employeeId: employeeToDeactivate.id, resignationDate });
          }
        }}
      />

      {tab === "attendance" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("hr.attendance")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("hr.attendanceIntro", "Record new attendance and review history by employee and date.")}</p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <CardTitle className="mb-2 text-sm font-medium">{t("hr.recordAttendance")}</CardTitle>
              <div className={filterToolbarClassName}>
                <div className={filterFieldClassName}>
                  <Label required>{t("hr.employee")}</Label>
                  <SearchablePickList
                    items={employeePickItems}
                    value={attEmp}
                    onValueChange={setAttEmp}
                    searchPlaceholder={t("hr.searchPlaceholder", "Name or number")}
                    placeholder={t("hr.pickEmployee")}
                  />
                </div>
                <div className={filterFieldClassName}>
                  <Label>{t("hr.workDate")}</Label>
                  <Input className="ltr-nums" type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} />
                </div>
                <div className={filterActionsClassName}>
                  <CreateActionButton type="button" disabled={createAtt.isPending} onClick={handleCreateAttendance}>
                    {t("hr.submitAttendance")}
                  </CreateActionButton>
                </div>
              </div>
              {attValidation.formErr ? <p className="text-sm text-destructive">{attValidation.formErr}</p> : null}
            </div>
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-medium">{t("hr.attendanceHistory", "Attendance history")}</CardTitle>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  disabled={!acfDate.trim() && !acfEmp.trim() && !acfClinic.trim() && !acfStat.trim()}
                  onClick={() => {
                    setAcfDate("");
                    setAcfEmp("");
                    setAcfClinic("");
                    setAcfStat("");
                  }}
                >
                  {t("patients.clearColFilters", "Clear column filters")}
                </Button>
              </div>
              <div className={filterToolbarClassName}>
                <div className={filterFieldClassName}>
                  <Label>{t("hr.filterEmployee", "Filter employee")}</Label>
                  <SearchablePickList
                    items={[{ value: "", label: t("hr.anyEmployee", "Any") }, ...employeePickItems]}
                    value={attListEmp}
                    onValueChange={(v) => {
                      setAttListEmp(v);
                      setAttPage(1);
                    }}
                    searchPlaceholder={t("hr.searchPlaceholder", "Name or number")}
                    placeholder={t("hr.employee")}
                  />
                </div>
                <div className={filterFieldClassName}>
                  <Label>{t("hr.from", "From")}</Label>
                  <Input className="ltr-nums" type="date" value={attFrom} onChange={(e) => { setAttFrom(e.target.value); setAttPage(1); }} />
                </div>
                <div className={filterFieldClassName}>
                  <Label>{t("hr.to", "To")}</Label>
                  <Input className="ltr-nums" type="date" value={attTo} onChange={(e) => { setAttTo(e.target.value); setAttPage(1); }} />
                </div>
                <div className={filterFieldClassName}>
                  <Label>{t("hr.status")}</Label>
                  <SearchablePickList
                    items={attStatusItems}
                    value={attListStatus}
                    onValueChange={(v) => {
                      setAttListStatus(v);
                      setAttPage(1);
                    }}
                    searchPlaceholder={t("hr.filterStatus", "Filter status…")}
                    placeholder={t("hr.status")}
                  />
                </div>
              </div>
            </div>
            <ResponsiveTable>
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/60">
                  <tr>
                    <SortableTh
                      label={t("hr.workDate")}
                      column="workDate"
                      sortBy={attSortBy}
                      sortOrder={attSortOrder}
                      onSort={onAttSort}
                      filterValue={acfDate}
                      onFilterChange={setAcfDate}
                    />
                    <FilterTh label={t("hr.employee")} value={acfEmp} onChange={setAcfEmp} />
                    <FilterTh label={t("hr.clinic")} value={acfClinic} onChange={setAcfClinic} />
                    <SortableTh
                      label={t("hr.status")}
                      column="status"
                      sortBy={attSortBy}
                      sortOrder={attSortOrder}
                      onSort={onAttSort}
                      filterValue={acfStat}
                      onFilterChange={setAcfStat}
                    />
                  </tr>
                </thead>
                <tbody>
                  {filteredAttRows.map((a) => (
                    <tr key={a.id} className="border-t border-border">
                      <td className="px-3 py-2 ltr-nums">{a.workDate}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium">
                          {a.employeeFirstNameEn || a.employeeLastNameEn
                            ? formatEmployeeName(
                                {
                                  firstNameEn: a.employeeFirstNameEn ?? "",
                                  lastNameEn: a.employeeLastNameEn ?? "",
                                  firstNameAr: a.employeeFirstNameAr,
                                  lastNameAr: a.employeeLastNameAr,
                                },
                                i18n.language,
                              )
                            : (a.employeeFullName ?? "—")}
                        </span>
                        <span className="ms-2 font-mono text-xs text-muted-foreground ltr-nums">
                          {a.employeeNumber ?? a.employeeId.slice(0, 8)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-start align-middle text-muted-foreground">
                        {formatClinicNameFields(a.clinicNameEn, null, i18n.language)}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="secondary">{formatAttendanceStatus(a.status, t)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
            <TablePagination
              page={attPage}
              pageSize={attPs}
              total={attTotal}
              totalPages={attTotalPages}
              disabled={attendance.isFetching}
              onPageChange={setAttPage}
              onPageSizeChange={(s) => {
                setAttPs(s);
                setAttPage(1);
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {tab === "leave" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-base">{t("hr.leave")}</CardTitle>
            <Dialog open={leaveReqOpen} onOpenChange={setLeaveReqOpen}>
              <DialogTrigger asChild>
                <CreateActionButton type="button">{t("hr.requestLeave")}</CreateActionButton>
              </DialogTrigger>
              <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                  <DialogTitle>{t("hr.requestLeave")}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-3 pt-2">
                  <div className="space-y-2">
                    <Label required>{t("hr.employee")}</Label>
                    <SearchablePickList
                      items={employeePickItems}
                      value={leaveEmp}
                      onValueChange={setLeaveEmp}
                      searchPlaceholder={t("hr.searchPlaceholder", "Name or number")}
                      placeholder={t("hr.pickEmployee")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("hr.leaveType")}</Label>
                    <SearchablePickList
                      items={leaveTypeItems}
                      value={leaveType}
                      onValueChange={setLeaveType}
                      searchPlaceholder={t("hr.filterLeaveType", "Filter leave type…")}
                      placeholder={t("hr.leaveType")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("hr.start")}</Label>
                    <Input className="ltr-nums" type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("hr.end")}</Label>
                    <Input className="ltr-nums" type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
                  </div>
                  <CreateActionButton type="button" disabled={createLeave.isPending} onClick={handleCreateLeave}>
                    {t("hr.submitLeave")}
                  </CreateActionButton>
                  {leaveValidation.formErr ? <p className="text-sm text-destructive">{leaveValidation.formErr}</p> : null}
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className={filterToolbarClassName}>
              <div className={filterFieldClassName}>
                <Label>{t("hr.filterEmployee", "Filter employee")}</Label>
                <SearchablePickList
                  items={[{ value: "", label: t("hr.anyEmployee", "Any") }, ...employeePickItems]}
                  value={leaveListEmp}
                  onValueChange={(v) => {
                    setLeaveListEmp(v);
                    setLeavePage(1);
                  }}
                  searchPlaceholder={t("hr.searchPlaceholder", "Name or number")}
                  placeholder={t("hr.employee")}
                />
              </div>
              <div className={filterFieldClassName}>
                <Label>{t("hr.status")}</Label>
                <SearchablePickList
                  items={leaveStatusItems}
                  value={leaveListStatus}
                  onValueChange={(v) => {
                    setLeaveListStatus(v);
                    setLeavePage(1);
                  }}
                  searchPlaceholder={t("hr.filterStatus", "Filter status…")}
                  placeholder={t("hr.status")}
                />
              </div>
              <div className={filterFieldClassName}>
                <Label>{t("hr.startFrom", "Start from")}</Label>
                <Input className="ltr-nums" type="date" value={leaveFrom} onChange={(e) => { setLeaveFrom(e.target.value); setLeavePage(1); }} />
              </div>
              <div className={filterFieldClassName}>
                <Label>{t("hr.startTo", "Start to")}</Label>
                <Input className="ltr-nums" type="date" value={leaveTo} onChange={(e) => { setLeaveTo(e.target.value); setLeavePage(1); }} />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs"
                disabled={!lcfType.trim() && !lcfDates.trim() && !lcfStat.trim()}
                onClick={() => {
                  setLcfType("");
                  setLcfDates("");
                  setLcfStat("");
                }}
              >
                {t("patients.clearColFilters", "Clear column filters")}
              </Button>
            </div>
            <ResponsiveTable>
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/60">
                  <tr>
                    <SortableTh
                      label={t("hr.leaveType")}
                      column="type"
                      sortBy={leaveSortBy}
                      sortOrder={leaveSortOrder}
                      onSort={onLeaveSort}
                      filterValue={lcfType}
                      onFilterChange={setLcfType}
                    />
                    <SortableTh
                      label={t("hr.dates")}
                      column="startDate"
                      sortBy={leaveSortBy}
                      sortOrder={leaveSortOrder}
                      onSort={onLeaveSort}
                      filterValue={lcfDates}
                      onFilterChange={setLcfDates}
                    />
                    <SortableTh
                      label={t("hr.status")}
                      column="status"
                      sortBy={leaveSortBy}
                      sortOrder={leaveSortOrder}
                      onSort={onLeaveSort}
                      filterValue={lcfStat}
                      onFilterChange={setLcfStat}
                    />
                    <th className="align-top px-2 py-2 text-xs font-medium text-muted-foreground">{t("common.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeaveRows.map((l) => (
                    <tr key={l.id} className="border-t border-border">
                      <td className="px-3 py-2">{formatLeaveType(l.type, t)}</td>
                      <td className="px-3 py-2 ltr-nums text-xs">
                        {l.startDate} → {l.endDate}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={l.status === "APPROVED" ? "default" : "secondary"}
                          className={l.status === "REJECTED" ? "border-destructive/60 text-destructive" : undefined}
                        >
                          {formatLeaveStatus(l.status, t)}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-end">
                        {l.status === "PENDING" ? (
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="secondary" onClick={() => leaveStatus.mutate({ id: l.id, status: "APPROVED" })}>
                              {t("hr.approve")}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => leaveStatus.mutate({ id: l.id, status: "REJECTED" })}>
                              {t("hr.reject")}
                            </Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTable>
            <TablePagination
              page={leavePage}
              pageSize={leavePs}
              total={leaveTotal}
              totalPages={leaveTotalPages}
              disabled={leave.isFetching}
              onPageChange={setLeavePage}
              onPageSizeChange={(s) => {
                setLeavePs(s);
                setLeavePage(1);
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {tab === "insights" && showInsightsTab ? <OrgInsightsPanel /> : null}

      <Dialog open={Boolean(createdLoginCredentials)} onOpenChange={(open) => !open && setCreatedLoginCredentials(null)}>
        <DialogContent className="max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("hr.loginCredentialsTitle", "Employee login credentials")}</DialogTitle>
          </DialogHeader>
          {createdLoginCredentials ? (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                {t(
                  "hr.loginCredentialsIntro",
                  "Share these credentials with the employee. The password will not be shown again.",
                )}
              </p>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("auth.email")}</p>
                <p className="font-mono ltr-nums">{createdLoginCredentials.email}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t("admin.tempPassword", "Temporary password")}
                </p>
                <p className="font-mono ltr-nums">{createdLoginCredentials.password}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("admin.role", "Role")}</p>
                <p>{formatUserRole(createdLoginCredentials.role, t)}</p>
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={() => {
                  setCreatedLoginCredentials(null);
                  void qc.invalidateQueries({ queryKey: ["hr"] });
                }}
              >
                {t("common.done", "Done")}
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function employeeRowToTarget(e: EmployeeDto, language: string): EmployeeDeleteTarget {
  return {
    id: e.id,
    employeeNumber: e.employeeNumber,
    firstNameEn: e.firstNameEn,
    lastNameEn: e.lastNameEn,
    firstNameAr: e.firstNameAr,
    lastNameAr: e.lastNameAr,
    clinicId: e.clinicId,
    clinicNameEn: e.clinicNameEn,
    clinicLabel: formatClinicNameFields(e.clinicNameEn, e.clinicNameAr ?? null, language),
    jobTitle: e.jobTitle,
    employmentType: e.employmentType,
    hireDate: e.hireDate,
    salaryBase: e.salaryBase,
    salaryCurrency: e.salaryCurrency,
    salaryCurrencyEffective: e.salaryCurrencyEffective,
  };
}
