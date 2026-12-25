/**
 * G01 S05 linked visit chain (rows R001..R010): appointment, check-in, waiting queue, exam room, encounter, invoice handoff, collection, follow-up,
 * driven through the REAL services on a real Postgres with a synthetic organisation (no real data, nothing sent, nothing deployed).
 * Billing internals are only consumed through their public services (InvoicesService.create, SplitPaymentService.record), never changed.
 *
 *   one visit: appointment 480.00 -> check-in (ticket 1, WAITING) -> call (CALLED) -> start visit (IN_EXAM, room, ONE draft encounter, visit-fee receivable)
 *   -> note signed (FINALIZED, appointment COMPLETED, room released, follow-up PENDING_BOOKING with a due date) -> invoice on the encounter (480.00)
 *   -> collection 480.00 (ledger POSTED, invoice line linked to the ledger entry) -> every link points at the same visit.
 *   Negative paths: another organisation sees nothing, a role without invoice rights is refused, only the assigned clinician signs, a terminal
 *   appointment cannot start a visit, one free room is never given to two patients, a double start-visit opens one encounter.
 * Lives at the source root because it crosses contexts on purpose (like the K1 day test).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentQueueStage, AppointmentStatus, EncounterFollowUpStatus, EncounterStatus, RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { postRevenue } from "./compliance/post-revenue";
import { SplitPaymentService } from "./billing/split-payment.service";
import { DrugCatalogService } from "./clinical/drug-catalog.service";
import { RxSafetyCheckService } from "./clinical/rx-safety-check.service";
import { EncountersService } from "./encounters/encounters.service";
import { ensureDraftEncounterIfCheckedIn } from "./front-desk/ensure-draft-encounter-on-check-in";
import { FrontDeskFlowService } from "./front-desk/front-desk-flow.service";
import { FrontDeskService } from "./front-desk/front-desk.service";
import { InvoicesService } from "./invoices/invoices.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { buildThKit, buildThWorld, type ThKit, type ThWorld } from "./telehealth/th-test-kit";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const MIN = 60_000;
const FEE = 480;

describe("G01 S05 linked visit chain R001-R010 (real services, real Postgres)", () => {
  let w: ThWorld, kit: ThKit, other: ThWorld;
  let desk: JwtUser, nurse: JwtUser, strangerDoctor: JwtUser, otherDesk: JwtUser;
  let frontDesk: FrontDeskService, encounters: EncountersService, invoices: InvoicesService, split: SplitPaymentService;
  const flow = new FrontDeskFlowService(svc);
  const patients: string[] = [];

  const mkPatient = async (tenantId: string, tag: string) => {
    const p = await prisma.patient.create({ data: { tenantId, mrn: `S05-${tag}-${suffix}`, firstNameEn: `Synthetic${tag}`, lastNameEn: "Visit", gender: "UNKNOWN", phone: `+2010${tag.padStart(2, "0")}${suffix.slice(-6)}` } });
    patients.push(p.id);
    return p.id;
  };
  const mkUser = async (tenantId: string, role: UserRole, tag: string) => {
    const u = await prisma.user.create({ data: { tenantId, email: `s05.${tag}.${suffix}@example.com`, passwordHash: "x", displayName: tag, role } });
    return { userId: u.id, tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: false } as unknown as JwtUser;
  };
  const book = (startsAt: Date, patientId: string, clinicianId = w.doctor.row.id) =>
    kit.appointments.create(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, patientId, clinicianId, startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 20 * MIN).toISOString(), feeAmount: FEE } as never);
  const slot = (h: number, m = 0) => new Date(new Date(Date.now() + 2 * 86_400_000).setUTCHours(h, m, 0, 0));
  const apt = (id: string) => prisma.appointment.findUniqueOrThrow({ where: { id } });
  const notFound = (e: { status?: number }) => e.status === 404;

  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, suffix);
    other = await buildThWorld(prisma, `${suffix.slice(1)}7`);
    kit = buildThKit(prisma);
    desk = await mkUser(w.tenantId, UserRole.RECEPTIONIST, "desk");
    otherDesk = await mkUser(other.tenantId, UserRole.RECEPTIONIST, "odesk");
    nurse = await mkUser(w.tenantId, UserRole.NURSE, "nurse");
    strangerDoctor = await mkUser(w.tenantId, UserRole.PHYSICIAN, "stranger");
    await prisma.market.update({ where: { id: w.marketId }, data: { taxConfig: { invoiceVatPercent: 0, saasVatPercent: 0, defaultVisitFee: FEE } } });
    await prisma.clinic.update({ where: { id: w.clinicId }, data: { frontDeskRoomLabels: ["Room A"] } });
    frontDesk = Object.assign(Object.create(FrontDeskService.prototype), {
      prisma, flow,
      featureFlags: { isEnabled: async () => false },
      commissionCharges: { onCheckIn: async () => undefined },
      deposits: { settleAppointmentDepositsTx: async () => undefined },
      trialEngine: { onQualifyingVisit: async () => undefined },
    }) as FrontDeskService;
    encounters = new EncountersService(
      svc, {} as never, flow, {} as never, new DrugCatalogService(svc), new RxSafetyCheckService(svc), kit.audit,
      { put: async () => undefined, deleteObject: async () => undefined } as never, kit.charges,
      { shareAfterSignOff: async () => null } as never, { emitStatusChange: async () => undefined } as never, { enqueueProcessDocument: async () => undefined } as never,
    );
    invoices = new InvoicesService(svc, {} as never);
    split = new SplitPaymentService(svc);
  });
  after(async () => {
    for (const t of [w?.tenantId, other?.tenantId].filter(Boolean) as string[]) {
      await prisma.outboxEvent.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.auditLog.deleteMany({ where: { tenantId: t } }).catch(() => undefined);
      await prisma.tenant.delete({ where: { id: t } }).catch(() => undefined);
    }
    for (const m of [w?.marketId, other?.marketId].filter(Boolean) as string[]) await prisma.market.delete({ where: { id: m } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  describe("the single linked visit", () => {
    let appointmentId = "", encounterId = "", invoiceId = "", patientId = "";

    it("R001 appointment: booked with the clinician, branch, fee and a SCHEDULED/CONFIRMED status", async () => {
      patientId = await mkPatient(w.tenantId, "01");
      const a = await book(slot(9), patientId);
      appointmentId = a.id;
      const row = await apt(appointmentId);
      assert.ok([AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED].includes(row.status as never));
      assert.equal(row.clinicianId, w.doctor.row.id);
      assert.equal(row.clinicId, w.clinicId);
      assert.equal(Number(row.feeAmount), FEE);
      assert.equal(row.queueTicketNumber, null);
      assert.equal(await prisma.encounter.count({ where: { tenantId: w.tenantId, appointmentId } }), 0, "no encounter before the patient arrives");
    });

    it("R003/R004 check-in: ticket 1, WAITING, actor and previous state audited, one draft encounter linked to the appointment, no money posted yet", async () => {
      const r = await frontDesk.checkIn(w.tenantId, desk, appointmentId, {});
      assert.equal(r.status, "CHECKED_IN");
      assert.equal(r.queueTicketNumber, 1);
      encounterId = r.openEncounterId!;
      assert.ok(encounterId, "check-in opens the draft encounter");
      const row = await apt(appointmentId);
      assert.equal(row.queueStage, AppointmentQueueStage.WAITING);
      assert.equal(row.roomLabel, null, "no exam room before the visit starts");
      const audit = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: w.tenantId, resourceId: appointmentId, action: "APPOINTMENT_CHECKED_IN" } });
      assert.equal(audit.actorId, desk.userId);
      assert.ok(["SCHEDULED", "CONFIRMED"].includes((audit.metadata as { previousStatus: string }).previousStatus));
      const enc = await prisma.encounter.findUniqueOrThrow({ where: { id: encounterId } });
      assert.equal(enc.appointmentId, appointmentId);
      assert.equal(enc.patientId, patientId);
      assert.equal(enc.clinicianId, w.doctor.row.id);
      assert.equal(enc.status, EncounterStatus.DRAFT);
      assert.equal(Number(enc.visitFeeAmount), FEE);
      assert.equal(await prisma.revenueEntry.count({ where: { tenantId: w.tenantId, encounterId, category: "VISIT_FEE" } }), 0, "check-in alone posts no money: the fee enters the ledger when the visit fee is set on the encounter");
    });

    it("R004 waiting: the patient shows on the live board as waiting, then called, and the call moves only the stage", async () => {
      const board = await frontDesk.clinicBoard(w.tenantId, w.clinicId);
      assert.ok(JSON.stringify(board).includes(appointmentId));
      await frontDesk.callTicket(w.tenantId, w.clinicId, 1);
      const row = await apt(appointmentId);
      assert.equal(row.queueStage, AppointmentQueueStage.CALLED);
      assert.ok(row.calledAt);
      assert.equal(row.status, AppointmentStatus.CHECKED_IN);
      assert.equal(row.queueTicketNumber, 1, "a call keeps the ticket");
    });

    it("R005/R006 start visit: IN_EXAM, exam room assigned, SAME encounter reused (never a second one), exam start time stored", async () => {
      const r = await frontDesk.startVisitFromAppointment(w.tenantId, desk, appointmentId);
      assert.equal(r.encounterId, encounterId);
      assert.equal(r.alreadyOpen, true);
      const row = await apt(appointmentId);
      assert.equal(row.queueStage, AppointmentQueueStage.IN_EXAM);
      assert.equal(row.roomLabel, "Room A");
      assert.ok(row.roomAssignedAt && row.examStartedAt);
      assert.equal(await prisma.encounter.count({ where: { tenantId: w.tenantId, appointmentId } }), 1);
      const again = await frontDesk.startVisitFromAppointment(w.tenantId, desk, appointmentId);
      assert.equal(again.encounterId, encounterId, "a second tap reuses the open encounter");
      assert.equal((await apt(appointmentId)).roomLabel, "Room A", "room unchanged");
    });

    it("R008 billing handoff: the visit fee is a receivable on the ledger tied to the appointment, the encounter, the patient and the branch", async () => {
      // The receivable is posted through the real ledger writer, as the K1 and W420 fixtures do (the doctor-side posting paths need a collection mode).
      await prisma.$transaction((tx) => postRevenue(tx, { tenantId: w.tenantId, clinicId: w.clinicId, encounterId, appointmentId, patientId, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: FEE, taxAmount: 0, netAmount: FEE, currency: "EGP", status: RevenueStatus.RECEIVABLE }));
      const due = await prisma.revenueEntry.findMany({ where: { tenantId: w.tenantId, encounterId, category: "VISIT_FEE" } });
      assert.equal(due.length, 1);
      assert.equal(due[0]!.appointmentId, appointmentId);
      assert.equal(due[0]!.clinicId, w.clinicId);
    });

    it("R006/R010 sign-off: only the assigned clinician signs; signing completes the appointment, frees the room and records a follow-up due date", async () => {
      await encounters.update(w.tenantId, encounterId, { subjective: "Synthetic complaint", assessment: "Synthetic assessment", plan: "Review", noMedications: true, followUpWeeks: 2 } as never, w.doctor.jwt);
      await assert.rejects(() => encounters.finalize(w.tenantId, strangerDoctor, encounterId), (e: { status?: number }) => e.status === 403);
      assert.equal((await prisma.encounter.findUniqueOrThrow({ where: { id: encounterId } })).status, EncounterStatus.DRAFT, "a refused sign-off changes nothing");
      const signed = await encounters.finalize(w.tenantId, w.doctor.jwt, encounterId);
      assert.equal(signed.status, "FINALIZED");
      const enc = await prisma.encounter.findUniqueOrThrow({ where: { id: encounterId } });
      assert.equal(enc.signedByUserId, w.doctor.row.id);
      assert.equal(enc.followUpStatus, EncounterFollowUpStatus.PENDING_BOOKING);
      assert.ok(enc.followUpDueAt && enc.finalizedAt);
      const days = Math.round((enc.followUpDueAt!.getTime() - enc.finalizedAt!.getTime()) / 86_400_000);
      assert.equal(days, 14, "two weeks after sign-off");
      const row = await apt(appointmentId);
      assert.equal(row.status, AppointmentStatus.COMPLETED);
      assert.equal(row.roomLabel, null, "room released");
      assert.equal(row.queueStage, null);
      assert.ok(row.examEndedAt);
      assert.equal(await prisma.encounterNoteSnapshot.count({ where: { tenantId: w.tenantId, encounterId } }) > 0, true, "signed note frozen as a version");
      await assert.rejects(() => encounters.finalize(w.tenantId, w.doctor.jwt, encounterId), /Already finalized/);
    });

    it("R008 invoice: created on the encounter by the desk, patient and branch copied from the visit, one line of 480.00", async () => {
      const inv = await invoices.create(w.tenantId, { encounterId, lines: [{ purpose: "Consultation", amountPaid: FEE }] } as never, desk);
      invoiceId = inv.id;
      const row = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { lines: true } });
      assert.equal(row.encounterId, encounterId);
      assert.equal(row.patientId, patientId);
      assert.equal(row.clinicId, w.clinicId);
      assert.equal(row.lines.length, 1);
      assert.equal(Math.round(Number(row.lines[0]!.amountPaid) * 100), FEE * 100);
    });

    it("R009 collection: one payment of 480.00 settles the visit, the receivable becomes POSTED, the invoice line is linked to that ledger entry", async () => {
      await split.record(w.tenantId, desk, { clinicId: w.clinicId, patientId, target: { kind: "VISIT", encounterId }, allocations: [{ method: "CASH", amount: FEE }] as never }, `s05-chain-${suffix}`);
      const posted = await prisma.revenueEntry.findMany({ where: { tenantId: w.tenantId, encounterId, category: "VISIT_FEE", status: RevenueStatus.POSTED } });
      assert.equal(posted.length, 1);
      assert.equal(Math.round(Number(posted[0]!.netAmount) * 100), FEE * 100);
      assert.equal(await prisma.revenueEntry.count({ where: { tenantId: w.tenantId, encounterId, status: RevenueStatus.RECEIVABLE } }), 0, "nothing left outstanding");
      const links = await prisma.invoiceLineLedgerLink.findMany({ where: { tenantId: w.tenantId, invoiceId } });
      assert.equal(links.length, 1, "the single invoice line points at the ledger entry");
      assert.equal(links[0]!.revenueEntryId, posted[0]!.id);
    });

    it("the whole chain points at one visit: appointment, encounter, invoice, ledger and payment share patient, branch and encounter", async () => {
      const [a, e, i, ledger, pay] = await Promise.all([
        apt(appointmentId),
        prisma.encounter.findUniqueOrThrow({ where: { id: encounterId } }),
        prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } }),
        prisma.revenueEntry.findMany({ where: { tenantId: w.tenantId, encounterId } }),
        prisma.billingPayment.findMany({ where: { tenantId: w.tenantId, patientId } }),
      ]);
      for (const p of [a.patientId, e.patientId, i.patientId, pay[0]!.patientId]) assert.equal(p, patientId);
      for (const c of [a.clinicId, e.clinicId, i.clinicId, ...ledger.map((l) => l.clinicId)]) assert.equal(c, w.clinicId);
      assert.equal(e.appointmentId, a.id);
      assert.equal(i.encounterId, e.id);
      assert.equal(pay.length, 1);
    });

    it("tenant isolation: another organisation cannot check in, start, sign, invoice or collect on this visit", async () => {
      await assert.rejects(() => frontDesk.checkIn(other.tenantId, otherDesk, appointmentId, {}), notFound);
      await assert.rejects(() => frontDesk.startVisitFromAppointment(other.tenantId, otherDesk, appointmentId), notFound);
      await assert.rejects(() => encounters.finalize(other.tenantId, other.doctor.jwt, encounterId), notFound);
      await assert.rejects(() => invoices.create(other.tenantId, { encounterId, lines: [{ purpose: "x", amountPaid: 1 }] } as never, otherDesk), notFound);
      assert.equal(await prisma.invoice.count({ where: { encounterId } }), 1);
    });

    it("roles: a nurse cannot create an invoice, and a finalized appointment cannot start a second visit", async () => {
      await assert.rejects(() => invoices.create(w.tenantId, { encounterId, lines: [{ purpose: "x", amountPaid: 1 }] } as never, nurse), (e: { status?: number }) => e.status === 403);
      await assert.rejects(() => frontDesk.startVisitFromAppointment(w.tenantId, desk, appointmentId), (e: { status?: number }) => e.status === 400);
      assert.equal(await prisma.encounter.count({ where: { tenantId: w.tenantId, appointmentId } }), 1);
    });
  });

  describe("room and encounter races (one free room, double tap)", () => {
    it("R005 two patients start their visit at the same moment with ONE configured room: the room is given to one only", async () => {
      const ids: string[] = [];
      for (const tag of ["21", "22"]) {
        const a = await book(slot(11, tag === "21" ? 0 : 30), await mkPatient(w.tenantId, tag));
        await frontDesk.checkIn(w.tenantId, desk, a.id, {});
        ids.push(a.id);
      }
      await Promise.all(ids.map((id) => frontDesk.startVisitFromAppointment(w.tenantId, desk, id)));
      const rooms = (await Promise.all(ids.map(apt))).map((r) => r.roomLabel).filter(Boolean);
      assert.equal(rooms.length, 1, `exactly one patient holds Room A, got ${JSON.stringify(rooms)}`);
    });

    it("R006 a double tap on start visit opens one encounter only", async () => {
      const a = await book(slot(13), await mkPatient(w.tenantId, "23"));
      await prisma.appointment.update({ where: { id: a.id }, data: { status: AppointmentStatus.CONFIRMED } });
      await Promise.all([frontDesk.startVisitFromAppointment(w.tenantId, desk, a.id), frontDesk.startVisitFromAppointment(w.tenantId, desk, a.id), frontDesk.startVisitFromAppointment(w.tenantId, desk, a.id)]);
      assert.equal(await prisma.encounter.count({ where: { tenantId: w.tenantId, appointmentId: a.id } }), 1);
    });

    it("R006 the heal path (draft encounter for a checked-in appointment) run twice at the same moment, outside the queue lock, still opens one encounter", async () => {
      const a = await book(slot(15), await mkPatient(w.tenantId, "24"));
      await prisma.appointment.update({ where: { id: a.id }, data: { status: AppointmentStatus.CHECKED_IN, checkedInAt: new Date(), queueTicketNumber: 90 } });
      const ids = await Promise.all([1, 2, 3].map(() => prisma.$transaction((tx) => ensureDraftEncounterIfCheckedIn(tx, w.tenantId, a.id))));
      assert.equal(new Set(ids).size, 1);
      assert.equal(await prisma.encounter.count({ where: { tenantId: w.tenantId, appointmentId: a.id } }), 1);
    });
  });
});
