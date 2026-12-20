import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AppointmentStatusBadge } from "@/components/appointment-status-badge";
import { appointmentStatusClassName } from "@/components/appointment-status";
import { NoShowRiskChip } from "@/components/no-show-risk-chip";
import { DepositBadge } from "@/components/deposit-badge";
import { DepositPanel } from "./deposit-panel";
import { TelehealthPanel, VideoVisitBadge } from "@/features/telehealth/telehealth-panel";
import { noShowRiskExplanation, noShowRiskSuggestionText } from "@/lib/no-show-risk";
import { AppointmentSourceBadges } from "@/components/appointment-source-badges";
import { Badge } from "@/components/ui/badge";
import { AppointmentDeleteConfirmDialog } from "@/features/appointments/appointment-delete-confirm-dialog";
import { SearchablePickList, type PickListItem } from "@/components/searchable-pick-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppointmentQuery, useClinicQuery, useClinicsQuery, usePatientQuery, usePatientsQuery, useSchedulingPhysiciansQuery } from "@/lib/api-hooks";
import type { AppointmentDto } from "@/lib/api-types";
import { ApiError, apiDelete, apiPatch } from "@/lib/http";
import { canDeleteAppointment } from "@/lib/appointment-delete-policy";
import { canEditAppointmentFees } from "@/lib/appointment-encounter-money-policy";
import { patientToPickListItem } from "@/lib/patient-display";
import { resolvePickListSelectedItem } from "@/lib/pick-list-utils";
import { formatClinicianDisplayName } from "@/lib/employee-display";
import { useDebouncedPickListSearch } from "@/lib/pick-list-utils";
import { physicianToPickListItem } from "@/lib/physician-display";
import { nativeSelectClassName } from "@/lib/form-control-styles";
import { DatetimeLocalField } from "@/components/datetime-local-field";
import { formatClinicName, localeForLanguage } from "@/lib/locale-display";
import { formatMoneyAmount } from "@/lib/money-display";
import { useClinicCurrencyResolver } from "@/lib/use-clinic-currency-resolver";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { PatientChartAlerts } from "@/components/patient-chart-alerts";
import { SendRegistrationLinkButton } from "@/features/patients/onboarding/send-registration-link-dialog";
import { AppointmentVisitFlowCard } from "@/features/front-desk/appointment-visit-flow-card";
import { OutboundMessageLog } from "@/features/messaging/outbound-message-log";
import { QuickCheckInPanel } from "@/features/front-desk/quick-check-in-panel";
import { ScheduledFeeCollectionFields } from "@/components/scheduled-fee-collection-fields";
import {
  emptyScheduledFeeCollection,
  scheduledFeeCollectionToApi,
  validateScheduledFeeCollection,
  type ScheduledFeeCollectionValue,
} from "@/lib/visit-collection";
import { useNowMs } from "@/lib/use-now";
import { useSyncOnChange } from "@/lib/use-sync-on-change";
import { ENCOUNTER_VISIT_TYPES, formatVisitType } from "@/lib/visit-types";

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const MARKETPLACE_PATIENT_SOURCES = new Set(["KIORLY_MARKETPLACE", "KIORLY_WHATSAPP", "CLINIC_LINK"]);

function isMarketplacePatientSource(source: string | null | undefined): boolean {
  return Boolean(source && MARKETPLACE_PATIENT_SOURCES.has(source));
}

function isReadOnlyStatus(status: string): boolean {
  return status === "COMPLETED";
}

const STATUS_CODES = ["SCHEDULED", "CONFIRMED", "CHECKED_IN", "CANCELLED", "COMPLETED"] as const;
type AppointmentStatusCode = (typeof STATUS_CODES)[number];

function isAppointmentStatusCode(s: string): s is AppointmentStatusCode {
  return (STATUS_CODES as readonly string[]).includes(s);
}

export function AppointmentDetailPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const authUser = useAuthStore((s) => s.user);
  const canDelete = canDeleteAppointment(authUser?.role);
  const canSetAppointmentFees = canEditAppointmentFees(
    authUser?.role,
    authUser?.moneyVisibilityOverrides,
  );
  const { id } = useParams();
  const qc = useQueryClient();
  const { data: apt, isPending, isError, error } = useAppointmentQuery(id);
  const { data: clinics = [] } = useClinicsQuery();
  const { data: aptClinic } = useClinicQuery(apt?.clinicId);
  const resolveClinicCurrency = useClinicCurrencyResolver();
  const readOnly = apt ? isReadOnlyStatus(apt.status) : false;

  const [clinicId, setClinicId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [clinicianId, setClinicianId] = useState("");
  const [pinnedClinicianItem, setPinnedClinicianItem] = useState<PickListItem | null>(null);
  const doctorPickSearch = useDebouncedPickListSearch();
  const patientPickSearch = useDebouncedPickListSearch();

  const { data: patData } = usePatientsQuery({
    search: patientPickSearch.debounced.trim() || undefined,
    page: 1,
    pageSize: 150,
    enabled: Boolean(apt && !readOnly),
  });
  const patients = useMemo(() => patData?.items ?? [], [patData?.items]);

  const { data: physicians = [], isFetching: physiciansFetching } = useSchedulingPhysiciansQuery({
    clinicId: clinicId || undefined,
    search: doctorPickSearch.debounced.trim() || undefined,
    enabled: Boolean(apt && !readOnly),
  });

  const [startsLocal, setStartsLocal] = useState("");
  const [endsLocal, setEndsLocal] = useState("");
  const [notes, setNotes] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [feeCollection, setFeeCollection] = useState<ScheduledFeeCollectionValue>(emptyScheduledFeeCollection());
  const [status, setStatus] = useState("");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [completeBlockedOpen, setCompleteBlockedOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const nowMs = useNowMs();
  const needsCancelReason =
    Boolean(apt) && status === "CANCELLED" && apt?.status !== "CANCELLED" && isMarketplacePatientSource(apt?.bookingSource);

  useSyncOnChange([apt], () => {
    if (!apt) return;
    setClinicId(apt.clinicId);
    setPatientId(apt.patientId);
    setClinicianId(apt.clinicianId);
    setStartsLocal(toDatetimeLocalValue(apt.startsAt));
    setEndsLocal(apt.endsAt ? toDatetimeLocalValue(apt.endsAt) : "");
    setNotes(apt.notes ?? "");
    setFeeAmount(apt.feeAmount != null ? String(apt.feeAmount) : "");
    setFeeCollection({
      mode: apt.scheduledCollectionMode === "MONEY_TRANSFER" ? "MONEY_TRANSFER" : "CASH_ON_VISIT",
      transferChannel: apt.scheduledTransferChannel ?? "",
    });
    setStatus(apt.status);
  });

  const feeCurrency = resolveClinicCurrency(apt?.clinicId);

  const statusLabel = (code: string) => {
    if (!isAppointmentStatusCode(code)) return code;
    const map: Record<AppointmentStatusCode, string> = {
      SCHEDULED: t("appointments.statusScheduled", "Scheduled"),
      CONFIRMED: t("appointments.statusConfirmed", "Confirmed"),
      CHECKED_IN: t("appointments.statusCheckedIn", "Checked in"),
      CANCELLED: t("appointments.statusCancelled", "Cancelled"),
      COMPLETED: t("appointments.statusCompleted", "Completed"),
    };
    return map[code];
  };

  const toastStatusDraft = (code: string) => {
    if (
      apt?.status === "CHECKED_IN" &&
      (code === "SCHEDULED" || code === "CONFIRMED")
    ) {
      toast.success(
        t(
          "appointments.undoCheckInDraftToast",
          "Undo check-in selected ({{status}}). Click Save to clear the ticket and draft visit, then you can start the flow again.",
          { status: statusLabel(code) },
        ),
      );
      return;
    }
    toast.success(
      t("appointments.statusDraftToast", "Status: {{status}}. Click Save to apply.", { status: statusLabel(code) })
    );
  };

  const undoCheckInMut = useMutation({
    mutationFn: () =>
      apiPatch<AppointmentDto>(`/api/v1/appointments/${id}`, { status: "CONFIRMED" }),
    onSuccess: () => {
      setStatus("CONFIRMED");
      setFormErr(null);
      void qc.invalidateQueries({ queryKey: ["appointment", id] });
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["encounters"] });
      void qc.invalidateQueries({ queryKey: ["front-desk"] });
      toast.success(
        t(
          "appointments.undoCheckInDone",
          "Check-in undone. Status is Confirmed — queue ticket and draft visit cleared.",
        ),
      );
    },
    onError: (e: unknown) => {
      const msg =
        e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body
          ? String((e.body as { message?: unknown }).message)
          : e instanceof Error
            ? e.message
            : String(e);
      setFormErr(msg);
      toast.error(msg);
    },
  });

  const selectedPatientMissing = Boolean(patientId && !patients.some((p) => p.id === patientId));
  const { data: extraPatient } = usePatientQuery(selectedPatientMissing ? patientId : undefined);

  const clinicItems: PickListItem[] = useMemo(
    () =>
      clinics.map((c) => ({
        value: c.id,
        label: formatClinicName(c, i18n.language),
        hint: [c.city, c.country].filter(Boolean).join(" · ") || undefined,
      })),
    [clinics, i18n.language],
  );

  const patientItems: PickListItem[] = useMemo(() => {
    if (!apt) return [];
    if (readOnly) {
      return [
        {
          value: apt.patientId,
          label: (apt.patientName?.trim() || t("appointments.patient", "Patient")).trim(),
          hint: apt.patientMrn ?? undefined,
        },
      ];
    }
    return patients.map((p) => patientToPickListItem(p));
  }, [apt, readOnly, patients, t]);

  const patientSelectedItem = useMemo((): PickListItem | null => {
    if (!apt || !patientId) return null;
    const fromApt: PickListItem | null = apt.patientName?.trim()
      ? { value: apt.patientId, label: apt.patientName.trim(), hint: apt.patientMrn ?? undefined }
      : null;
    return resolvePickListSelectedItem(
      patientId,
      patientItems,
      extraPatient ? patientToPickListItem(extraPatient) : null,
      fromApt,
    );
  }, [apt, patientId, patientItems, extraPatient]);

  const physicianItems: PickListItem[] = useMemo(
    () => physicians.map((d) => physicianToPickListItem(d, i18n.language)),
    [physicians, i18n.language],
  );
  const clinicianSelectedItem = useMemo((): PickListItem | null => {
    if (!clinicianId) return null;
    const fromList = physicianItems.find((d) => d.value === clinicianId);
    if (fromList) return fromList;
    if (pinnedClinicianItem?.value === clinicianId) return pinnedClinicianItem;
    if (apt && apt.clinicianId === clinicianId) {
      const label = formatClinicianDisplayName(apt, i18n.language);
      return label !== "—" ? { value: clinicianId, label } : null;
    }
    const selected = physicians.find((d) => d.userId === clinicianId);
    if (selected) return physicianToPickListItem(selected, i18n.language);
    return null;
  }, [clinicianId, physicianItems, pinnedClinicianItem, apt, physicians, i18n.language]);

  const saveMut = useMutation({
    mutationFn: (body: Partial<AppointmentDto> & Record<string, unknown>) =>
      apiPatch<AppointmentDto>(`/api/v1/appointments/${id}`, body),
    onSuccess: (_data, variables) => {
      setFormErr(null);
      void qc.invalidateQueries({ queryKey: ["appointment", id] });
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["encounters"] });
      void qc.invalidateQueries({ queryKey: ["front-desk"] });
      const st = typeof variables.status === "string" ? variables.status : undefined;
      if (st) {
        toast.success(
          t("appointments.savedWithStatus", "Appointment saved. Status is now {{status}}.", { status: statusLabel(st) })
        );
      } else {
        toast.success(t("appointments.saveSuccess", "Appointment saved."));
      }
    },
    onError: (e: unknown) => {
      const msg =
        e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body
          ? String((e.body as { message?: unknown }).message)
          : e instanceof Error
            ? e.message
            : String(e);
      setFormErr(msg);
      toast.error(msg);
    },
  });

  const deleteMut = useMutation({
    mutationFn: () => apiDelete(`/api/v1/appointments/${id}`),
    onSuccess: () => {
      setDeleteDialogOpen(false);
      void qc.invalidateQueries({ queryKey: ["appointments"] });
      void qc.invalidateQueries({ queryKey: ["dashboard", "kpis"] });
      toast.success(t("appointments.deleteSuccess", "Appointment deleted."));
      navigate("/appointments");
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

  const profileIncomplete = apt?.patientProfileComplete === false;

  const tryMarkCompleted = () => {
    if (profileIncomplete) {
      toast.error(
        t(
          "appointments.errorProfileIncomplete",
          "Complete the patient profile before marking this appointment complete.",
        ),
      );
      return;
    }
    if (apt?.openEncounterId) {
      setCompleteBlockedOpen(true);
      return;
    }
    setCompleteDialogOpen(true);
  };

  const onSave = () => {
    if (!id || readOnly) return;
    if (profileIncomplete && (status === "COMPLETED" || status === "CHECKED_IN")) {
      const msg = t(
        "appointments.errorProfileIncomplete",
        "Complete the patient profile before check-in or completing this appointment.",
      );
      setFormErr(msg);
      toast.error(msg);
      return;
    }
    if (status === "COMPLETED" && apt?.openEncounterId) {
      setCompleteBlockedOpen(true);
      return;
    }
    const start = new Date(startsLocal);
    if (Number.isNaN(start.getTime())) {
      const msg = t("appointments.errorStartRequired", "Start date/time is required.");
      setFormErr(msg);
      toast.error(msg);
      return;
    }
    const endProvided = endsLocal.trim().length > 0;
    const end = endProvided ? new Date(endsLocal) : null;
    if (endProvided && Number.isNaN(end!.getTime())) {
      const msg = t("appointments.invalidEndTime", "Enter a valid end time.");
      setFormErr(msg);
      toast.error(msg);
      return;
    }
    if (end != null && end <= start) {
      const msg = t("appointments.endAfterStart", "End time must be after start time.");
      setFormErr(msg);
      toast.error(msg);
      return;
    }
    let feePatch: { feeAmount?: number; scheduledFeeCollection?: ReturnType<typeof scheduledFeeCollectionToApi> } =
      {};
    if (canSetAppointmentFees) {
      const trimmedFee = feeAmount.trim();
      const parsedFee = trimmedFee === "" ? undefined : Number.parseFloat(trimmedFee);
      if (parsedFee !== undefined && (!Number.isFinite(parsedFee) || parsedFee < 0)) {
        const msg = t("appointments.invalidFee", "Enter a valid non-negative scheduled fee.");
        setFormErr(msg);
        toast.error(msg);
        return;
      }
      const feeForPlan = parsedFee ?? (Number.parseFloat(feeAmount) || 0);
      const planErr = feeForPlan > 0 ? validateScheduledFeeCollection(feeForPlan, feeCollection, t) : null;
      if (planErr) {
        setFormErr(planErr);
        toast.error(planErr);
        return;
      }
      feePatch = {
        ...(parsedFee !== undefined ? { feeAmount: parsedFee } : {}),
        scheduledFeeCollection:
          scheduledFeeCollectionToApi(feeForPlan, feeCollection) ?? { mode: "CASH_ON_VISIT" },
      };
    }
    if (needsCancelReason && cancelReason.trim().length < 3) {
      const msg = t("appointments.cancelReasonRequired", "Enter a reason — the Kiorly marketplace patient will see it.");
      setFormErr(msg);
      toast.error(msg);
      return;
    }
    saveMut.mutate({
      ...(needsCancelReason ? { cancellationReason: cancelReason.trim() } : {}),
      clinicId,
      patientId,
      clinicianId,
      startsAt: start.toISOString(),
      endsAt: end ? end.toISOString() : null,
      notes: notes.trim() === "" ? "" : notes,
      status,
      ...feePatch,
    });
  };

  if (isPending) {
    return (
      <div className="space-y-4">
        <p className="text-muted-foreground">{t("common.loading")}</p>
      </div>
    );
  }

  if (isError || !apt) {
    return (
      <div className="space-y-4">
        <p className="text-destructive">{error instanceof Error ? error.message : t("common.error")}</p>
        <Button variant="outline" asChild>
          <Link to="/appointments">{t("appointments.backToList", "Back to appointments")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <AppointmentDeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        appointment={
          apt
            ? {
                id: apt.id,
                patientName: apt.patientName,
                patientMrn: apt.patientMrn,
                startsAt: apt.startsAt,
                endsAt: apt.endsAt,
                clinicianName: apt.clinicianName,
                status: apt.status,
                clinicId: apt.clinicId,
                clinicNameEn: apt.clinicNameEn,
                clinicNameAr: apt.clinicNameAr,
              }
            : null
        }
        pending={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <Dialog open={completeDialogOpen} onOpenChange={setCompleteDialogOpen}>
        <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{t("appointments.confirmCompleteTitle", "Mark appointment completed?")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "appointments.confirmCompleteBody",
              "Completed appointments lock editing. Nothing is saved until you click Save."
            )}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCompleteDialogOpen(false)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setStatus("COMPLETED");
                setCompleteDialogOpen(false);
                toastStatusDraft("COMPLETED");
              }}
            >
              {t("appointments.confirmCompleteAction", "Continue")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={completeBlockedOpen} onOpenChange={setCompleteBlockedOpen}>
        <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>
              {t("appointments.completeBlockedTitle", "Finalize the visit first")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {t(
              "appointments.completeBlockedBody",
              "This appointment has an open encounter. Finalize the encounter to complete the appointment — or open it below to finish documentation.",
            )}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCompleteBlockedOpen(false)}>
              {t("common.cancel", "Cancel")}
            </Button>
            {apt.openEncounterId ? (
              <Button type="button" asChild>
                <Link to={`/encounters/${apt.openEncounterId}`} onClick={() => setCompleteBlockedOpen(false)}>
                  {t("appointments.openEncounterToFinalize", "Open encounter")}
                </Link>
              </Button>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" className="mb-2 h-auto px-0 text-muted-foreground" asChild>
            <Link to="/appointments">← {t("appointments.backToList", "Back to appointments")}</Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{t("appointments.detailTitle", "Appointment")}</h1>
            {apt.patientId ? <PatientChartAlerts patientId={apt.patientId} /> : null}
          </div>
          <p className="text-muted-foreground text-sm">
            {apt.patientName ? (
              <span>
                {t("appointments.patient", "Patient")}: <span className="font-medium text-foreground">{apt.patientName}</span>
              </span>
            ) : null}
            {apt.patientName && apt.clinicianName ? <span className="text-muted-foreground"> · </span> : null}
            {apt.clinicianName ? (
              <span>
                {t("appointments.clinician", "Clinician")}: <span className="font-medium text-foreground">{apt.clinicianName}</span>
              </span>
            ) : null}
          </p>
          <p className="text-xs text-muted-foreground ltr-nums">{t("appointments.referenceId", "Reference")}: {apt.id}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SendRegistrationLinkButton appointmentId={apt.id} testId="appointment-send-registration-link" />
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
              {t("appointments.delete", "Delete")}
            </Button>
          ) : null}
          <AppointmentStatusBadge status={apt.status} />
          <VideoVisitBadge serviceLocation={apt.serviceLocation} />
          <AppointmentSourceBadges
            bookingSource={apt.bookingSource}
            isNewPatientAtBooking={apt.isNewPatientAtBooking}
            patientProfileComplete={apt.patientProfileComplete}
          />
          {apt.whatsappConfirmedAt ? (
            <Badge variant="secondary" className="font-normal">
              {t("appointments.whatsappConfirmedChip", "Confirmed by WhatsApp")}
            </Badge>
          ) : null}
          <NoShowRiskChip risk={apt.noShowRisk} />
          <DepositBadge deposit={apt.deposit} />
        </div>
      </div>
      {profileIncomplete ? (
        <div className="rounded-md border border-[hsl(var(--warning)/0.5)] bg-amber-500/10 px-3 py-2.5 text-sm text-[hsl(var(--warning))] ">
          <p>
            {t(
              "appointments.profileIncompleteBanner",
              "This is a first-visit booking with an incomplete patient profile. Finish registration before check-in, starting an encounter, or completing the appointment.",
            )}
          </p>
          <Button asChild variant="outline" size="sm" className="mt-2">
            <Link to={`/patients/${apt.patientId}`}>{t("appointments.completePatientProfile", "Complete patient profile")}</Link>
          </Button>
        </div>
      ) : null}
      {apt.noShowRisk && apt.noShowRisk.band !== "LOW" ? (
        <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm" data-testid="no-show-risk-detail">
          <p className="text-muted-foreground">{noShowRiskExplanation(apt.noShowRisk, t)}</p>
          {noShowRiskSuggestionText(apt.noShowRisk, t) ? (
            <p className="mt-1 font-medium">{noShowRiskSuggestionText(apt.noShowRisk, t)}</p>
          ) : null}
        </div>
      ) : null}

      <TelehealthPanel apt={apt} />

      <DepositPanel
        appointmentId={apt.id}
        upcoming={(apt.status === "SCHEDULED" || apt.status === "CONFIRMED") && new Date(apt.startsAt).getTime() > nowMs}
      />

      {formErr ? <p className="text-sm text-destructive">{formErr}</p> : null}

      {readOnly ? (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {t("appointments.readOnlyHint", "This appointment is completed and cannot be edited.")}
        </p>
      ) : null}

      {!profileIncomplete ? (
        <QuickCheckInPanel
          appointment={apt}
          currency={resolveClinicCurrency(apt.clinicId) ?? "AED"}
          examRoomOptions={
            aptClinic?.frontDeskRoomLabels?.length ? aptClinic.frontDeskRoomLabels : ["Room 1", "Room 2", "Room 3"]
          }
        />
      ) : null}
      <AppointmentVisitFlowCard appointment={apt} />
      <OutboundMessageLog patientId={apt.patientId} appointmentId={apt.id} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("appointments.editSection", "Details")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label required>{t("appointments.clinic")}</Label>
            <SearchablePickList
              items={clinicItems}
              value={clinicId}
              onValueChange={setClinicId}
              disabled={readOnly}
              searchPlaceholder={t("appointments.filterClinic", "Type clinic name…")}
              placeholder={t("appointments.pick")}
              emptyMessage={t("appointments.noClinicMatch", "No clinics match.")}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label required>{t("appointments.patient")}</Label>
            {!readOnly ? (
              <p className="text-xs text-muted-foreground">
                {t("encounters.selectPatientHint", "Search by name or MRN, then choose a row.")}
              </p>
            ) : null}
            <SearchablePickList
              items={patientItems}
              value={patientId}
              selectedItem={patientSelectedItem}
              onValueChange={setPatientId}
              onSearchQueryChange={patientPickSearch.setSearch}
              onOpen={patientPickSearch.handleOpen}
              disabled={readOnly}
              searchPlaceholder={t("encounters.patientSearchPlaceholder", "Type name or MRN to filter…")}
              placeholder={t("appointments.pick")}
              emptyMessage={t("encounters.noPatientsMatch", "No patients match.")}
              localFilter={false}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label required>{t("appointments.clinician")}</Label>
            {readOnly ? (
              <p className="flex min-h-11 items-center rounded-md border border-input bg-muted/40 px-3 py-2 text-sm">
                {formatClinicianDisplayName(apt ?? {}, i18n.language)}
              </p>
            ) : (
              <SearchablePickList
                items={physicianItems}
                value={clinicianId}
                selectedItem={clinicianSelectedItem}
                onValueChange={(id) => {
                  setClinicianId(id);
                  const item = physicianItems.find((d) => d.value === id);
                  if (item) setPinnedClinicianItem(item);
                }}
                onSearchQueryChange={doctorPickSearch.setSearch}
                onOpen={doctorPickSearch.handleOpen}
                disabled={readOnly}
                searchPlaceholder={t("appointments.filterPhysician", "Type physician name, Arabic name, or email…")}
                placeholder={t("appointments.pickPhysician")}
                emptyMessage={
                  physiciansFetching && physicianItems.length === 0
                    ? t("common.loading")
                    : t("appointments.noPhysicians", "No physicians found.")
                }
                localFilter={false}
                minSearchLength={0}
                idleMessage={t("operations.doctorSearchIdle", "Type a name or pick from the list.")}
              />
            )}
          </div>
          <div className="space-y-2">
            <Label required>{t("appointments.starts")}</Label>
            <DatetimeLocalField value={startsLocal} disabled={readOnly} onChange={setStartsLocal} />
          </div>
          <div className="space-y-2">
            <Label>{t("appointments.ends")}</Label>
            <DatetimeLocalField value={endsLocal} disabled={readOnly} onChange={setEndsLocal} />
            {!readOnly ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  "appointments.endOptionalHint",
                  "Optional — leave blank if the visit end time is unknown. It is set automatically when the linked encounter is completed.",
                )}
              </p>
            ) : null}
          </div>
          {apt?.financialsVisible === false ? (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              {t("admin.moneyVisibilityHiddenHint", "Money amounts for this section are hidden for your account.")}
            </p>
          ) : (
          <div className="space-y-2">
            <Label>{t("appointments.scheduledFee", "Scheduled fee ({{currency}})", { currency: feeCurrency })}</Label>
            {readOnly || !canSetAppointmentFees ? (
              <p className="flex min-h-11 items-center rounded-md border border-input bg-muted/40 px-3 py-2 text-sm ltr-nums">
                {formatMoneyAmount(Number(feeAmount) || 0, feeCurrency, localeForLanguage(i18n.language))}
              </p>
            ) : (
              <>
                <Input
                  className="ltr-nums"
                  type="number"
                  min="0"
                  step="0.01"
                  value={feeAmount}
                  onChange={(e) => setFeeAmount(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  {t(
                    "appointments.scheduledFeeHint",
                    "If an open encounter is linked, saving also updates that encounter visit fee.",
                  )}
                </p>
                <ScheduledFeeCollectionFields
                  feeAmount={Number.parseFloat(feeAmount.trim()) > 0 ? Number.parseFloat(feeAmount.trim()) : 0}
                  value={feeCollection}
                  onChange={setFeeCollection}
                />
              </>
            )}
          </div>
          )}
          <div className="space-y-2 sm:col-span-2">
            <Label>{t("appointments.status")}</Label>
            {readOnly ? (
              <div className="rounded-md border border-border bg-muted/30 px-3 py-2">
                <AppointmentStatusBadge status={apt.status} />
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  {t(
                    "appointments.statusQuickHint",
                    "Choose a status below, then click Save to apply. Marking completed asks for confirmation first. From Checked in you can go back to Scheduled or Confirmed to reset the visit flow.",
                  )}
                </p>
                {apt.status === "CHECKED_IN" ? (
                  <div
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2"
                    data-testid="undo-check-in-banner"
                  >
                    <p className="flex-1 text-xs text-muted-foreground">
                      {t(
                        "appointments.undoCheckInBanner",
                        "Patient is checked in. Undo to clear the ticket and draft encounter and return to Confirmed.",
                      )}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={undoCheckInMut.isPending || saveMut.isPending}
                      data-testid="undo-check-in-detail"
                      onClick={() => undoCheckInMut.mutate()}
                    >
                      {t("appointments.undoCheckIn", "Undo check-in")}
                    </Button>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["SCHEDULED", t("appointments.statusScheduled", "Scheduled")] as const,
                      ["CONFIRMED", t("appointments.statusConfirmed", "Confirmed")] as const,
                      ["CHECKED_IN", t("appointments.statusCheckedIn", "Checked in")] as const,
                      ["CANCELLED", t("appointments.statusCancelled", "Cancelled")] as const,
                      ["COMPLETED", t("appointments.markCompleted", "Mark completed")] as const,
                    ] as const
                  ).map(([code, label]) => {
                    const active = status === code;
                    return (
                      <Button
                        key={code}
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={saveMut.isPending || undoCheckInMut.isPending}
                        className={cn(
                          active
                            ? cn(appointmentStatusClassName(code), "font-semibold shadow-xs ring-2 ring-primary/50 hover:opacity-95")
                            : "border-border bg-background hover:bg-muted/60"
                        )}
                        onClick={() => {
                          if (code === "COMPLETED") {
                            if (status !== "COMPLETED") tryMarkCompleted();
                            return;
                          }
                          if (code === "CHECKED_IN" && profileIncomplete) {
                            toast.error(
                              t(
                                "appointments.errorProfileIncomplete",
                                "Complete the patient profile before check-in or completing this appointment.",
                              ),
                            );
                            return;
                          }
                          if (code === status) return;
                          setStatus(code);
                          toastStatusDraft(code);
                        }}
                      >
                        {label}
                      </Button>
                    );
                  })}
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground">
                    {t("appointments.statusWithSave", "Or choose from the list (same as shortcuts)")}
                  </p>
                  <select
                    id={`appointment-status-select-${id}`}
                    className={nativeSelectClassName}
                    value={status}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "COMPLETED") {
                        tryMarkCompleted();
                        return;
                      }
                      if (v === "CHECKED_IN" && profileIncomplete) {
                        toast.error(
                          t(
                            "appointments.errorProfileIncomplete",
                            "Complete the patient profile before check-in or completing this appointment.",
                          ),
                        );
                        return;
                      }
                      setStatus(v);
                      toastStatusDraft(v);
                    }}
                  >
                    <option value="SCHEDULED">{t("appointments.statusScheduled", "Scheduled")}</option>
                    <option value="CONFIRMED">{t("appointments.statusConfirmed", "Confirmed")}</option>
                    <option value="CHECKED_IN">{t("appointments.statusCheckedIn", "Checked in")}</option>
                    <option value="CANCELLED">{t("appointments.statusCancelled", "Cancelled")}</option>
                    <option value="COMPLETED">{t("appointments.statusCompleted", "Completed")}</option>
                  </select>
                </div>
                {needsCancelReason ? (
                  <div className="space-y-1">
                    <Label htmlFor={`appointment-cancel-reason-${id}`}>
                      {t("appointments.cancelReason", "Reason for cancelling (shown to the patient)")}
                    </Label>
                    <Input
                      id={`appointment-cancel-reason-${id}`}
                      data-testid="appointment-cancel-reason"
                      maxLength={500}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      {t(
                        "appointments.cancelReasonHint",
                        "This is a Kiorly marketplace booking: the patient is notified with this reason and any deposit is refunded.",
                      )}
                    </p>
                  </div>
                ) : null}
              </div>
            )}
            {apt.status === "CANCELLED" && apt.cancellationReason ? (
              <p className="text-xs text-muted-foreground" data-testid="appointment-cancelled-reason">
                {t("appointments.cancelledReason", "Cancelled by {{by}}: {{reason}}", {
                  by: t(`appointments.cancelledBy.${apt.cancelledBy ?? "CLINIC"}`, apt.cancelledBy ?? ""),
                  reason: apt.cancellationReason,
                })}
              </p>
            ) : null}
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>{t("encounters.visitType")}</Label>
            <select
              className={nativeSelectClassName}
              value={
                (ENCOUNTER_VISIT_TYPES as readonly string[]).includes(notes.trim())
                  ? notes.trim()
                  : notes.trim() &&
                      ["Office visit", "Follow-up", "Consultation"].includes(notes.trim())
                    ? notes.trim()
                    : ""
              }
              disabled={readOnly}
              onChange={(e) => setNotes(e.target.value)}
            >
              <option value="">{t("encounters.selectVisitType", "Select visit type")}</option>
              {ENCOUNTER_VISIT_TYPES.map((vt) => (
                <option key={vt} value={vt}>
                  {formatVisitType(vt, t)}
                </option>
              ))}
              {notes.trim() &&
              !(ENCOUNTER_VISIT_TYPES as readonly string[]).includes(notes.trim()) ? (
                <option value={notes.trim()}>{formatVisitType(notes.trim(), t)}</option>
              ) : null}
            </select>
            {notes.trim() && !(ENCOUNTER_VISIT_TYPES as readonly string[]).includes(notes.trim()) &&
            !["Office visit", "Follow-up", "Consultation"].includes(notes.trim()) ? (
              <textarea
                className="mt-2 flex min-h-[80px] w-full touch-manipulation rounded-md border border-input bg-background px-3 py-2 text-base disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                value={notes}
                disabled={readOnly}
                onChange={(e) => setNotes(e.target.value)}
                aria-label={t("appointments.notes", "Notes")}
              />
            ) : null}
          </div>
          {!readOnly ? (
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="button" disabled={saveMut.isPending} onClick={onSave}>
                {t("common.save", "Save")}
              </Button>
            </div>
          ) : (
            <div className="sm:col-span-2">
              <Button type="button" variant="outline" asChild>
                <Link to={`/patients/${apt.patientId}`}>{t("appointments.openPatient", "Open patient")}</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
