import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { MobilePushService } from "../mobile/mobile-push.service";
import {
  AppointmentQueueStage,
  AppointmentStatus,
  EncounterStatus,
  Prisma,
  RevenueStatus,
  VisitCollectionMode,
} from "@prisma/client";
import { parseVisitCollectionForAmount, type VisitCollectionInput } from "../common/visit-collection";
import { resolveTransferVerification } from "../common/visit-collection-transfer";
import { postRevenue } from "../compliance/post-revenue";
import type { JwtUser } from "../auth/jwt-user";
import { parseFrontDeskRoomLabels } from "../common/front-desk-room-labels";
import { PrismaService } from "../prisma/prisma.service";
import { PatientsService } from "../patients/patients.service";
import { assertPatientProfileComplete } from "../patients/patient-profile.guard";
import {
  collectEncounterVisitFeeBalance,
  getEncounterVisitFeeReceivableSummary,
} from "../common/visit-fee-ledger";
import { ensureDraftEncounterOnCheckIn } from "./ensure-draft-encounter-on-check-in";
import { FrontDeskFlowService } from "./front-desk-flow.service";
import { QUEUE_DISPLAY_FLAG, queueDisplayLanes } from "./queue-display";
import { FeatureFlagsService } from "../feature-flags/feature-flags.service";
import { ConsentPolicyService } from "../compliance/consent-policy.service";
import type { CheckInConsentCaptureDto } from "./dto/check-in-consent.dto";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage";
import { adjustTenantStorageBytes } from "../storage/storage-usage.service";
import { basename } from "node:path";
import { randomUUID } from "node:crypto";
import { TrialEngineService } from "../subscriptions/trial-engine.service";
import { CommissionChargeService } from "../kiorly/commission-charge.service";
import { DepositSettlementService } from "../billing/deposit-settlement.service";
import { clinicDay, clinicDayZone } from "../scheduling/clinic-day.contract";
import { type ApiLocale } from "../common/api-locale";

const RECEIPT_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

@Injectable()
export class FrontDeskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsService,
    private readonly flow: FrontDeskFlowService,
    private readonly featureFlags: FeatureFlagsService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly uploads: UploadBlobStorage,
    private readonly consent: ConsentPolicyService,
    private readonly trialEngine: TrialEngineService,
    private readonly commissionCharges: CommissionChargeService,
    private readonly deposits: DepositSettlementService,
    @Optional() private readonly mobilePush?: MobilePushService,
    @Optional() private readonly freeForever?: import("../free-forever/free-forever.service").FreeForeverService,
  ) {}

  quickSearch(tenantId: string, user: JwtUser, q: string) {
    return this.patients.listPaginated(
      tenantId,
      { search: q, page: "1", pageSize: "8", sortBy: "updatedAt", sortOrder: "desc" },
      user,
    );
  }

  async checkIn(
    tenantId: string,
    user: JwtUser,
    appointmentId: string,
    body: {
      paymentAmount?: number;
      roomLabel?: string;
      currency?: string;
      visitCollection?: VisitCollectionInput;
      consentCapture?: CheckInConsentCaptureDto;
    },
  ) {
    const apt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, tenantId },
      include: {
        patient: true,
        clinic: { select: { defaultCurrency: true, nameEn: true, taxRegistrationNumber: true, invoiceVatPercent: true } },
      },
    });
    if (!apt) throw new NotFoundException("Appointment not found");
    // S05-R003: check-in is only valid from a live predecessor state; cancelled, completed and no-show are terminal.
    if (apt.status === AppointmentStatus.CANCELLED || apt.status === AppointmentStatus.COMPLETED || apt.status === AppointmentStatus.NO_SHOW) {
      throw new BadRequestException({ message: "Cannot check in this appointment", code: "CHECK_IN_TERMINAL_STATE", status: apt.status });
    }
    // Idempotent: a repeated check-in (double tap, Kiorly offline replay) returns the existing ticket; it never issues a second ticket nor posts the check-in payment / commission again.
    if (apt.status === AppointmentStatus.CHECKED_IN && apt.queueTicketNumber != null && apt.checkedInAt) {
      const [enc, clinician] = await Promise.all([
        this.prisma.encounter.findFirst({ where: { tenantId, appointmentId, status: { in: [EncounterStatus.DRAFT, EncounterStatus.AMENDED] } }, select: { id: true } }),
        this.prisma.user.findUnique({ where: { id: apt.clinicianId }, select: { displayName: true } }),
      ]);
      return {
        appointmentId: apt.id,
        queueTicketNumber: apt.queueTicketNumber,
        checkedInAt: apt.checkedInAt.toISOString(),
        status: apt.status,
        patientMrn: apt.patient.mrn,
        clinicianName: clinician?.displayName ?? "",
        paymentRecorded: apt.checkInPaymentAmount != null ? Number(apt.checkInPaymentAmount) : null,
        openEncounterId: enc?.id ?? null,
      };
    }
    await assertPatientProfileComplete(this.prisma, tenantId, apt.patientId);

    if (body.consentCapture) {
      await this.consent.captureCheckInBundle(tenantId, apt.patientId, user.userId, body.consentCapture);
    }

    const now = new Date();
    const pay = body.paymentAmount != null && body.paymentAmount > 0 ? body.paymentAmount : null;
    const { resolveTenantTransferCollectionContext } = await import("../common/market-transfer-context");
    const transferCtx = await resolveTenantTransferCollectionContext(this.prisma, this.featureFlags, tenantId);
    const collection =
      pay != null
        ? parseVisitCollectionForAmount(
            pay,
            body.visitCollection ?? { mode: VisitCollectionMode.CASH_ON_VISIT },
            {
              allowedTransferChannels: transferCtx.allowedTransferChannels,
              paymentMethods: transferCtx.paymentMethods,
            },
          )
        : null;
    const collectionPatch =
      collection && pay != null
        ? {
            checkInCollectionMode: collection.collectionMode,
            checkInTransferChannel: collection.transferChannel,
            checkInTransferReference: collection.transferReference,
          }
        : {
            checkInCollectionMode: null,
            checkInTransferChannel: null,
            checkInTransferReference: null,
          };

    const { resolveClinicCurrency } = await import("../common/clinic-currency");
    const currency =
      body.currency?.trim() ||
      apt.clinic.defaultCurrency?.trim() ||
      (await resolveClinicCurrency(this.prisma, tenantId, apt.clinicId));
    let transferVerificationStatus: import("@prisma/client").TransferVerificationStatus | undefined;
    if (pay != null && collection?.transferChannel && collection.transferReference) {
      transferVerificationStatus = await resolveTransferVerification(
        collection.transferChannel,
        collection.transferReference,
        pay,
        currency,
        transferCtx.paymentMethods,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const checkInPatch = await this.flow.buildCheckInStatusPatch(tx, tenantId, apt.clinicId, {
        preferredRoomLabel: body.roomLabel,
        existingPreferred: apt.preferredRoomLabel ?? apt.roomLabel,
      });
      const ticket = checkInPatch.queueTicketNumber;
      const updated = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          ...checkInPatch,
          checkInPaymentAmount: pay != null ? new Prisma.Decimal(String(pay)) : null,
          ...collectionPatch,
        },
        include: {
          patient: { select: { mrn: true, firstNameEn: true, lastNameEn: true, isVip: true, needsChaperone: true } },
          clinician: { select: { displayName: true } },
        },
      });
      if (pay != null && collection) {
        const buyerName = `${apt.patient.firstNameEn} ${apt.patient.lastNameEn}`.trim();
        await postRevenue(tx, {
          tenantId,
          clinicId: apt.clinicId,
          patientId: apt.patientId,
          appointmentId: apt.id,
          category: "VISIT",
          description: `Check-in payment · ticket #${ticket} · ${buyerName}`,
          grossAmount: pay,
          taxAmount: 0,
          netAmount: pay,
          currency,
          postedAt: now,
          status: RevenueStatus.POSTED,
          clinicTaxRin: apt.clinic.taxRegistrationNumber,
          vatPercent: Number(apt.clinic.invoiceVatPercent ?? 0),
          collectionMode: collection.collectionMode,
          transferChannel: collection.transferChannel,
          transferReference: collection.transferReference,
          transferVerificationStatus,
        });
      }
      // S05-R003: who checked the patient in, and when, is persisted with the status change (one immutable audit row per transition).
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: user.userId,
          action: "APPOINTMENT_CHECKED_IN",
          resource: "Appointment",
          resourceId: appointmentId,
          metadata: { previousStatus: apt.status, queueTicketNumber: ticket, checkedInAt: now.toISOString() },
        },
      });
      await this.commissionCharges.onCheckIn(tx, tenantId, appointmentId, now);
      await this.deposits.settleAppointmentDepositsTx(tx, tenantId, appointmentId, user.userId);
      const openEncounterId =
        (await ensureDraftEncounterOnCheckIn(tx, tenantId, appointmentId)) ?? null;
      return {
        appointmentId: updated.id,
        queueTicketNumber: ticket,
        checkedInAt: now.toISOString(),
        status: updated.status,
        patientMrn: updated.patient.mrn,
        clinicianName: updated.clinician.displayName,
        paymentRecorded: pay,
        openEncounterId,
      };
    });
    void this.trialEngine.onQualifyingVisit(tenantId).catch(() => undefined);
    if (this.mobilePush) {
      const cid = await this.prisma.appointment.findUnique({ where: { id: appointmentId }, select: { clinicianId: true } });
      if (cid) void this.mobilePush.notifyUsers(tenantId, [cid.clinicianId], "PATIENT_CHECKED_IN", { appointmentId }).catch(() => undefined);
    }
    return result;
  }

  async clinicBoard(tenantId: string, clinicId: string) {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const roomLabels = parseFrontDeskRoomLabels(clinic.frontDeskRoomLabels);

    const { start: dayStart, end: dayEnd } = clinicDay(await clinicDayZone(this.prisma, tenantId, clinicId));

    const dayAppointments = await this.prisma.appointment.findMany({
      where: {
        tenantId,
        clinicId,
        status: AppointmentStatus.CHECKED_IN,
        OR: [
          { checkedInAt: { gte: dayStart, lt: dayEnd } },
          { checkedInAt: null, startsAt: { gte: dayStart, lt: dayEnd } },
        ],
      },
      orderBy: { checkedInAt: "asc" },
      include: {
        patient: {
          select: {
            mrn: true,
            firstNameEn: true,
            lastNameEn: true,
            isVip: true,
            needsChaperone: true,
            requiresAppointmentDeposit: true,
            allergies: { take: 3 },
          },
        },
        clinician: { select: { displayName: true } },
        encounters: {
          where: { status: { in: [EncounterStatus.DRAFT, EncounterStatus.AMENDED] } },
          take: 1,
          select: { id: true },
        },
      },
    });

    const now = Date.now();
    const mapRow = (w: (typeof dayAppointments)[number]) => ({
      appointmentId: w.id,
      ticketNumber: w.queueTicketNumber,
      patientName: `${w.patient.firstNameEn} ${w.patient.lastNameEn}`,
      patientMrn: w.patient.mrn,
      clinicianName: w.clinician.displayName,
      queueStage: w.queueStage ?? AppointmentQueueStage.WAITING,
      roomLabel: w.roomLabel,
      preferredRoomLabel: w.preferredRoomLabel,
      waitMinutes: w.checkedInAt ? Math.floor((now - w.checkedInAt.getTime()) / 60_000) : 0,
      calledAt: w.calledAt?.toISOString() ?? null,
      openEncounterId: w.encounters[0]?.id ?? null,
      alerts: this.patientAlertFlags(w.patient),
    });

    const waiting = dayAppointments.filter(
      (w) =>
        w.queueStage === null ||
        w.queueStage === AppointmentQueueStage.WAITING ||
        w.queueStage === AppointmentQueueStage.CALLED ||
        w.queueStage === AppointmentQueueStage.SKIPPED, // staff still see a skipped ticket so they can re-call it
    );
    const inExam = dayAppointments.filter((w) => w.queueStage === AppointmentQueueStage.IN_EXAM);

    const occupiedRooms = new Set(inExam.filter((w) => w.roomLabel).map((w) => w.roomLabel!));
    const rooms = roomLabels.map((label) => ({
      label,
      free: !occupiedRooms.has(label),
      appointmentId: inExam.find((w) => w.roomLabel === label)?.id ?? null,
    }));

    const board = {
      clinicId,
      clinicName: clinic.nameEn,
      lastCalledTicket: clinic.lastCalledTicketNumber,
      waiting: waiting.map(mapRow),
      inExam: inExam.map(mapRow),
      rooms,
      generatedAt: new Date().toISOString(),
    };
    // CM12: lanes are tickets + clinician + room. Flag OFF omits the field, so the board payload stays as today.
    if (!(await this.featureFlags.isEnabled(tenantId, QUEUE_DISPLAY_FLAG))) return board;
    return {
      ...board,
      displayLanes: queueDisplayLanes(
        dayAppointments.map((w) => ({
          ticketNumber: w.queueTicketNumber,
          clinicianName: w.clinician.displayName,
          roomLabel: w.roomLabel,
          queueStage: w.queueStage,
          waitMinutes: w.checkedInAt ? Math.floor((now - w.checkedInAt.getTime()) / 60_000) : 0,
          calledAt: w.calledAt?.toISOString() ?? null,
        })),
      ),
    };
  }

  /** Opens a draft encounter and auto-assigns an exam room (waiting → in exam). */
  async startVisitFromAppointment(tenantId: string, user: JwtUser, appointmentId: string) {
    void user;
    const apt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, tenantId },
    });
    if (!apt) throw new NotFoundException("Appointment not found");
    if (apt.status === AppointmentStatus.CANCELLED || apt.status === AppointmentStatus.COMPLETED) {
      throw new BadRequestException("Cannot start visit");
    }

    const hadOpen = await this.prisma.encounter.findFirst({
      where: {
        tenantId,
        appointmentId,
        status: { in: [EncounterStatus.DRAFT, EncounterStatus.AMENDED] },
      },
      select: { id: true },
    });

    const encounterId = await this.prisma.$transaction(async (tx) => {
      // S05-R005/R006: lock order is queue lock (room and ticket) first, then the per-appointment draft-encounter lock, the same order as check-in.
      await this.flow.onEncounterStarted(tx, tenantId, appointmentId);
      const openId =
        (await ensureDraftEncounterOnCheckIn(tx, tenantId, appointmentId)) ??
        hadOpen?.id ??
        null;
      if (!openId) throw new BadRequestException("Could not open visit encounter for this appointment");
      return openId;
    });

    return { encounterId, alreadyOpen: Boolean(hadOpen) as boolean };
  }

  /** Slice C: skip a ticket whose patient did not answer the call. Idempotent: a second skip answers `skipped: false`. */
  async skipTicket(tenantId: string, clinicId: string, ticketNumber: number) {
    const apt = await this.prisma.appointment.findFirst({ where: { tenantId, clinicId, queueTicketNumber: ticketNumber, status: AppointmentStatus.CHECKED_IN } });
    if (!apt) throw new NotFoundException("Ticket not found in the live queue");
    const skipped = await this.prisma.$transaction((tx) => this.flow.markSkipped(tx, tenantId, apt.id));
    return { ticketNumber, skipped };
  }

  async callTicket(tenantId: string, clinicId: string, ticketNumber: number) {
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const apt = await this.prisma.appointment.findFirst({
      where: {
        tenantId,
        clinicId,
        queueTicketNumber: ticketNumber,
        status: AppointmentStatus.CHECKED_IN,
      },
    });
    if (apt) {
      await this.prisma.$transaction(async (tx) => {
        await this.flow.markCalled(tx, apt.id);
      });
    }
    await this.prisma.clinic.update({
      where: { id: clinicId },
      data: { lastCalledTicketNumber: ticketNumber },
    });
    return { ticketNumber, calledAt: new Date().toISOString() };
  }

  async patientHeaderAlerts(tenantId: string, patientId: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, tenantId, deletedAt: null },
      include: { allergies: { take: 10 } },
    });
    if (!patient) throw new NotFoundException("Patient not found");

    const operations = await this.prisma.operation.findMany({
      where: { tenantId, patientId },
      select: { totalCost: true, paidAmount: true },
    });
    let owed = 0;
    for (const op of operations) {
      owed += Math.max(0, Number(op.totalCost) - Number(op.paidAmount));
    }

    return {
      patientId,
      badges: [
        ...(patient.allergies.length > 0
          ? [{ kind: "ALLERGY", level: "high", messageEn: `${patient.allergies.length} allergy(ies)`, messageAr: "حساسية" }]
          : []),
        ...(owed > 0 ? [{ kind: "BALANCE", level: "medium", messageEn: `Balance owed: ${owed.toFixed(2)}`, messageAr: "رصيد مستحق" }] : []),
        ...(patient.isVip ? [{ kind: "VIP", level: "info", messageEn: "VIP", messageAr: "VIP" }] : []),
        ...(patient.needsChaperone
          ? [{ kind: "CHAPERONE", level: "medium", messageEn: "Needs chaperone", messageAr: "يحتاج مرافقاً" }]
          : []),
        ...(patient.requiresAppointmentDeposit
          ? [{ kind: "DEPOSIT", level: "high", messageEn: "Deposit required", messageAr: "عربون مطلوب" }]
          : []),
      ],
    };
  }

  async collectVisitBalance(
    tenantId: string,
    user: JwtUser,
    encounterId: string,
    visitCollectionInput: VisitCollectionInput,
    receiptFile?: Express.Multer.File,
  ) {
    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId },
      select: { id: true, clinicId: true, patientId: true, status: true, appointmentId: true },
    });
    if (!enc) throw new NotFoundException("Encounter not found");

    const receivable = await getEncounterVisitFeeReceivableSummary(this.prisma, tenantId, encounterId);
    if (!receivable) throw new BadRequestException("No visit fee balance due for this encounter");

    const apt = enc.appointmentId
      ? await this.prisma.appointment.findFirst({
          where: { id: enc.appointmentId, tenantId },
          select: { scheduledCollectionMode: true, scheduledTransferChannel: true },
        })
      : null;

    const { resolveTenantTransferCollectionContext } = await import("../common/market-transfer-context");
    const transferCtx = await resolveTenantTransferCollectionContext(this.prisma, this.featureFlags, tenantId);
    const collection = parseVisitCollectionForAmount(receivable.amount, visitCollectionInput, {
      allowedTransferChannels: transferCtx.allowedTransferChannels,
      paymentMethods: transferCtx.paymentMethods,
    });

    const needsReceipt =
      collection.collectionMode === VisitCollectionMode.MONEY_TRANSFER ||
      apt?.scheduledCollectionMode === VisitCollectionMode.MONEY_TRANSFER;
    if (needsReceipt && (!receiptFile || !receiptFile.buffer?.length)) {
      throw new BadRequestException(
        "Upload the transfer payment receipt (PDF or image) to mark this scheduled fee as collected.",
      );
    }

    let transferReceipt:
      | { relativePath: string; mimeType: string; originalFileName: string; sizeBytes: number }
      | undefined;
    if (receiptFile?.buffer?.length) {
      const mime = receiptFile.mimetype?.trim() || "application/octet-stream";
      if (!RECEIPT_MIME.has(mime)) {
        throw new BadRequestException("Receipt must be a PDF or image (JPEG, PNG, WebP)");
      }
      const base =
        basename(receiptFile.originalname || "receipt").replace(/[^\w.\-]+/g, "_").slice(0, 120) || "receipt";
      const relativePath = `${tenantId}/${encounterId}/${randomUUID()}-${base}`;
      await this.uploads.put("revenue", relativePath, receiptFile.buffer, mime);
      transferReceipt = { relativePath, mimeType: mime, originalFileName: base, sizeBytes: receiptFile.size };
    }

    const clinic = await this.prisma.clinic.findFirst({
      where: { id: enc.clinicId, tenantId },
      select: { taxRegistrationNumber: true, invoiceVatPercent: true, defaultCurrency: true },
    });

    let transferVerificationStatus: import("@prisma/client").TransferVerificationStatus | undefined;
    if (collection.transferChannel && collection.transferReference) {
      transferVerificationStatus = await resolveTransferVerification(
        collection.transferChannel,
        collection.transferReference,
        receivable.amount,
        receivable.currency,
        transferCtx.paymentMethods,
      );
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        // S02: the receipt quota check, the ledger posting and the byte gauge are one unit under the
        // tenant quota lock; a rejected cap or a failed posting leaves no charge, and the catch below
        // removes the already-written blob.
        if (transferReceipt) await this.freeForever?.assertCanStoreBytes(tenantId, transferReceipt.sizeBytes, { tx });
        const posted = await collectEncounterVisitFeeBalance(tx, {
          tenantId,
          encounterId,
          collection,
          transferVerificationStatus,
          clinicTaxRin: clinic?.taxRegistrationNumber,
          vatPercent: Number(clinic?.invoiceVatPercent ?? 0),
          transferReceipt: transferReceipt ?? null,
          actorUserId: user.userId,
        });
        if (transferReceipt) await adjustTenantStorageBytes(tx, tenantId, transferReceipt.sizeBytes);
        return {
          ...posted,
          currency: receivable.currency,
          encounterId,
          collectedByUserId: user.userId,
          message: needsReceipt
            ? "Transfer fee collected — receipt saved and visit fee posted."
            : undefined,
        };
      });
      return result;
    } catch (err) {
      if (transferReceipt) {
        await this.uploads.deleteObject("revenue", transferReceipt.relativePath).catch(() => undefined);
      }
      if (err instanceof Error && err.message === "VISIT_BALANCE_ALREADY_COLLECTED") {
        throw new ConflictException("Visit balance was already collected");
      }
      throw err;
    }
  }

  private patientAlertFlags(patient: {
    allergies: unknown[];
    isVip: boolean;
    needsChaperone: boolean;
    requiresAppointmentDeposit: boolean;
  }) {
    const out: string[] = [];
    if (patient.allergies.length) out.push("ALLERGY");
    if (patient.isVip) out.push("VIP");
    if (patient.needsChaperone) out.push("CHAPERONE");
    if (patient.requiresAppointmentDeposit) out.push("DEPOSIT");
    return out;
  }

  /** UX-04 — 80 mm queue ticket PDF for thermal printers. */
  async thermalQueueTicket(
    tenantId: string,
    body: { clinicId: string; ticketNumber: number; patientName?: string; locale?: ApiLocale },
  ) {
    const { buildThermalQueueTicketPdf, resolveThermalProfile } = await import("../billing-platform/thermal-templates");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const settings = (clinic.providerSettings ?? {}) as { thermalPrinterProfileId?: string };
    const profile = resolveThermalProfile(settings.thermalPrinterProfileId);
    const pdf = buildThermalQueueTicketPdf({
      clinicNameEn: clinic.nameEn,
      clinicNameAr: clinic.nameAr,
      ticketNumber: body.ticketNumber,
      patientName: body.patientName,
      locale: body.locale,
    });
    return {
      pdf,
      filename: `queue-ticket-${body.ticketNumber}-thermal.pdf`,
      profileId: profile.id,
      contentType: "application/pdf" as const,
    };
  }

  /** UX-04 — sample / payment 80 mm receipt for thermal printers. */
  async thermalPaymentReceipt(
    tenantId: string,
    body: {
      clinicId: string;
      patientName: string;
      receiptNumber?: string;
      lines?: { label: string; amount: string }[];
      total: string;
      currency?: string;
      method?: string;
      locale?: ApiLocale;
    },
  ) {
    const { buildThermalPaymentReceiptPdf, resolveThermalProfile } = await import("../billing-platform/thermal-templates");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const settings = (clinic.providerSettings ?? {}) as { thermalPrinterProfileId?: string };
    const profile = resolveThermalProfile(settings.thermalPrinterProfileId);
    const pdf = buildThermalPaymentReceiptPdf({
      clinicNameEn: clinic.nameEn,
      clinicNameAr: clinic.nameAr,
      receiptNumber: body.receiptNumber ?? `R-${Date.now()}`,
      patientName: body.patientName,
      lines: body.lines?.length ? body.lines : [{ label: ({ ar: "كشف", en: "Visit", fr: "Consultation", es: "Consulta" } as const)[body.locale ?? "ar"], amount: body.total }],
      total: body.total,
      currency: body.currency ?? clinic.defaultCurrency,
      method: body.method,
      locale: body.locale,
    });
    return {
      pdf,
      filename: `receipt-thermal.pdf`,
      profileId: profile.id,
      contentType: "application/pdf" as const,
    };
  }

  async getPrintSettings(tenantId: string, clinicId: string) {
    const { listThermalPrinterProfiles, resolveThermalProfile } = await import("../billing-platform/thermal-templates");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const settings = (clinic.providerSettings ?? {}) as { thermalPrinterProfileId?: string };
    return {
      clinicId,
      thermalPrinterProfileId: resolveThermalProfile(settings.thermalPrinterProfileId).id,
      profiles: listThermalPrinterProfiles(),
    };
  }

  async putPrintSettings(tenantId: string, clinicId: string, thermalPrinterProfileId: string) {
    const { resolveThermalProfile } = await import("../billing-platform/thermal-templates");
    const profile = resolveThermalProfile(thermalPrinterProfileId);
    const clinic = await this.prisma.clinic.findFirst({ where: { id: clinicId, tenantId } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    const prev = (clinic.providerSettings ?? {}) as Record<string, unknown>;
    await this.prisma.clinic.update({
      where: { id: clinicId },
      data: { providerSettings: { ...prev, thermalPrinterProfileId: profile.id } },
    });
    return { clinicId, thermalPrinterProfileId: profile.id };
  }
}
