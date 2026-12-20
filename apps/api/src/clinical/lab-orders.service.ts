import { randomBytes } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional, ServiceUnavailableException, UnprocessableEntityException } from "@nestjs/common";
import {
  ClinicalOrderKind,
  ClinicalOrderStatus,
  ErxPrescriberGate,
  LabCollectionType,
  LabOrderDocStatus,
  LabOrderOrigin,
  LabOrderPriority,
  Prisma,
  RecordShareScope,
  UserRole,
  type PrismaClient,
} from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles, isTenantOwnerPrincipal } from "../common/effective-roles";
import { RecordShareService } from "../marketplace/record-share.service";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { MarketplaceLabOrderSync } from "./kiorly-lab-order-sync";
import { OUTBOX_EVENT } from "../messaging/outbox-event-types";
import { PrismaService } from "../prisma/prisma.service";
import { assessPrescriber, PRACTITIONER_NOT_VERIFIED, prescriberEligibility, type PrescriberIneligibleReason } from "./erx-prescriber-gate";
import {
  LAB_CANCEL_REASONS,
  LAB_SUPERSEDE_REASONS,
  buildLabSnapshotContent,
  digestOfLabContent,
  inferSupersedeReason,
  labOrderCancelledData,
  labOrderIssuedData,
  labOrderSupersededData,
  labOrderValidUntil,
  labSnapshotIntegrityOk,
  overlappingTests,
  type LabCancelReason,
  type LabCollection,
  type LabPriority,
  type LabSnapshotContent,
  type LabSnapshotTest,
  type LabSupersedeReason,
} from "./lab-order-snapshot";
import { blockedTests, type PolicyRow } from "./lab-policy";
import { labOrderPdfSections, labPdfToken } from "./lab-order-pdf";
import { buildBilingualPdf } from "../billing-platform/bilingual-pdf";
import { assessTelehealthVisit } from "./lab-telehealth";
import { hashRxToken, rxWebBase } from "./rx-verification-token";

export const LAB_GATE_SETTING_KEY = "lab_orders.require_verified_prescriber";
const TOKEN_TTL_BUFFER_DAYS = 0;

export type LabTestInput = {
  catalogItemId?: string;
  code?: string;
  nameEn?: string;
  nameAr?: string;
  loincNum?: string;
  labTestCode?: string;
  specimenType?: string;
  fasting?: boolean;
};

export type LabOrderInput = {
  clinicId: string;
  patientId: string;
  encounterId?: string;
  priority?: LabPriority;
  collectionType?: LabCollection;
  clinicalInfo?: string;
  preferredLabId?: string | null;
  tests: LabTestInput[];
};

/** The telehealth visit an order belongs to (resolved from facts in the database, never from the request). */
export type LabVisitContext = { sessionId: string; appointmentId: string; encounterId: string; clinicId: string; patientId: string };

const isSupervisor = (u: JwtUser) => isTenantOwnerPrincipal(u) || effectiveRoles(u).some((r) => r === UserRole.GROUP_ADMIN || r === UserRole.GROUP_SUPERVISOR);
const hashToken = (raw: string) => hashRxToken(raw);
const PRIORITIES: LabPriority[] = ["ROUTINE", "URGENT", "STAT"];
const COLLECTIONS: LabCollection[] = ["LAB_VISIT", "HOME", "EITHER"];
const OPEN_LAB_STATUSES = ["RELEASED", "CANCELLED"];

type Tx = Prisma.TransactionClient;

@Injectable()
export class LabOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly recordShare: RecordShareService,
    private readonly outbox: OutboxEventService,
    @Optional() private readonly kiorlySync?: MarketplaceLabOrderSync,
  ) {}

  // ── catalogue and mapping ───────────────────────────────────────────────────────
  /** Search the Clinic's service catalogue (and its LOINC / lab-code mapping). Mapped items first. */
  async searchCatalogue(tenantId: string, q: string, limit = 20) {
    const term = (q ?? "").trim();
    const rows = await this.prisma.serviceCatalogItem.findMany({
      where: {
        tenantId,
        active: true,
        ...(term ? { OR: [{ nameEn: { contains: term, mode: "insensitive" } }, { nameAr: { contains: term } }, { code: { contains: term, mode: "insensitive" } }] } : {}),
      },
      orderBy: [{ category: "asc" }, { nameEn: "asc" }],
      take: Math.min(Math.max(limit, 1), 50),
    });
    const maps = await this.prisma.labTestMapping.findMany({ where: { tenantId, catalogItemId: { in: rows.map((r) => r.id) } } });
    const byItem = new Map(maps.map((m) => [m.catalogItemId, m]));
    const out = rows.map((r) => {
      const m = byItem.get(r.id);
      return {
        catalogItemId: r.id, code: r.code, nameEn: r.nameEn, nameAr: r.nameAr, category: r.category,
        loincNum: m?.loincNum ?? null, labTestCode: m?.labTestCode ?? null, specimenType: m?.specimenType ?? null, fasting: m?.fasting ?? null,
        mapped: Boolean(m?.loincNum || m?.labTestCode), provenance: m?.provenance ?? null, mappingSource: m?.source ?? null,
      };
    });
    return out.sort((a, b) => Number(b.mapped) - Number(a.mapped));
  }

  async upsertMapping(tenantId: string, userId: string, catalogItemId: string, body: { loincNum?: string | null; labTestCode?: string | null; specimenType?: string | null; fasting?: boolean | null; source?: string | null }) {
    const item = await this.prisma.serviceCatalogItem.findFirst({ where: { id: catalogItemId, tenantId }, select: { id: true } });
    if (!item) throw new NotFoundException("Catalogue item not found");
    const loinc = body.loincNum?.trim() || null;
    if (loinc && !/^\d{1,7}-\d$/.test(loinc)) throw new BadRequestException({ message: "A LOINC number looks like 2345-7", errorCode: "LOINC_FORMAT" });
    const data = {
      loincNum: loinc,
      labTestCode: body.labTestCode?.trim() || null,
      specimenType: body.specimenType?.trim() || null,
      fasting: body.fasting ?? null,
      source: body.source?.trim() || `entered by user ${userId}`,
      createdByUserId: userId,
    };
    const row = await this.prisma.labTestMapping.upsert({
      where: { tenantId_catalogItemId: { tenantId, catalogItemId } },
      create: { tenantId, catalogItemId, provenance: "MANUAL", ...data },
      update: data,
    });
    await this.audit.recordEvent({ tenantId, actorId: userId, clinicId: null, action: "LAB_TEST_MAPPING_SET", resource: "ServiceCatalogItem", resourceId: catalogItemId, metadata: { loincNum: loinc, labTestCode: data.labTestCode } });
    return row;
  }

  async eligibleLabs() {
    return this.prisma.labDirectoryEntry.findMany({ where: { active: true, verifiedByKiorly: true }, orderBy: { name: "asc" }, select: { labId: true, name: true, nameAr: true, city: true, acceptsHome: true } });
  }

  // ── resolving tests ─────────────────────────────────────────────────────────────
  private async resolveTests(tenantId: string, inputs: LabTestInput[]): Promise<LabSnapshotTest[]> {
    if (!Array.isArray(inputs) || inputs.length === 0) throw new BadRequestException({ message: "At least one test is required", errorCode: "LAB_ORDER_NO_TESTS" });
    if (inputs.length > 80) throw new BadRequestException({ message: "At most 80 tests per order", errorCode: "LAB_ORDER_TOO_MANY_TESTS" });
    const out: LabSnapshotTest[] = [];
    for (const t of inputs) {
      let item: Awaited<ReturnType<PrismaService["serviceCatalogItem"]["findFirst"]>> = null;
      let map: Awaited<ReturnType<PrismaService["labTestMapping"]["findFirst"]>> = null;
      if (t.catalogItemId) {
        item = await this.prisma.serviceCatalogItem.findFirst({ where: { id: t.catalogItemId, tenantId, active: true } });
        if (!item) throw new NotFoundException({ message: "Catalogue item not found", errorCode: "LAB_CATALOGUE_ITEM_NOT_FOUND" });
        map = await this.prisma.labTestMapping.findFirst({ where: { tenantId, catalogItemId: item.id } });
      }
      const nameEn = (item?.nameEn ?? t.nameEn ?? "").trim();
      if (nameEn.length < 2) throw new BadRequestException({ message: "Each test needs a name", errorCode: "LAB_TEST_NAME_REQUIRED" });
      const loincNum = (map?.loincNum ?? t.loincNum ?? "").trim() || undefined;
      if (loincNum && !/^\d{1,7}-\d$/.test(loincNum)) throw new BadRequestException({ message: "A LOINC number looks like 2345-7", errorCode: "LOINC_FORMAT" });
      const labTestCode = (map?.labTestCode ?? t.labTestCode ?? "").trim() || undefined;
      const nameAr = (item?.nameAr ?? t.nameAr ?? "").trim() || undefined;
      const specimenType = (map?.specimenType ?? t.specimenType ?? "").trim() || undefined;
      const fasting = map?.fasting ?? t.fasting ?? undefined;
      out.push({
        ...(item?.code || t.code ? { code: (item?.code ?? t.code)!.trim() } : {}),
        ...(loincNum ? { loincNum } : {}),
        ...(labTestCode ? { labTestCode } : {}),
        nameEn,
        ...(nameAr ? { nameAr } : {}),
        ...(specimenType ? { specimenType } : {}),
        ...(typeof fasting === "boolean" ? { fasting } : {}),
        unmapped: !loincNum && !labTestCode,
      });
    }
    return out;
  }

  private async policyRows(db: Pick<PrismaClient, "labTestPolicy"> | Tx, tenantId: string): Promise<PolicyRow[]> {
    const rows = await db.labTestPolicy.findMany({ where: { active: true, OR: [{ tenantId: null }, { tenantId }] } });
    return rows.map((r) => ({ tenantId: r.tenantId, matchKind: r.matchKind, matchValue: r.matchValue, classification: r.classification, effect: r.effect, reason: r.reason, active: r.active }));
  }

  private async assertPolicy(db: Pick<PrismaClient, "labTestPolicy"> | Tx, tenantId: string, tests: LabSnapshotTest[]) {
    const hits = blockedTests(tenantId, tests, await this.policyRows(db, tenantId));
    if (hits.length) {
      throw new UnprocessableEntityException({
        message: "Some tests cannot be ordered electronically without additional authorisation",
        errorCode: "LAB_TEST_RESTRICTED",
        tests: hits.map((h) => ({ nameEn: h.test.nameEn, classification: h.classification, reason: h.reason })),
      });
    }
  }

  private normaliseDetails(body: Pick<LabOrderInput, "priority" | "collectionType" | "clinicalInfo">) {
    const priority = (body.priority ?? "ROUTINE") as LabPriority;
    const collectionType = (body.collectionType ?? "EITHER") as LabCollection;
    if (!PRIORITIES.includes(priority)) throw new BadRequestException({ message: "priority must be ROUTINE, URGENT or STAT", errorCode: "LAB_PRIORITY" });
    if (!COLLECTIONS.includes(collectionType)) throw new BadRequestException({ message: "collectionType must be LAB_VISIT, HOME or EITHER", errorCode: "LAB_COLLECTION" });
    const clinicalInfo = body.clinicalInfo?.trim() || null;
    if (clinicalInfo && clinicalInfo.length > 500) throw new BadRequestException({ message: "Clinical information is limited to 500 characters", errorCode: "LAB_CLINICAL_INFO_LENGTH" });
    return { priority, collectionType, clinicalInfo };
  }

  private async resolvePreferredLab(id: string | null | undefined) {
    if (!id) return { preferredLabId: null, preferredLabName: null };
    const lab = await this.prisma.labDirectoryEntry.findUnique({ where: { labId: id } });
    if (!lab || !lab.active || !lab.verifiedByKiorly) throw new UnprocessableEntityException({ message: "That laboratory is not eligible for electronic orders", errorCode: "LAB_NOT_ELIGIBLE" });
    return { preferredLabId: lab.labId, preferredLabName: lab.name };
  }

  // ── draft ───────────────────────────────────────────────────────────────────────
  async createDraft(tenantId: string, user: JwtUser, body: LabOrderInput) {
    const patient = await this.prisma.patient.findFirst({ where: { id: body.patientId, tenantId }, select: { id: true } });
    if (!patient) throw new NotFoundException("Patient not found");
    const clinic = await this.prisma.clinic.findFirst({ where: { id: body.clinicId, tenantId }, select: { id: true } });
    if (!clinic) throw new NotFoundException("Clinic not found");
    let visit: LabVisitContext | null = null;
    if (body.encounterId) {
      const enc = await this.prisma.encounter.findFirst({ where: { id: body.encounterId, tenantId, patientId: body.patientId }, select: { id: true } });
      if (!enc) throw new NotFoundException("Encounter not found");
      // a visit that was a video visit cannot be ordered from as if it were in person: the same checks apply whichever route created the draft
      visit = await this.telehealthVisitOfEncounter(tenantId, user, body.encounterId);
      if (visit && visit.clinicId !== body.clinicId) throw new ConflictException({ message: "The order must use the clinic of the video visit", errorCode: "LAB_TELEHEALTH_CLINIC_MISMATCH" });
    }
    const d = this.normaliseDetails(body);
    const tests = await this.resolveTests(tenantId, body.tests);
    const lab = await this.resolvePreferredLab(body.preferredLabId);
    const order = await this.prisma.clinicalOrder.create({
      data: {
        tenantId, clinicId: body.clinicId, patientId: body.patientId, encounterId: body.encounterId ?? null, kind: ClinicalOrderKind.LAB,
        status: ClinicalOrderStatus.DRAFT, createdByUserId: user.userId,
        labPriority: d.priority as LabOrderPriority, collectionType: d.collectionType as LabCollectionType, clinicalInfo: d.clinicalInfo, ...lab,
        ...(visit ? { labOrigin: LabOrderOrigin.TELEMEDICINE, telehealthSessionId: visit.sessionId } : {}),
        items: { create: tests.map((t, i) => this.itemData(t, i)) },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
    return order;
  }

  // ── telemedicine ────────────────────────────────────────────────────────────────
  /**
   * The video visit behind an encounter, or null for an in-person encounter. Throws when the encounter IS a video visit but may not order now (visit not held, or the
   * caller is not its doctor). Facts come from the database; the request never says "this is a telemedicine order".
   */
  private async telehealthVisitOfEncounter(tenantId: string, user: JwtUser, encounterId: string): Promise<LabVisitContext | null> {
    const enc = await this.prisma.encounter.findFirst({
      where: { id: encounterId, tenantId },
      select: { id: true, clinicId: true, patientId: true, appointmentId: true, appointment: { select: { id: true, telehealthSession: { select: { id: true, status: true, attendedAt: true, endedAt: true, clinicianUserId: true } } } } },
    });
    const sess = enc?.appointment?.telehealthSession;
    if (!enc || !enc.appointment || !sess) return null;
    const verdict = assessTelehealthVisit({ sessionStatus: sess.status, attendedAt: sess.attendedAt, endedAt: sess.endedAt, clinicianUserId: sess.clinicianUserId }, user.userId, isSupervisor(user));
    if (!verdict.ok) throw new ForbiddenException({ message: verdict.message, errorCode: verdict.code });
    return { sessionId: sess.id, appointmentId: enc.appointment.id, encounterId: enc.id, clinicId: enc.clinicId, patientId: enc.patientId };
  }

  /**
   * Draft an order from a video visit. Patient, clinic and encounter come from the visit, never from the request, so a doctor cannot order for somebody who was not in the visit.
   * Issuing goes through the same gate, consent, policy and snapshot as an in-person order.
   */
  async createTelehealthDraft(tenantId: string, user: JwtUser, appointmentId: string, body: Omit<LabOrderInput, "clinicId" | "patientId" | "encounterId">) {
    const appt = await this.prisma.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { id: true, clinicId: true, patientId: true, telehealthSession: { select: { id: true } } } });
    if (!appt) throw new NotFoundException("Appointment not found");
    if (!appt.telehealthSession) throw new UnprocessableEntityException({ message: "This appointment is not a video visit", errorCode: "LAB_NOT_A_TELEHEALTH_VISIT" });
    const enc = await this.prisma.encounter.findFirst({ where: { tenantId, appointmentId: appt.id }, select: { id: true }, orderBy: { createdAt: "asc" } });
    if (!enc) throw new ConflictException({ message: "The visit has no encounter yet; it is created when both sides have joined", errorCode: "LAB_TELEHEALTH_NO_ENCOUNTER" });
    return this.createDraft(tenantId, user, { ...body, clinicId: appt.clinicId, patientId: appt.patientId, encounterId: enc.id });
  }

  private itemData(t: LabSnapshotTest, i: number) {
    return { code: t.code ?? null, nameEn: t.nameEn, nameAr: t.nameAr ?? "", sortOrder: i, loincNum: t.loincNum ?? null, labTestCode: t.labTestCode ?? null, specimenType: t.specimenType ?? null, fasting: t.fasting ?? null, unmapped: t.unmapped };
  }

  async updateDraft(tenantId: string, orderId: string, body: Partial<LabOrderInput>) {
    const order = await this.loadOrder(tenantId, orderId);
    if (order.labDocStatus !== null || order.status !== ClinicalOrderStatus.DRAFT) throw new ConflictException({ message: "Only an order that has not been issued can be edited here; amend an issued order instead", errorCode: "LAB_ORDER_NOT_DRAFT" });
    const d = this.normaliseDetails({ priority: body.priority ?? order.labPriority ?? undefined, collectionType: body.collectionType ?? order.collectionType ?? undefined, clinicalInfo: body.clinicalInfo ?? order.clinicalInfo ?? undefined });
    const tests = body.tests ? await this.resolveTests(tenantId, body.tests) : undefined;
    const lab = body.preferredLabId !== undefined ? await this.resolvePreferredLab(body.preferredLabId) : {};
    await this.prisma.$transaction(async (tx) => {
      if (tests) {
        await tx.clinicalOrderItem.deleteMany({ where: { orderId } });
        await tx.clinicalOrderItem.createMany({ data: tests.map((t, i) => ({ orderId, ...this.itemData(t, i) })) });
      }
      await tx.clinicalOrder.update({ where: { id: orderId }, data: { labPriority: d.priority as LabOrderPriority, collectionType: d.collectionType as LabCollectionType, clinicalInfo: d.clinicalInfo, ...lab } });
    });
    return this.getOrder(tenantId, orderId);
  }

  private async loadOrder(tenantId: string, orderId: string) {
    const order = await this.prisma.clinicalOrder.findFirst({ where: { id: orderId, tenantId, kind: ClinicalOrderKind.LAB } });
    if (!order) throw new NotFoundException("Lab order not found");
    return order;
  }

  // ── gate ────────────────────────────────────────────────────────────────────────
  /** Same rule as the Rx gate (assessPrescriber), with its own setting: Tenant.labOrderRequireVerifiedPrescriber, default ENFORCE (fail-closed). */
  private async applyGate(tenantId: string, clinicId: string, orderId: string, actor: JwtUser, step: "ISSUE" | "AMEND") {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { labOrderRequireVerifiedPrescriber: true } });
    const mode = t?.labOrderRequireVerifiedPrescriber ?? ErxPrescriberGate.ENFORCE;
    const elig = await prescriberEligibility(this.prisma, tenantId, actor.userId);
    // an ineligible prescriber is never recorded as plain VERIFIED (a profession mismatch keeps status VERIFIED, so the reason is appended)
    const verification = elig.eligible ? "VERIFIED" : `${elig.status}:${elig.reason}`;
    if (elig.eligible || mode === ErxPrescriberGate.OFF) return { verification, warnings: [] as { code: string; reason: PrescriberIneligibleReason }[] };
    if (mode === ErxPrescriberGate.ENFORCE) {
      throw new ForbiddenException({ message: "The ordering clinician must be verified before issuing an electronic lab order", errorCode: PRACTITIONER_NOT_VERIFIED, reason: elig.reason });
    }
    await this.audit.recordEvent({ tenantId, actorId: actor.userId, clinicId, action: "LAB_ORDER_PRESCRIBER_NOT_VERIFIED_WARN", resource: "ClinicalOrder", resourceId: orderId, metadata: { setting: LAB_GATE_SETTING_KEY, mode, step, reason: elig.reason, status: elig.status } });
    return { verification, warnings: [{ code: PRACTITIONER_NOT_VERIFIED, reason: elig.reason }] };
  }

  private async prescriberIdentity(tenantId: string, userId: string) {
    const [user, ver] = await Promise.all([
      this.prisma.user.findFirst({ where: { id: userId, tenantId }, select: { displayName: true, profession: true } }),
      this.prisma.clinicianVerification.findFirst({ where: { userId, tenantId }, select: { status: true, verifiedProfession: true, nextReverifyAt: true, syndicateNumber: true, verifiedSpecialty: true, specialty: true } }),
    ]);
    if (!user) throw new NotFoundException("Prescriber not found");
    const licenceNo =
      ver?.syndicateNumber?.trim() ||
      (await this.prisma.professionalRegistration.findFirst({ where: { userId, tenantId }, orderBy: { createdAt: "asc" }, select: { registrationNumber: true } }))?.registrationNumber?.trim() ||
      null;
    const elig = assessPrescriber(ver, user.profession ?? null);
    return { userId, displayName: user.displayName, licenceNo, licenceVerified: elig.eligible, profession: user.profession ?? null, specialty: ver?.verifiedSpecialty ?? ver?.specialty ?? null } as const;
  }

  // ── duplicates ──────────────────────────────────────────────────────────────────
  /** Open orders of the same patient that already cover any of these tests. Open = issued and not expired, or a legacy order still ORDERED / IN_PROGRESS within the default validity. */
  async findDuplicates(db: Pick<PrismaClient, "clinicalOrder"> | Tx, tenantId: string, patientId: string, tests: LabSnapshotTest[], excludeOrderId?: string) {
    const now = new Date();
    const legacyCutoff = new Date(now.getTime() - 30 * 86_400_000);
    const open = await db.clinicalOrder.findMany({
      where: {
        tenantId, patientId, kind: ClinicalOrderKind.LAB, ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
        status: { in: [ClinicalOrderStatus.ORDERED, ClinicalOrderStatus.IN_PROGRESS] },
        AND: [
          {
            OR: [
              { labDocStatus: LabOrderDocStatus.ISSUED, labSnapshots: { some: { status: LabOrderDocStatus.ISSUED, validUntil: { gt: now } } } },
              { labDocStatus: null, createdAt: { gt: legacyCutoff } },
            ],
          },
          // a NULL lab status (nothing heard from the lab yet) is open; `NOT IN` alone would drop NULL rows
          { OR: [{ labStatus: null }, { labStatus: { notIn: OPEN_LAB_STATUSES } }] },
        ],
      },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    const hits: { orderId: string; orderedAt: Date | null; overlap: string[] }[] = [];
    for (const o of open) {
      const ov = overlappingTests(tests, o.items.map((i) => ({ loincNum: i.loincNum, labTestCode: i.labTestCode, code: i.code, nameEn: i.nameEn })));
      if (ov.length) hits.push({ orderId: o.id, orderedAt: o.orderedAt, overlap: ov.map((x) => x.mine.nameEn) });
    }
    return hits;
  }

  async duplicateCheck(tenantId: string, patientId: string, tests: LabTestInput[], excludeOrderId?: string) {
    const resolved = await this.resolveTests(tenantId, tests);
    return { duplicates: await this.findDuplicates(this.prisma, tenantId, patientId, resolved, excludeOrderId) };
  }

  // ── issue ───────────────────────────────────────────────────────────────────────
  private async lock(tx: Tx, orderId: string) {
    await tx.$queryRaw`SELECT id FROM "ClinicalOrder" WHERE id = ${orderId} FOR UPDATE`;
  }

  private mintToken(tx: Tx, p: { tenantId: string; orderId: string; snapshotId: string; expiresAt: Date; userId: string }) {
    const raw = randomBytes(24).toString("base64url");
    return tx.labOrderVerificationToken
      .create({ data: { tenantId: p.tenantId, orderId: p.orderId, snapshotId: p.snapshotId, tokenHash: hashToken(raw), expiresAt: p.expiresAt, createdByUserId: p.userId } })
      .then(() => raw);
  }

  verifyUrl(raw: string): string {
    return `${rxWebBase()}/lab-order/${encodeURIComponent(raw)}`;
  }

  /**
   * Issue the order: gate, policy, consent, duplicate check, then in one transaction (row-locked) the immutable snapshot v1, a verification token,
   * the order state and the LabOrderIssued outbox event. Issuing twice returns the same version and writes nothing new.
   */
  async issue(tenantId: string, user: JwtUser, orderId: string, opts: { acknowledgeDuplicates?: boolean } = {}) {
    const first = await this.loadOrder(tenantId, orderId);
    if (first.labDocStatus === LabOrderDocStatus.ISSUED && first.labVersion >= 1) return this.issuedView(tenantId, first.id, true);
    if (first.labDocStatus === LabOrderDocStatus.CANCELLED) throw new ConflictException({ message: "This order was cancelled", errorCode: "LAB_ORDER_CANCELLED" });
    const visit = first.encounterId ? await this.telehealthVisitOfEncounter(tenantId, user, first.encounterId) : null;
    const gate = await this.applyGate(tenantId, first.clinicId, first.id, user, "ISSUE");
    return this.write(tenantId, user, orderId, "ISSUE", gate, { ...opts, visit });
  }

  private async write(
    tenantId: string,
    user: JwtUser,
    orderId: string,
    mode: "ISSUE" | "AMEND",
    gate: { verification: string; warnings: unknown[] },
    opts: { acknowledgeDuplicates?: boolean; visit?: LabVisitContext | null; derivedFrom?: LabSnapshotContent["derivedFrom"]; amend?: { tests?: LabSnapshotTest[]; details?: ReturnType<LabOrdersService["normaliseDetails"]>; lab?: { preferredLabId: string | null; preferredLabName: string | null }; reasonCode?: LabSupersedeReason } },
  ) {
    const consentToken = await this.recordShare.consentTokenFor(tenantId, (await this.loadOrder(tenantId, orderId)).patientId, RecordShareScope.LAB_RESULTS);
    if (!consentToken) throw new ConflictException({ message: "The patient has not consented to share lab orders and results with a lab", errorCode: "LAB_ORDER_NO_CONSENT" });
    const prescriber = await this.prescriberIdentity(tenantId, user.userId);

    const result = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, orderId);
      const order = await tx.clinicalOrder.findFirst({
        where: { id: orderId, tenantId, kind: ClinicalOrderKind.LAB },
        include: { items: { orderBy: { sortOrder: "asc" } }, patient: { select: { id: true, firstNameEn: true, lastNameEn: true, isSample: true } }, clinic: { select: { id: true, nameEn: true, nameAr: true } } },
      });
      if (!order) throw new NotFoundException("Lab order not found");
      if (mode === "ISSUE") {
        if (order.labDocStatus === LabOrderDocStatus.ISSUED && order.labVersion >= 1) return { idempotent: true as const, orderId };
        if (order.labDocStatus === LabOrderDocStatus.CANCELLED) throw new ConflictException({ message: "This order was cancelled", errorCode: "LAB_ORDER_CANCELLED" });
      } else {
        if (order.labDocStatus !== LabOrderDocStatus.ISSUED) throw new ConflictException({ message: "Only an issued order can be amended", errorCode: "LAB_ORDER_NOT_ISSUED" });
        if (order.status === ClinicalOrderStatus.RESULTS_READY) throw new ConflictException({ message: "Results have been released; place a new order instead", errorCode: "LAB_ORDER_HAS_RESULTS" });
      }
      if (order.patient.isSample) throw new ConflictException({ message: "Sample patients cannot be ordered electronically", errorCode: "LAB_ORDER_SAMPLE" });

      const tests: LabSnapshotTest[] =
        mode === "AMEND" && opts.amend?.tests
          ? opts.amend.tests
          : order.items.map((i) => ({ ...(i.code ? { code: i.code } : {}), ...(i.loincNum ? { loincNum: i.loincNum } : {}), ...(i.labTestCode ? { labTestCode: i.labTestCode } : {}), nameEn: i.nameEn, ...(i.nameAr ? { nameAr: i.nameAr } : {}), ...(i.specimenType ? { specimenType: i.specimenType } : {}), ...(typeof i.fasting === "boolean" ? { fasting: i.fasting } : {}), unmapped: i.unmapped }));
      if (!tests.length) throw new BadRequestException({ message: "At least one test is required", errorCode: "LAB_ORDER_NO_TESTS" });
      const details = (mode === "AMEND" && opts.amend?.details) || { priority: (order.labPriority ?? "ROUTINE") as LabPriority, collectionType: (order.collectionType ?? "EITHER") as LabCollection, clinicalInfo: order.clinicalInfo };
      const lab = (mode === "AMEND" && opts.amend?.lab) || { preferredLabId: order.preferredLabId, preferredLabName: order.preferredLabName };

      await this.assertPolicy(tx, tenantId, tests);
      const dups = await this.findDuplicates(tx, tenantId, order.patientId, tests, order.id);
      if (dups.length && !opts.acknowledgeDuplicates) {
        throw new ConflictException({ message: "The patient already has an open order for some of these tests", errorCode: "LAB_ORDER_DUPLICATE", duplicates: dups });
      }

      const previous = mode === "AMEND" ? await tx.labOrderSnapshot.findFirst({ where: { orderId, status: LabOrderDocStatus.ISSUED }, orderBy: { version: "desc" } }) : null;
      if (mode === "AMEND" && !previous) throw new ConflictException({ message: "Only an issued order can be amended", errorCode: "LAB_ORDER_NOT_ISSUED" });
      const version = (previous?.version ?? order.labVersion) + 1;
      const now = new Date();
      // an order re-issued from an UNVERIFIED outside order keeps saying so in every version
      let derivedFrom = opts.derivedFrom ?? (previous ? (JSON.parse(previous.canonicalJson) as LabSnapshotContent).derivedFrom : undefined);
      if (!derivedFrom && order.adoptedFromExternalId) {
        const ext = await tx.externalLabOrder.findFirst({ where: { id: order.adoptedFromExternalId, tenantId } });
        if (ext) derivedFrom = { externalOrderId: ext.id, source: ext.source, contentSha256: ext.contentSha256, claimedDoctorName: ext.doctorName ?? null, verification: "UNVERIFIED" };
      }
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { clinicalConfig: true } } } });
      const validUntil = labOrderValidUntil(now, tenant?.market?.clinicalConfig, details.priority);
      const content = buildLabSnapshotContent(
        {
          orderId: order.id, issuedAt: now, validUntil, priority: details.priority, collectionType: details.collectionType, clinicalInfo: details.clinicalInfo ?? null,
          preferredLab: lab.preferredLabId ? { id: lab.preferredLabId, name: lab.preferredLabName ?? "" } : null,
          clinic: { id: order.clinic.id, nameEn: order.clinic.nameEn, nameAr: order.clinic.nameAr?.trim() || null },
          patient: { ref: order.patientId, name: `${order.patient.firstNameEn} ${order.patient.lastNameEn}`.trim() },
          prescriber: { ...prescriber }, tests,
          ...(opts.visit ? { visit: { type: "TELEMEDICINE" as const, sessionId: opts.visit.sessionId, appointmentId: opts.visit.appointmentId } } : {}),
          ...(derivedFrom ? { derivedFrom } : {}),
        },
        version,
        previous?.digestSha256 ?? null,
      );
      const { canonical, digest } = digestOfLabContent(content);
      const snap = await tx.labOrderSnapshot.create({
        data: { tenantId, orderId: order.id, version, previousSnapshotId: previous?.id ?? null, canonicalJson: canonical, digestSha256: digest, issuedAt: now, validUntil, issuedByUserId: user.userId, prescriberVerification: gate.verification, trustLevel: "PLATFORM_ATTESTED" },
      });
      let supersedeReason: LabSupersedeReason | null = null;
      if (previous) {
        const before = (JSON.parse(previous.canonicalJson) as LabSnapshotContent).tests;
        supersedeReason = opts.amend?.reasonCode ?? inferSupersedeReason(before, tests);
        await tx.labOrderSnapshot.update({ where: { id: previous.id }, data: { status: LabOrderDocStatus.SUPERSEDED, supersededAt: now, supersedeReasonCode: supersedeReason } });
        await tx.labOrderVerificationToken.updateMany({ where: { orderId, revokedAt: null }, data: { revokedAt: now, revokeReason: "SUPERSEDED" } });
      }
      // live rows follow the snapshot
      if (mode === "AMEND") {
        await tx.clinicalOrderItem.deleteMany({ where: { orderId } });
        await tx.clinicalOrderItem.createMany({ data: tests.map((t, i) => ({ orderId, ...this.itemData(t, i) })) });
      }
      await tx.clinicalOrder.update({
        where: { id: orderId },
        data: { status: ClinicalOrderStatus.ORDERED, orderedAt: order.orderedAt ?? now, labVersion: version, labDocStatus: LabOrderDocStatus.ISSUED, ...(opts.visit ? { labOrigin: LabOrderOrigin.TELEMEDICINE, telehealthSessionId: opts.visit.sessionId } : {}), labPriority: details.priority as LabOrderPriority, collectionType: details.collectionType as LabCollectionType, clinicalInfo: details.clinicalInfo ?? null, preferredLabId: lab.preferredLabId, preferredLabName: lab.preferredLabName, createdByUserId: order.createdByUserId ?? user.userId },
      });
      const raw = await this.mintToken(tx, { tenantId, orderId, snapshotId: snap.id, expiresAt: new Date(validUntil.getTime() + TOKEN_TTL_BUFFER_DAYS * 86_400_000), userId: user.userId });
      if (previous && supersedeReason) {
        await this.outbox.enqueueEvent(
          { tenantId, type: OUTBOX_EVENT.LAB_ORDER_SUPERSEDED, aggregateType: "LabOrderDocument", aggregateId: order.id, payload: labOrderSupersededData({ orderId: order.id, version: previous.version, clinicId: order.clinicId, patientRef: order.patientId, reasonCode: supersedeReason, supersededAt: now }) },
          tx,
        );
      }
      const eventId = await this.outbox.enqueueEvent(
        { tenantId, type: OUTBOX_EVENT.LAB_ORDER_ISSUED, aggregateType: "LabOrderDocument", aggregateId: order.id, payload: labOrderIssuedData({ canonicalJson: canonical, digestSha256: digest, version, issuedAt: now, validUntil, trustLevel: "PLATFORM_ATTESTED" }, { encounterId: order.encounterId, clinicId: order.clinicId, patientRef: order.patientId, consentToken }) },
        tx,
      );
      await tx.auditLog.create({
        data: { tenantId, actorId: user.userId, clinicId: order.clinicId, patientId: order.patientId, action: mode === "ISSUE" ? "LAB_ORDER_ISSUED" : "LAB_ORDER_AMENDED", resource: "ClinicalOrder", resourceId: order.id, metadata: { version, digest: digest.slice(0, 12), tests: tests.length, outboxEventId: eventId, prescriberVerification: gate.verification, ...(supersedeReason ? { reason: supersedeReason } : {}) } },
      });
      return { idempotent: false as const, orderId, version, digest, issuedAt: now, validUntil, verifyToken: raw };
    });
    if (result.idempotent) return this.issuedView(tenantId, orderId, true);
    if (this.kiorlySync) await this.kiorlySync.pushTelemedicine(tenantId, orderId).catch(() => undefined); // never blocks issuing; audited inside
    return { alreadyIssued: false, orderId, version: result.version, digestSha256: result.digest, issuedAt: result.issuedAt, validUntil: result.validUntil, trustLevel: "PLATFORM_ATTESTED" as const, verifyUrl: this.verifyUrl(result.verifyToken), warnings: gate.warnings };
  }

  private async issuedView(tenantId: string, orderId: string, already: boolean) {
    const snap = await this.prisma.labOrderSnapshot.findFirst({ where: { tenantId, orderId, status: LabOrderDocStatus.ISSUED }, orderBy: { version: "desc" } });
    if (!snap) throw new ConflictException({ message: "No issued version", errorCode: "LAB_ORDER_NOT_ISSUED" });
    return { alreadyIssued: already, orderId, version: snap.version, digestSha256: snap.digestSha256, issuedAt: snap.issuedAt, validUntil: snap.validUntil, trustLevel: "PLATFORM_ATTESTED" as const, verifyUrl: null as string | null, warnings: [] as unknown[] };
  }

  // ── amend ───────────────────────────────────────────────────────────────────────
  async amend(tenantId: string, user: JwtUser, orderId: string, body: Partial<LabOrderInput> & { reasonCode?: LabSupersedeReason; acknowledgeDuplicates?: boolean }) {
    const order = await this.loadOrder(tenantId, orderId);
    this.assertMayChange(user, order);
    if (body.reasonCode && !LAB_SUPERSEDE_REASONS.includes(body.reasonCode)) throw new BadRequestException({ message: `reasonCode must be one of ${LAB_SUPERSEDE_REASONS.join(", ")}`, errorCode: "LAB_SUPERSEDE_REASON" });
    const details = this.normaliseDetails({ priority: body.priority ?? order.labPriority ?? undefined, collectionType: body.collectionType ?? order.collectionType ?? undefined, clinicalInfo: body.clinicalInfo !== undefined ? body.clinicalInfo : order.clinicalInfo ?? undefined });
    const tests = body.tests ? await this.resolveTests(tenantId, body.tests) : undefined;
    const lab = body.preferredLabId !== undefined ? await this.resolvePreferredLab(body.preferredLabId) : undefined;
    const visit = order.encounterId ? await this.telehealthVisitOfEncounter(tenantId, user, order.encounterId) : null;
    const gate = await this.applyGate(tenantId, order.clinicId, order.id, user, "AMEND");
    const r = await this.write(tenantId, user, orderId, "AMEND", gate, { acknowledgeDuplicates: body.acknowledgeDuplicates, visit, amend: { tests, details, lab, reasonCode: body.reasonCode } });
    return r;
  }

  /** The ordering doctor or a supervisor may change or cancel an order (same rule as Rx cancel). */
  private assertMayChange(user: JwtUser, order: { createdByUserId: string | null }) {
    if (!isSupervisor(user) && order.createdByUserId !== user.userId) throw new ForbiddenException({ message: "Only the ordering doctor or a supervisor can change this order", errorCode: "LAB_ORDER_NOT_OWNER" });
  }

  // ── cancel ──────────────────────────────────────────────────────────────────────
  async cancel(tenantId: string, user: JwtUser, orderId: string, body: { reasonCode?: LabCancelReason; reason?: string }) {
    const reasonCode = (body.reasonCode ?? "OTHER") as LabCancelReason;
    if (!LAB_CANCEL_REASONS.includes(reasonCode)) throw new BadRequestException({ message: `reasonCode must be one of ${LAB_CANCEL_REASONS.join(", ")}`, errorCode: "LAB_CANCEL_REASON" });
    const reason = (body.reason ?? "").trim();
    if (reason.length < 3) throw new BadRequestException({ message: "A cancellation reason is required", errorCode: "LAB_CANCEL_REASON_REQUIRED" });
    if (reason.length > 500) throw new BadRequestException({ message: "The reason is limited to 500 characters", errorCode: "LAB_CANCEL_REASON_LENGTH" });
    const first = await this.loadOrder(tenantId, orderId);
    this.assertMayChange(user, first);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, orderId);
      const order = await tx.clinicalOrder.findFirst({ where: { id: orderId, tenantId } });
      if (!order) throw new NotFoundException("Lab order not found");
      if (order.labDocStatus === LabOrderDocStatus.CANCELLED) return { cancelled: true, alreadyCancelled: true, version: order.labVersion, revokedTokens: 0 };
      if (order.labDocStatus !== LabOrderDocStatus.ISSUED) {
        // never issued: a plain draft/legacy order is cancelled locally, nothing was sent to a lab
        await tx.clinicalOrder.update({ where: { id: orderId }, data: { status: ClinicalOrderStatus.CANCELLED } });
        return { cancelled: true, alreadyCancelled: false, version: 0, revokedTokens: 0 };
      }
      if (order.status === ClinicalOrderStatus.RESULTS_READY) throw new ConflictException({ message: "Results have been released; the order cannot be cancelled", errorCode: "LAB_ORDER_HAS_RESULTS" });
      const snap = await tx.labOrderSnapshot.findFirst({ where: { orderId, status: LabOrderDocStatus.ISSUED }, orderBy: { version: "desc" } });
      if (!snap) throw new ConflictException({ message: "No issued version", errorCode: "LAB_ORDER_NOT_ISSUED" });
      const now = new Date();
      await tx.labOrderSnapshot.update({ where: { id: snap.id }, data: { status: LabOrderDocStatus.CANCELLED, cancelledAt: now, cancelledByUserId: user.userId, cancelReasonCode: reasonCode, cancelReason: reason } });
      const tok = await tx.labOrderVerificationToken.updateMany({ where: { orderId, revokedAt: null }, data: { revokedAt: now, revokeReason: "CANCELLED" } });
      await tx.clinicalOrder.update({ where: { id: orderId }, data: { status: ClinicalOrderStatus.CANCELLED, labDocStatus: LabOrderDocStatus.CANCELLED } });
      const eventId = await this.outbox.enqueueEvent(
        { tenantId, type: OUTBOX_EVENT.LAB_ORDER_CANCELLED, aggregateType: "LabOrderDocument", aggregateId: order.id, payload: labOrderCancelledData({ orderId: order.id, version: snap.version, clinicId: order.clinicId, patientRef: order.patientId, reasonCode, cancelledAt: now }) },
        tx,
      );
      await tx.auditLog.create({ data: { tenantId, actorId: user.userId, clinicId: order.clinicId, patientId: order.patientId, action: "LAB_ORDER_CANCELLED", resource: "ClinicalOrder", resourceId: order.id, metadata: { version: snap.version, reasonCode, outboxEventId: eventId } } });
      return { cancelled: true, alreadyCancelled: false, version: snap.version, revokedTokens: tok.count };
    });
  }

  // ── repeat ──────────────────────────────────────────────────────────────────────
  /** A repeat is a NEW draft order with the same tests; it must be issued (and pass every check) like any other. */
  async repeat(tenantId: string, user: JwtUser, orderId: string) {
    const src = await this.prisma.clinicalOrder.findFirst({ where: { id: orderId, tenantId, kind: ClinicalOrderKind.LAB }, include: { items: { orderBy: { sortOrder: "asc" } } } });
    if (!src) throw new NotFoundException("Lab order not found");
    return this.prisma.clinicalOrder.create({
      data: {
        tenantId, clinicId: src.clinicId, patientId: src.patientId, encounterId: null, kind: ClinicalOrderKind.LAB, status: ClinicalOrderStatus.DRAFT, createdByUserId: user.userId, repeatOfOrderId: src.id,
        labPriority: src.labPriority, collectionType: src.collectionType, clinicalInfo: src.clinicalInfo, preferredLabId: src.preferredLabId, preferredLabName: src.preferredLabName,
        items: { create: src.items.map((i, n) => ({ code: i.code, nameEn: i.nameEn, nameAr: i.nameAr, sortOrder: n, loincNum: i.loincNum, labTestCode: i.labTestCode, specimenType: i.specimenType, fasting: i.fasting, unmapped: i.unmapped })) },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
  }

  // ── reads ───────────────────────────────────────────────────────────────────────
  async listOrders(tenantId: string, opts: { patientId?: string; encounterId?: string; status?: string; limit?: number }) {
    const rows = await this.prisma.clinicalOrder.findMany({
      where: { tenantId, kind: ClinicalOrderKind.LAB, ...(opts.patientId ? { patientId: opts.patientId } : {}), ...(opts.encounterId ? { encounterId: opts.encounterId } : {}), ...(opts.status ? { status: opts.status as ClinicalOrderStatus } : {}) },
      include: { items: { orderBy: { sortOrder: "asc" } }, patient: { select: { id: true, firstNameEn: true, lastNameEn: true } }, labSnapshots: { orderBy: { version: "desc" }, take: 1, select: { version: true, validUntil: true, status: true, digestSha256: true } }, labResults: { select: { id: true, status: true } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(opts.limit ?? 100, 1), 200),
    });
    const now = Date.now();
    return rows.map((o) => {
      const s = o.labSnapshots[0];
      return { ...o, labSnapshots: undefined, labResults: undefined, snapshot: s ? { ...s, expired: s.status === "ISSUED" && s.validUntil.getTime() <= now } : null, resultCount: o.labResults.filter((r) => r.status === "ACTIVE").length, withdrawnCount: o.labResults.filter((r) => r.status === "WITHDRAWN").length };
    });
  }

  async getOrder(tenantId: string, orderId: string) {
    const o = await this.prisma.clinicalOrder.findFirst({
      where: { id: orderId, tenantId, kind: ClinicalOrderKind.LAB },
      include: {
        items: { orderBy: { sortOrder: "asc" } }, patient: { select: { id: true, firstNameEn: true, lastNameEn: true } },
        labSnapshots: { orderBy: { version: "desc" } },
        labResults: { orderBy: { receivedAt: "desc" }, include: { values: { orderBy: { analyteName: "asc" } } } },
      },
    });
    if (!o) throw new NotFoundException("Lab order not found");
    const alerts = await this.prisma.labCriticalAlert.findMany({ where: { tenantId, clinicalOrderId: o.id }, orderBy: { escalatedAt: "desc" } });
    const now = Date.now();
    return {
      ...o,
      labSnapshots: o.labSnapshots.map((s) => ({
        id: s.id, version: s.version, status: s.status, issuedAt: s.issuedAt, validUntil: s.validUntil, expired: s.status === "ISSUED" && s.validUntil.getTime() <= now,
        digestSha256: s.digestSha256, trustLevel: s.trustLevel, prescriberVerification: s.prescriberVerification, supersededAt: s.supersededAt, supersedeReasonCode: s.supersedeReasonCode,
        cancelledAt: s.cancelledAt, cancelReasonCode: s.cancelReasonCode, integrityOk: labSnapshotIntegrityOk(s),
      })),
      criticalAlerts: alerts,
    };
  }

  /**
   * Printable order PDF of the ISSUED snapshot with its full digest and a QR to the public check page. Only an issued order prints (not a draft, a superseded or a cancelled one),
   * a tampered record never prints, and the QR token is deterministic per snapshot and revoked with the order. Audited. Never worded as a legal signature.
   */
  async pdf(tenantId: string, user: JwtUser, orderId: string): Promise<{ pdf: Buffer; filename: string; digestSha256: string; version: number }> {
    const order = await this.loadOrder(tenantId, orderId);
    if (order.labDocStatus !== LabOrderDocStatus.ISSUED) throw new ConflictException({ message: "Only an issued lab order can be printed", errorCode: "LAB_ORDER_NOT_ISSUED" });
    const snap = await this.prisma.labOrderSnapshot.findFirst({ where: { tenantId, orderId, status: LabOrderDocStatus.ISSUED }, orderBy: { version: "desc" } });
    if (!snap) throw new ConflictException({ message: "No issued version", errorCode: "LAB_ORDER_NOT_ISSUED" });
    if (!labSnapshotIntegrityOk(snap)) throw new ConflictException({ message: "The stored order failed its integrity check and will not be printed", errorCode: "LAB_ORDER_INTEGRITY" });
    if (snap.validUntil.getTime() <= Date.now()) throw new ConflictException({ message: "This order has expired", errorCode: "LAB_ORDER_EXPIRED" });
    const raw = labPdfToken(snap.id);
    if (!raw) throw new ServiceUnavailableException({ message: "Order printing is not configured", errorCode: "LAB_PDF_NOT_CONFIGURED" });
    const existing = await this.prisma.labOrderVerificationToken.findUnique({ where: { tokenHash: hashToken(raw) } });
    if (!existing) {
      await this.prisma.labOrderVerificationToken.create({ data: { tenantId, orderId, snapshotId: snap.id, tokenHash: hashToken(raw), expiresAt: snap.validUntil, createdByUserId: user.userId } });
    } else if (existing.revokedAt) {
      throw new ConflictException({ message: "This order version is no longer valid", errorCode: "LAB_ORDER_REVOKED" });
    }
    const content = JSON.parse(snap.canonicalJson) as LabSnapshotContent;
    const pdf = buildBilingualPdf(labOrderPdfSections({ content, version: snap.version, digestSha256: snap.digestSha256, prescriberVerification: snap.prescriberVerification, verifyUrl: this.verifyUrl(raw) }));
    await this.prisma.auditLog.create({ data: { tenantId, actorId: user.userId, clinicId: order.clinicId, patientId: order.patientId, action: "LAB_ORDER_PDF_PRINTED", resource: "ClinicalOrder", resourceId: order.id, metadata: { version: snap.version, digest: snap.digestSha256.slice(0, 12) } } });
    return { pdf, filename: `lab-order-${content.issuedAt.slice(0, 10)}-v${snap.version}.pdf`, digestSha256: snap.digestSha256, version: snap.version };
  }

  /** Public verification of an issued order version by its token. Uniform not-found for unknown/malformed tokens; a valid token reveals only its state. */
  async verifyPublic(token: string) {
    const notFound = () => new NotFoundException({ message: "Lab order not found", errorCode: "LAB_ORDER_NOT_FOUND" });
    if (!token || token.length < 20 || token.length > 80 || !/^[A-Za-z0-9_-]+$/.test(token)) throw notFound();
    const row = await this.prisma.labOrderVerificationToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { snapshot: true } });
    if (!row) throw notFound();
    const now = new Date();
    let status: "VALID" | "EXPIRED" | "CANCELLED" | "SUPERSEDED" = "VALID";
    if (row.revokedAt) status = row.revokeReason === "SUPERSEDED" ? "SUPERSEDED" : "CANCELLED";
    else if (row.expiresAt <= now || row.snapshot.validUntil <= now) status = "EXPIRED";
    if (!labSnapshotIntegrityOk(row.snapshot)) throw notFound(); // a tampered record is never presented as valid
    await this.prisma.labOrderVerificationToken.update({ where: { id: row.id }, data: { viewCount: { increment: 1 }, lastViewedAt: now } }).catch(() => undefined);
    const c = JSON.parse(row.snapshot.canonicalJson) as LabSnapshotContent;
    const initials = c.patient.name.split(/\s+/).filter(Boolean).map((p) => p[0]!.toUpperCase()).join(".");
    return {
      status, version: row.snapshot.version, digestShort: row.snapshot.digestSha256.slice(0, 12), trustLevel: row.snapshot.trustLevel,
      trustNote: "Attested by the platform; not a legal signature",
      clinicName: c.clinic.nameEn, prescriberName: c.prescriber.displayName, patientInitials: initials, issuedOn: row.snapshot.issuedAt.toISOString().slice(0, 10), validUntil: row.snapshot.validUntil.toISOString().slice(0, 10),
      priority: c.priority, tests: c.tests.map((t) => t.nameEn),
    };
  }
}

