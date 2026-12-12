import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { inventoryCore } from "@kiorly/engines";
import { AppointmentStatus, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { AppointmentsService } from "../appointments/appointments.service";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { activePacksFor, FeatureFlagsService, requireFeature } from "../feature-flags/feature-flags-public";
import { PrismaService } from "../prisma/prisma.service";
import { assertAgencyManager, assertClinicalWriter, trimText } from "./wc-nurse-scope";

type Product = "NURSE" | "PHYSIO";
const F = {
  analytics: { NURSE: "nurse.analytics", PHYSIO: "clinic.physio_analytics" },
  inventory: { NURSE: "nurse.inventory", PHYSIO: "clinic.physio_inventory" },
  equipment: { PHYSIO: "clinic.physio_equipment" },
  checkin: { PHYSIO: "clinic.physio_self_checkin" },
} as const;
const day = (d: Date) => d.toISOString().slice(0, 10);

function checkinSecret() {
  const s = process.env.CHECKIN_TOKEN_SECRET?.trim() || process.env.JWT_SECRET?.trim();
  if (!s || s.length < 16) throw new ConflictException({ code: "CHECKIN_NOT_CONFIGURED", message: "Self check-in is not configured" });
  return `checkin:${s}`;
}
/** S23 — a signed, appointment-bound check-in token (no patient data in it); valid for the appointment's day only. */
export function checkinToken(appointmentId: string, dayIso: string) {
  const sig = createHmac("sha256", checkinSecret()).update(`${appointmentId}|${dayIso}`).digest("base64url").slice(0, 32);
  return `${Buffer.from(`${appointmentId}|${dayIso}`).toString("base64url")}.${sig}`;
}
export function readCheckinToken(token: string): { appointmentId: string; day: string } | null {
  const [body, sig] = String(token ?? "").split(".");
  if (!body || !sig) return null;
  const raw = Buffer.from(body, "base64url").toString("utf8");
  const [appointmentId, d] = raw.split("|");
  if (!appointmentId || !d) return null;
  const expect = createHmac("sha256", checkinSecret()).update(`${appointmentId}|${d}`).digest("base64url").slice(0, 32);
  const a = Buffer.from(sig), b = Buffer.from(expect);
  return a.length === b.length && timingSafeEqual(a, b) ? { appointmentId, day: d } : null;
}

/**
 * Nurse and Physio side of shared rows S09 (operational dashboard, no patient data), S10 (consumables inventory on the engines ledger: FEFO, expired and
 * quarantined lots never consumed, reorder list), S11 (physiotherapy equipment register, service due list, downtime), S23 (physiotherapy self check-in by a
 * signed appointment QR). Each behind its org-scoped flag; general clinics get 403 and see no change.
 */
@Injectable()
export class WcOpsRowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly appointments?: AppointmentsService,
    @Optional() private readonly flags?: FeatureFlagsService,
  ) {}

  private async product(tenantId: string): Promise<Product> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true } });
    if (t?.edition === "NURSE") return "NURSE";
    if ((await activePacksFor(this.prisma, tenantId)).includes("pack_physio")) return "PHYSIO";
    throw new ForbiddenException({ code: "VERTICAL_SCOPE_REQUIRED", message: "This is a Nurse edition or physiotherapy pack feature" });
  }
  private async gate(tenantId: string, keys: Partial<Record<Product, string>>) {
    const p = await this.product(tenantId);
    const key = keys[p];
    if (!key) throw new ForbiddenException({ code: "VERTICAL_SCOPE_REQUIRED", message: "Not available for this organisation" });
    if (this.flags) await requireFeature(this.flags, tenantId, key);
    return p;
  }

  // ---------------------------------------------------------------- S09 analytics
  /** Operational dashboard for a window (at most 92 days): visits by outcome, rates and per clinician; no patient names, notes or amounts per patient. */
  async analytics(tenantId: string, user: JwtUser, q: { from: string; to: string }) {
    const product = await this.gate(tenantId, F.analytics);
    assertAgencyManager(user, "see the dashboard");
    const from = new Date(q.from), to = new Date(q.to);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 92 * 86_400_000) throw new BadRequestException("from and to must be a window of at most 92 days");
    const appts = await this.prisma.appointment.findMany({ where: { tenantId, startsAt: { gte: from, lt: to } }, select: { status: true, clinicianId: true } });
    const by = (s: string) => appts.filter((a) => a.status === s).length;
    const total = appts.length;
    const rate = (n: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);
    const per = new Map<string, { visits: number; completed: number; noShow: number }>();
    for (const a of appts) {
      const r = per.get(a.clinicianId) ?? { visits: 0, completed: 0, noShow: 0 };
      r.visits++;
      if (a.status === AppointmentStatus.COMPLETED) r.completed++;
      if (a.status === AppointmentStatus.NO_SHOW) r.noShow++;
      per.set(a.clinicianId, r);
    }
    const names = await this.prisma.user.findMany({ where: { id: { in: [...per.keys()] } }, select: { id: true, displayName: true } });
    const extra =
      product === "NURSE"
        ? { incidents: await this.prisma.clinicalIncident.count({ where: { tenantId, category: { not: null }, createdAt: { gte: from, lt: to } } }), verifiedVisits: await this.prisma.visitVerification.count({ where: { tenantId, status: "CONFIRMED", confirmedAt: { gte: from, lt: to } } }) }
        : { sessionsRecorded: await this.prisma.physioProgressNote.count({ where: { tenantId, createdAt: { gte: from, lt: to } } }), dischargedPlans: await this.prisma.physioTreatmentPlan.count({ where: { tenantId, dischargedAt: { gte: from, lt: to } } }), groupSeatsAttended: await this.prisma.groupSessionSeat.count({ where: { tenantId, status: "ATTENDED", updatedAt: { gte: from, lt: to } } }) };
    return {
      product,
      window: { from: from.toISOString(), to: to.toISOString() },
      visits: { total, completed: by(AppointmentStatus.COMPLETED), cancelled: by(AppointmentStatus.CANCELLED), noShow: by(AppointmentStatus.NO_SHOW), completionRatePct: rate(by(AppointmentStatus.COMPLETED)), noShowRatePct: rate(by(AppointmentStatus.NO_SHOW)) },
      byClinician: [...per.entries()].map(([id, r]) => ({ clinicianId: id, name: names.find((n) => n.id === id)?.displayName ?? null, ...r })).sort((a, b) => b.visits - a.visits),
      ...extra,
    };
  }

  // ---------------------------------------------------------------- S10 inventory (engines ledger)
  /** Rebuild the engines inventory from the stored ledger (lots with their current on-hand), under a per-organisation lock, run one operation, persist its movements. */
  private async withInventory<T>(tenantId: string, op: (inv: inventoryCore.Inventory, tx: Prisma.TransactionClient) => Promise<T> | T) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`inv:${tenantId}`}))`;
      const inv = new inventoryCore.Inventory();
      const items = await tx.stockItem.findMany({ where: { tenantId } });
      for (const i of items) inv.defineItem({ sku: i.sku, orgRef: tenantId, name: i.name, unit: i.unit, tracksLots: i.tracksLots, tracksExpiry: i.tracksExpiry, min: i.min, max: i.max });
      const lots = await tx.stockLot.findMany({ where: { tenantId } });
      const sums = await tx.stockMovement.groupBy({ by: ["lotId"], where: { tenantId }, _sum: { qty: true } });
      for (const l of lots) {
        const qty = sums.find((x) => x.lotId === l.id)?._sum.qty ?? 0;
        if (qty <= 0) continue;
        inv.receive({ orgRef: tenantId, sku: l.sku, locationRef: l.locationRef, qty, lotNo: l.lotNo ?? undefined, expiresOn: l.expiresOn ?? undefined, at: l.createdAt.toISOString(), byRef: "snapshot", idempotencyKey: `snap:${l.id}`, lotId: l.id });
        if (l.state !== "AVAILABLE") inv.setLotState(tenantId, l.id, l.state as inventoryCore.LotState);
      }
      const before = inv.movements(tenantId).length;
      let out: T;
      try {
        out = await op(inv, tx);
      } catch (e) {
        if (e instanceof inventoryCore.InventoryError) throw new ConflictException({ code: e.code, message: e.message });
        throw e;
      }
      const seq0 = (await tx.stockMovement.aggregate({ where: { tenantId }, _max: { seq: true } }))._max.seq ?? 0;
      const fresh = inv.movements(tenantId).slice(before);
      for (const [k, m] of fresh.entries()) {
        await tx.stockMovement.create({ data: { tenantId, seq: seq0 + k + 1, lotId: m.lotId, sku: m.sku, locationRef: m.locationRef, kind: m.kind, qty: m.kind === "RECEIVE" || m.kind === "TRANSFER_IN" || (m.kind === "ADJUST" && m.qty > 0) ? Math.abs(m.qty) : -Math.abs(m.qty), at: new Date(m.at), byRef: m.byRef, reason: m.reason ?? null, procedureRef: m.procedureRef ?? null, idempotencyKey: m.idempotencyKey } });
      }
      return out;
    });
  }

  async inventoryDefine(tenantId: string, user: JwtUser, b: { sku: string; name: string; unit: string; min: number; max: number; tracksExpiry?: boolean }) {
    await this.gate(tenantId, F.inventory);
    assertAgencyManager(user, "manage stock items");
    const sku = trimText(b.sku, 40), name = trimText(b.name, 120), unit = trimText(b.unit, 20);
    if (!/^[A-Za-z0-9._-]{1,40}$/.test(sku) || !name || !unit) throw new BadRequestException("sku (letters, digits, . _ -), name and unit are required");
    if (!Number.isInteger(b.min) || !Number.isInteger(b.max) || b.min < 0 || b.max < b.min) throw new BadRequestException("0 <= min <= max");
    return this.prisma.stockItem.upsert({ where: { tenantId_sku: { tenantId, sku } }, create: { tenantId, sku, name, unit, min: b.min, max: b.max, tracksExpiry: b.tracksExpiry ?? true }, update: { name, unit, min: b.min, max: b.max } });
  }

  async inventoryReceive(tenantId: string, user: JwtUser, b: { sku: string; qty: number; lotNo?: string; expiresOn?: string; locationRef?: string; idempotencyKey: string }) {
    await this.gate(tenantId, F.inventory);
    assertClinicalWriter(user);
    if (!Number.isInteger(b.qty) || b.qty <= 0) throw new BadRequestException("qty must be a positive whole number");
    const dupe = await this.prisma.stockMovement.findFirst({ where: { tenantId, idempotencyKey: b.idempotencyKey, kind: "RECEIVE" } });
    if (dupe) return { lotId: dupe.lotId, replayed: true };
    const lotId = `lot_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const location = trimText(b.locationRef, 40) || "MAIN";
    await this.withInventory(tenantId, async (inv, tx) => {
      inv.receive({ orgRef: tenantId, sku: b.sku, locationRef: location, qty: b.qty, lotNo: trimText(b.lotNo, 40) || undefined, expiresOn: b.expiresOn, at: new Date().toISOString(), byRef: user.userId, idempotencyKey: b.idempotencyKey, lotId });
      await tx.stockLot.create({ data: { id: lotId, tenantId, sku: b.sku, locationRef: location, lotNo: trimText(b.lotNo, 40) || null, expiresOn: b.expiresOn ?? null } });
    });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: "inventory.received", resource: "StockLot", resourceId: lotId, metadata: { sku: b.sku, qty: b.qty } });
    return { lotId, replayed: false };
  }

  /** Use stock on a visit: first-expiry-first-out; an expired or quarantined lot is never used; a shortage refuses everything. Idempotent on the key. */
  async inventoryConsume(tenantId: string, user: JwtUser, b: { sku: string; qty: number; appointmentId?: string; locationRef?: string; idempotencyKey: string }) {
    await this.gate(tenantId, F.inventory);
    assertClinicalWriter(user);
    if (!Number.isInteger(b.qty) || b.qty <= 0) throw new BadRequestException("qty must be a positive whole number");
    // the engine stores one movement per lot as `${key}:${n}`; match exactly that shape (a key that merely starts the same is a different request)
    const own = new RegExp(`^${b.idempotencyKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(:\\d+)?$`);
    const prior = (await this.prisma.stockMovement.findMany({ where: { tenantId, kind: "CONSUME", idempotencyKey: { startsWith: b.idempotencyKey } } })).filter((m) => own.test(m.idempotencyKey));
    if (prior.length) return { lots: prior.map((m) => ({ lotId: m.lotId, qty: -m.qty })), replayed: true };
    const tz = (await this.prisma.clinic.findFirst({ where: { tenantId }, select: { timezone: true } }))?.timezone ?? "Africa/Cairo";
    const today = DateTime.now().setZone(tz).toISODate()!;
    const moves = await this.withInventory(tenantId, (inv) => inv.consume({ orgRef: tenantId, sku: b.sku, locationRef: trimText(b.locationRef, 40) || "MAIN", qty: b.qty, on: today, at: new Date().toISOString(), byRef: user.userId, idempotencyKey: b.idempotencyKey, procedureRef: b.appointmentId }));
    return { lots: moves.map((m) => ({ lotId: m.lotId, qty: Math.abs(m.qty) })), replayed: false };
  }

  async inventoryStatus(tenantId: string) {
    await this.gate(tenantId, F.inventory);
    const tz = (await this.prisma.clinic.findFirst({ where: { tenantId }, select: { timezone: true } }))?.timezone ?? "Africa/Cairo";
    const today = DateTime.now().setZone(tz).toISODate()!;
    const items = await this.prisma.stockItem.findMany({ where: { tenantId }, orderBy: { name: "asc" } });
    // read-only: the snapshot transaction persists nothing (no operation)
    return this.withInventory(tenantId, (inv) => ({
      items: items.map((i) => ({ sku: i.sku, name: i.name, unit: i.unit, min: i.min, max: i.max, onHand: inv.onHand(tenantId, i.sku) })),
      reorder: inv.reorderSuggestions(tenantId, today),
      nearExpiry: inv.nearExpiry(tenantId, today, 30),
    }));
  }

  // ---------------------------------------------------------------- S11 equipment (physiotherapy)
  async equipmentAdd(tenantId: string, user: JwtUser, b: { name: string; kind: string; serialNo?: string; serviceIntervalDays?: number; nextServiceOn?: string }) {
    await this.gate(tenantId, F.equipment);
    assertAgencyManager(user, "manage equipment");
    const name = trimText(b.name, 120), kind = trimText(b.kind, 60);
    if (!name || !kind) throw new BadRequestException("name and kind are required");
    if (b.serviceIntervalDays != null && (!Number.isInteger(b.serviceIntervalDays) || b.serviceIntervalDays < 7 || b.serviceIntervalDays > 1095)) throw new BadRequestException("serviceIntervalDays must be 7-1095");
    return this.prisma.equipment.create({ data: { tenantId, name, kind, serialNo: trimText(b.serialNo, 60) || null, serviceIntervalDays: b.serviceIntervalDays ?? null, nextServiceOn: b.nextServiceOn ? new Date(b.nextServiceOn) : null } });
  }

  /** SERVICE (next due date moves by the interval), DOWN (out of use from now), UP (back in use); every event logged. */
  async equipmentEvent(tenantId: string, user: JwtUser, id: string, b: { kind: "SERVICE" | "DOWN" | "UP"; note?: string }) {
    await this.gate(tenantId, F.equipment);
    assertClinicalWriter(user);
    const e = await this.prisma.equipment.findFirst({ where: { id, tenantId } });
    if (!e) throw new NotFoundException("Equipment not found");
    if (e.status === "RETIRED") throw new ConflictException({ code: "EQUIPMENT_RETIRED", message: "Retired equipment" });
    if (b.kind === "DOWN" && e.status === "DOWN") throw new ConflictException({ code: "ALREADY_DOWN", message: "Already out of use" });
    if (b.kind === "UP" && e.status !== "DOWN") throw new ConflictException({ code: "NOT_DOWN", message: "It is in use" });
    if (b.kind === "DOWN" && !trimText(b.note, 300)) throw new BadRequestException({ code: "REASON_REQUIRED", message: "Say why it is out of use" });
    const now = new Date();
    const log = [...((e.logJson as unknown[]) ?? []), { kind: b.kind, at: now.toISOString(), byId: user.userId, note: trimText(b.note, 300) || undefined }];
    const data: Prisma.EquipmentUpdateInput = { logJson: log as Prisma.InputJsonValue };
    if (b.kind === "SERVICE") data.nextServiceOn = e.serviceIntervalDays ? new Date(now.getTime() + e.serviceIntervalDays * 86_400_000) : null;
    if (b.kind === "DOWN") Object.assign(data, { status: "DOWN", downSince: now });
    if (b.kind === "UP") Object.assign(data, { status: "IN_SERVICE", downSince: null });
    const row = await this.prisma.equipment.update({ where: { id }, data });
    await this.audit.recordEvent({ tenantId, actorId: user.userId, clinicId: null, action: `equipment.${b.kind.toLowerCase()}`, resource: "Equipment", resourceId: id });
    return row;
  }

  async equipmentList(tenantId: string, on = new Date()) {
    await this.gate(tenantId, F.equipment);
    const rows = await this.prisma.equipment.findMany({ where: { tenantId, status: { not: "RETIRED" } }, orderBy: { name: "asc" } });
    const soon = new Date(on.getTime() + 14 * 86_400_000);
    return { items: rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, status: r.status, downSince: r.downSince?.toISOString() ?? null, nextServiceOn: r.nextServiceOn ? day(r.nextServiceOn) : null, serviceDue: r.nextServiceOn ? r.nextServiceOn <= soon : false, serviceOverdue: r.nextServiceOn ? r.nextServiceOn < on : false })) };
  }

  // ---------------------------------------------------------------- S23 self check-in (physiotherapy)
  /** The QR the front desk shows or sends for a physiotherapy appointment (works on the appointment's day only). */
  async checkinLink(tenantId: string, appointmentId: string) {
    await this.gate(tenantId, F.checkin);
    const a = await this.prisma.appointment.findFirst({ where: { id: appointmentId, tenantId }, select: { id: true, startsAt: true, clinicId: true } });
    if (!a) throw new NotFoundException("Appointment not found");
    const tz = (await this.prisma.clinic.findUnique({ where: { id: a.clinicId }, select: { timezone: true } }))?.timezone ?? "Africa/Cairo";
    const d = DateTime.fromJSDate(a.startsAt, { zone: tz }).toISODate()!;
    return { path: `/checkin/${checkinToken(a.id, d)}`, validOn: d };
  }

  /** The patient scans the QR on arrival: checked in once, on the day, from 2 hours before to 30 minutes after the start (idempotent). */
  async selfCheckin(token: string, now = new Date()) {
    const t = readCheckinToken(token);
    if (!t) throw new NotFoundException("Invalid check-in code");
    const a = await this.prisma.appointment.findUnique({ where: { id: t.appointmentId }, select: { id: true, tenantId: true, startsAt: true, status: true, clinicId: true } });
    if (!a) throw new NotFoundException("Invalid check-in code");
    await this.gate(a.tenantId, F.checkin);
    if (a.status === AppointmentStatus.CHECKED_IN) return { status: "CHECKED_IN", replayed: true };
    if (a.status !== AppointmentStatus.SCHEDULED && a.status !== AppointmentStatus.CONFIRMED) throw new ConflictException({ code: "NOT_CHECKABLE", message: "This appointment cannot be checked in" });
    const delta = now.getTime() - a.startsAt.getTime();
    if (delta < -2 * 3_600_000 || delta > 30 * 60_000) throw new ConflictException({ code: "OUTSIDE_CHECKIN_WINDOW", message: "Check in from 2 hours before to 30 minutes after your time" });
    if (!this.appointments) throw new ConflictException({ code: "CHECKIN_UNAVAILABLE", message: "Check-in is not available" });
    await this.appointments.updateStatus(a.tenantId, a.id, AppointmentStatus.CHECKED_IN);
    await this.audit.recordEvent({ tenantId: a.tenantId, actorId: null, clinicId: a.clinicId, action: "appointment.self_checkin", resource: "Appointment", resourceId: a.id });
    return { status: "CHECKED_IN", replayed: false };
  }
}
