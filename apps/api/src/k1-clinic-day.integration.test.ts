/**
 * Depth Master 12.1 deep acceptance test, Clinic (slice K1; matrix rows 08.CL.*, T13 and T21 evidence). Real Postgres, real services, synthetic data only.
 *
 *   1. A walk-in, an online (integration) request and a schedule change compete for ONE clinician slot: exactly one wins, the losers are refused
 *      with a conflict (so the desk can offer alternatives), and the moved appointment keeps its original time (nothing is lost).
 *   2. The queue is preserved: checked-in patients keep distinct tickets, and a schedule change of someone else does not renumber them.
 *   3. A split collection (cash + card) settles part of a visit balance to the cent; the rest stays outstanding, never rounded away.
 *   4. The doctor share reconciles with the daily close: the revenue the statement is built on equals the money the drawer closed on.
 *   5. A correction reopens the signed note with a reason and history; the clinical text and the money do not change.
 *
 * Not covered here (UNVERIFIED, stated in matrix/K1.md): the live HTTP/guard layer, the patient-facing online request over the marketplace contract.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AppointmentStatus, RevenueStatus, UserRole } from "@prisma/client";
import type { JwtUser } from "./auth/jwt-user";
import { BookingSource } from "@prisma/client";
import { CashierShiftService } from "./billing/cashier-shift.service";
import { SplitPaymentService } from "./billing/split-payment.service";
import { postRevenue } from "./compliance/post-revenue";
import { moneyPosition } from "./dashboard/money-position";
import { DrugCatalogService } from "./clinical/drug-catalog.service";
import { RxSafetyCheckService } from "./clinical/rx-safety-check.service";
import { EncountersService } from "./encounters/encounters.service";
import { FrontDeskFlowService } from "./front-desk/front-desk-flow.service";
import { createPrismaClient } from "./prisma/create-prisma-client";
import type { PrismaService } from "./prisma/prisma.service";
import { RevenueShareService } from "./revenue-share/revenue-share.service";
import { buildThKit, buildThWorld, type ThKit, type ThWorld } from "./telehealth/th-test-kit";

process.env.JWT_SECRET ??= "integration-test-jwt-secret-0123456789abcdef";
process.env.APPOINTMENT_RESCHEDULE_GUARD = "on"; // K1: the schedule-change overlap guard is OFF by default and is switched on per environment
const prisma = createPrismaClient();
const svc = prisma as unknown as PrismaService;
const suffix = `${Date.now()}`.slice(-9);
const code = (c: string) => (e: { response?: { code?: string } }) => e.response?.code === c;
const MIN = 60_000;

describe("K1 Clinic day: capacity, queue, split collection, doctor share vs daily close, correction", () => {
  let w: ThWorld, kit: ThKit;
  let desk: JwtUser, owner: JwtUser, shifts: CashierShiftService, split: SplitPaymentService, share: RevenueShareService, flow: FrontDeskFlowService;
  const extraPatients: string[] = [];
  const mkPatient = async (tag: string) => {
    const p = await prisma.patient.create({ data: { tenantId: w.tenantId, mrn: `K1-${tag}-${suffix}`, firstNameEn: `Synthetic ${tag}`, lastNameEn: "Patient", gender: "UNKNOWN", phone: `+2010${tag.padStart(2, "0")}${suffix.slice(-6)}` } });
    extraPatients.push(p.id);
    return p.id;
  };
  const slot = (daysAhead: number, minute = 0) => new Date(new Date(Date.now() + daysAhead * 86_400_000).setUTCHours(9, minute, 0, 0));
  const book = (startsAt: Date, patientId: string, extra: Record<string, unknown> = {}) =>
    kit.appointments.create(w.tenantId, w.admin.jwt, { clinicId: w.clinicId, patientId, clinicianId: w.doctor.row.id, startsAt: startsAt.toISOString(), endsAt: new Date(startsAt.getTime() + 20 * MIN).toISOString(), feeAmount: 500, ...extra } as never);
  const countAt = (startsAt: Date) => prisma.appointment.count({ where: { tenantId: w.tenantId, clinicianId: w.doctor.row.id, startsAt, status: { not: AppointmentStatus.CANCELLED } } });

  before(async () => {
    await prisma.$connect();
    w = await buildThWorld(prisma, suffix);
    kit = buildThKit(prisma);
    const mkJwt = async (role: UserRole, tag: string, isOwner = false) => {
      const u = await prisma.user.create({ data: { tenantId: w.tenantId, email: `k1.${tag}.${suffix}@example.com`, passwordHash: "x", displayName: tag, role, isTenantOwner: isOwner } });
      return { userId: u.id, tenantId: w.tenantId, email: u.email, role, additionalRoles: [], isTenantOwner: isOwner } as unknown as JwtUser;
    };
    desk = await mkJwt(UserRole.RECEPTIONIST, "desk");
    owner = await mkJwt(UserRole.GROUP_ADMIN, "owner", true);
    shifts = new CashierShiftService(svc);
    split = new SplitPaymentService(svc);
    share = new RevenueShareService(svc);
    flow = new FrontDeskFlowService(svc);
  });
  after(async () => {
    await prisma.outboxEvent.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await prisma.auditLog.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await prisma.doctorStatement.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: w.tenantId } }).catch(() => undefined);
    await prisma.market.delete({ where: { id: w.marketId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("1. a walk-in, an online request and a schedule change compete for one slot: one wins, no appointment is lost", async () => {
    const contested = slot(2);
    const original = slot(3); // the appointment the schedule change tries to move into the contested slot
    const movedPatient = await mkPatient("11");
    const moving = await book(original, movedPatient);
    const walkIn = await mkPatient("12");
    const online = await mkPatient("13");
    const results = await Promise.allSettled([
      book(contested, walkIn, { bookingSource: BookingSource.WALK_IN }),
      kit.appointments.createForIntegration(w.tenantId, { clinicId: w.clinicId, patientId: online, clinicianId: w.doctor.row.id, startsAt: contested.toISOString(), endsAt: new Date(contested.getTime() + 20 * MIN).toISOString(), feeAmount: 500, bookingSource: BookingSource.KIOREX_MARKETPLACE } as never),
      kit.appointments.update(w.tenantId, moving.id, { startsAt: contested.toISOString(), endsAt: new Date(contested.getTime() + 20 * MIN).toISOString() } as never, w.admin.jwt),
    ]);
    const ok = results.filter((r) => r.status === "fulfilled").length;
    assert.equal(await countAt(contested), 1, `${await countAt(contested)} appointments hold one slot`);
    assert.equal(ok, 1, "exactly one of the three requests succeeds");
    for (const r of results) if (r.status === "rejected") assert.equal((r.reason as { status?: number }).status, 409, "the loser gets a conflict the desk can turn into alternatives");
    const stillThere = await prisma.appointment.findUniqueOrThrow({ where: { id: moving.id } });
    if (results[2]!.status === "rejected") assert.equal(stillThere.startsAt.getTime(), original.getTime(), "a refused move leaves the original appointment where it was");
    else assert.equal(await countAt(original), 0, "a successful move frees the original slot");
    // alternatives exist: the loser can take the next free slot
    const next = slot(2, 20);
    const losers = [walkIn, online, movedPatient].filter((_, i) => results[i]!.status === "rejected");
    if (losers.length) { const alt = await book(next, losers[0]!); assert.ok(alt.id); }
  });

  it("1b. the guard is a switch: refused with SLOT_CONFLICT when on, and (documented current behaviour) a silent double booking when off", async () => {
    const day = slot(5); const a = await book(day, await mkPatient("14")); const other = await book(slot(6), await mkPatient("15"));
    const move = { startsAt: day.toISOString(), endsAt: new Date(day.getTime() + 20 * MIN).toISOString() } as never;
    await assert.rejects(() => kit.appointments.update(w.tenantId, other.id, move, w.admin.jwt), (e: { status?: number; response?: { code?: string } }) => e.status === 409 && e.response?.code === "SLOT_CONFLICT");
    assert.equal((await prisma.appointment.findUniqueOrThrow({ where: { id: other.id } })).startsAt.getTime(), slot(6).getTime(), "a refused move changes nothing");
    await kit.appointments.update(w.tenantId, other.id, { startsAt: slot(7).toISOString(), endsAt: new Date(slot(7).getTime() + 20 * MIN).toISOString() } as never, w.admin.jwt); // a free slot is fine
    process.env.APPOINTMENT_RESCHEDULE_GUARD = "off";
    try { await kit.appointments.update(w.tenantId, other.id, move, w.admin.jwt); assert.equal(await countAt(day), 2, "guard off: the move double-books (the defect this guard closes)"); } finally { process.env.APPOINTMENT_RESCHEDULE_GUARD = "on"; }
    assert.ok(a.id);
  });

  it("2. the queue is preserved: distinct tickets, and a schedule change elsewhere does not renumber them", async () => {
    const base = Date.now() + 3_600_000;
    const ids: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const pid = await mkPatient(`2${i}`);
      ids.push((await prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId: pid, clinicianId: w.otherDoctor.row.id, startsAt: new Date(base + i * 30 * MIN), endsAt: new Date(base + (i * 30 + 20) * MIN), status: AppointmentStatus.CONFIRMED } })).id);
    }
    const checkIn = (id: string) => prisma.$transaction(async (tx) => { const patch = await flow.buildCheckInStatusPatch(tx, w.tenantId, w.clinicId, {}); await tx.appointment.update({ where: { id }, data: patch }); return patch.queueTicketNumber; });
    const first = await Promise.all(ids.slice(0, 3).map(checkIn));
    assert.equal(new Set(first).size, 3, "three simultaneous check-ins get three distinct tickets");
    const before = await prisma.appointment.findMany({ where: { id: { in: ids.slice(0, 3) } }, select: { id: true, queueTicketNumber: true } });
    // a schedule change of the fourth (not yet arrived) patient must not touch the queue
    await kit.appointments.update(w.tenantId, ids[3]!, { startsAt: new Date(base + 6 * 3_600_000).toISOString(), endsAt: new Date(base + 6 * 3_600_000 + 20 * MIN).toISOString() } as never, w.admin.jwt);
    const after = await prisma.appointment.findMany({ where: { id: { in: ids.slice(0, 3) } }, select: { id: true, queueTicketNumber: true } });
    assert.deepEqual(after.sort((a, b) => a.id.localeCompare(b.id)), before.sort((a, b) => a.id.localeCompare(b.id)), "tickets unchanged");
    const late = await checkIn(ids[3]!);
    assert.ok(!first.includes(late), "the late arrival takes the next free ticket, never a used one");
  });

  describe("3-5. collection, doctor share against the daily close, and a correction", () => {
    let clinicEncounters: { id: string; patientId: string; appointmentId: string }[] = [];
    let shiftId = "";
    const FEE = 500;
    const sumPosted = async () => Number((await prisma.revenueEntry.aggregate({ where: { tenantId: w.tenantId, status: RevenueStatus.POSTED }, _sum: { netAmount: true } }))._sum.netAmount ?? 0);

    before(async () => {
      await prisma.clinicianTelehealthSetting.deleteMany({ where: { tenantId: w.tenantId } }).catch(() => undefined);
      await share.createRule(w.tenantId, owner, { clinicianId: w.doctor.row.id, ruleType: "PERCENT", percent: 40 });
      const shift = await shifts.open(w.tenantId, desk, { clinicId: w.clinicId, openingFloat: 200 });
      shiftId = shift.id;
      for (const tag of ["31", "32"]) {
        const patientId = await mkPatient(tag);
        const apt = await prisma.appointment.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId, clinicianId: w.doctor.row.id, startsAt: new Date(Date.now() - 3_600_000), endsAt: new Date(Date.now() - 2_400_000), feeAmount: FEE, status: AppointmentStatus.COMPLETED } });
        const signedAt = new Date();
        const enc = await prisma.encounter.create({ data: { tenantId: w.tenantId, clinicId: w.clinicId, patientId, clinicianId: w.doctor.row.id, appointmentId: apt.id, visitType: "CONSULTATION", status: "FINALIZED", signedAt, finalizedAt: signedAt, subjective: "synthetic complaint", objective: "synthetic exam", assessment: "synthetic assessment", plan: "synthetic plan" } as never });
        await prisma.$transaction((tx) => postRevenue(tx, { tenantId: w.tenantId, clinicId: w.clinicId, patientId, encounterId: enc.id, appointmentId: apt.id, category: "VISIT_FEE", description: "Visit fee balance due", grossAmount: FEE, taxAmount: 0, netAmount: FEE, currency: "EGP", status: RevenueStatus.RECEIVABLE }));
        clinicEncounters.push({ id: enc.id, patientId, appointmentId: apt.id });
      }
    });

    it("3. a split collection (cash 300.50 + card 100.25) settles part of the balance to the cent; the rest stays outstanding; a replay posts nothing", async () => {
      const [e] = clinicEncounters;
      const body = { clinicId: w.clinicId, patientId: e!.patientId, target: { kind: "VISIT" as const, encounterId: e!.id }, allocations: [{ method: "CASH", amount: 300.5 }, { method: "CARD", amount: 100.25 }] as never };
      const first = await split.record(w.tenantId, desk, body, `k1-split-${suffix}`);
      const replay = await split.record(w.tenantId, desk, body, `k1-split-${suffix}`);
      assert.equal((replay as { idempotentReplay?: boolean }).idempotentReplay, true);
      assert.ok(first);
      const pays = await prisma.billingPayment.findMany({ where: { tenantId: w.tenantId, patientId: e!.patientId }, include: { allocations: true } });
      assert.equal(pays.length, 1, "the replay did not post a second payment");
      assert.equal(Math.round(Number(pays[0]!.totalAmount) * 100), 40075);
      const outstanding = await prisma.revenueEntry.aggregate({ where: { tenantId: w.tenantId, encounterId: e!.id, status: RevenueStatus.RECEIVABLE }, _sum: { netAmount: true } });
      assert.equal(Math.round(Number(outstanding._sum.netAmount ?? 0) * 100), 9925, "500 billed, 400.75 collected, 99.25 still outstanding");
      await assert.rejects(() => split.record(w.tenantId, desk, { ...body, allocations: [{ method: "CASH", amount: 99.26 }] as never }), code("VISIT_BALANCE_EXCEEDED"));
      // the second visit is paid in full by card
      const e2 = clinicEncounters[1]!;
      await split.record(w.tenantId, desk, { clinicId: w.clinicId, patientId: e2.patientId, target: { kind: "VISIT", encounterId: e2.id }, allocations: [{ method: "CARD", amount: FEE }] as never });
    });

    it("4. the doctor share is built on exactly the money the daily close counted", async () => {
      const posted = await sumPosted();
      assert.equal(Math.round(posted * 100), 90075, "posted revenue = 400.75 + 500.00");
      const rec = await share.reconciliation(w.tenantId, owner);
      assert.equal(rec.balanced, true, "every collected row is on a statement or listed as unattributed");
      assert.equal(rec.revenueNet, 900.75);
      assert.equal(rec.unattributedNet, 0, "all collected money is attributed to the doctor");
      const st = (await share.statements(w.tenantId, owner)).statements.find((s) => s.clinicianId === w.doctor.row.id)!;
      const t = st.totals as unknown as { collectedNet: number; doctorShare: number; clinicShare: number };
      assert.equal(t.collectedNet, 900.75, "the statement is built on the collected money");
      assert.equal(t.doctorShare, 360.3, "40% of 900.75");
      assert.equal(Math.round((t.doctorShare + t.clinicShare) * 100), 90075, "doctor share + clinic share = collected");
      // the owner view: billed, collected and outstanding come from the same ledger rows and add up
      const pos = await moneyPosition(svc, w.tenantId, { from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 86_400_000) });
      assert.deepEqual([pos.billed, pos.collected, pos.outstanding, pos.refunded], [1000, 900.75, 99.25, 0]);
      assert.equal(pos.balanced, true);
      // daily close: counted cash = float + cash collected; card = card collected; variance zero; and the drawer's money equals the posted revenue
      const closed = await shifts.close(w.tenantId, desk, shiftId, { countedCash: 200 + 300.5, countedCard: 100.25 + 500 });
      assert.equal(closed.cashVariance, 0); assert.equal(closed.cardVariance, 0); assert.equal(closed.needsReview, false);
      const drawer = Math.round(((closed.expectedCash ?? 0) - 200 + (closed.expectedCard ?? 0)) * 100);
      assert.equal(drawer, Math.round(posted * 100), "daily close money equals the posted revenue the doctor share was computed on");
    });

    it("5. a correction reopens the signed note with a reason and history; the clinical text and the money do not change", async () => {
      const e = clinicEncounters[0]!;
      const encounters = new EncountersService(
        svc, {} as never, {} as never, {} as never, new DrugCatalogService(svc), new RxSafetyCheckService(svc), kit.audit,
        { put: async () => undefined, deleteObject: async () => undefined } as never, {} as never,
        { shareAfterSignOff: async () => null } as never, { emitStatusChange: async () => undefined } as never, { enqueueProcessDocument: async () => undefined } as never,
      );
      const snapshot = async () => JSON.stringify((({ subjective, objective, assessment, plan }) => ({ subjective, objective, assessment, plan }))(await prisma.encounter.findUniqueOrThrow({ where: { id: e.id } })));
      const text0 = await snapshot(); const posted0 = await sumPosted();
      await assert.rejects(() => encounters.amend(w.tenantId, w.doctor.jwt, e.id, "x"), /reason is required/i);
      await encounters.amend(w.tenantId, w.doctor.jwt, e.id, "Wrong weight recorded, correcting the note");
      const row = await prisma.encounter.findUniqueOrThrow({ where: { id: e.id } });
      assert.equal(row.status, "AMENDED");
      const history = await prisma.encounterAmendment.findMany({ where: { encounterId: e.id } });
      assert.equal(history.length, 1); assert.match(history[0]!.reason, /Wrong weight/); assert.equal(history[0]!.amendedByUserId, w.doctor.row.id);
      assert.equal(await snapshot(), text0, "reopening does not rewrite the signed text");
      assert.equal(await sumPosted(), posted0, "reopening does not move money");
      await assert.rejects(() => encounters.amend(w.tenantId, w.doctor.jwt, e.id, "second reopen while already open"), /finalized/i);
    });
  });
});
