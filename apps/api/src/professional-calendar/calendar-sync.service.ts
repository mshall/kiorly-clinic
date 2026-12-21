import { CONTROL_PLANE_PRODUCT_KEY_HEADER } from "@kiorly/contracts";
import { randomUUID } from "node:crypto";
import { ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { AppointmentStatus } from "@prisma/client";
import { signControlPlaneRequest } from "../feature-flags/kiorly-flag-snapshot";
import { PrismaService } from "../prisma/prisma.service";

const TICK_MS = 60_000;
const OVERLAP_MS = 60_000;
const PAGE = 200;
const DEFAULT_MINUTES = 30;
const BASE = "/api/v1/professional/product";

/**
 * Off unless every value is set. KIORLY_PRO_CALENDAR_ORGS lists the organisations (tenant ids) that take part; there is no "all".
 */
export function calendarSyncConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.KIORLY_PRO_CALENDAR_URL?.trim().replace(/\/+$/, "");
  const productKey = env.KIORLY_PRO_CALENDAR_PRODUCT_KEY?.trim();
  const secret = env.KIORLY_PRO_CALENDAR_SECRET?.trim();
  const orgs = (env.KIORLY_PRO_CALENDAR_ORGS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return url && productKey && secret && orgs.length ? { url, productKey, secret, orgs } : null;
}

export type CalendarHttp = (url: string, init: { headers: Record<string, string>; body: string }) => Promise<{ status: number; code?: string }>;

export const fetchHttp: CalendarHttp = async (url, init) => {
  const res = await fetch(url, { method: "POST", headers: init.headers, body: init.body, signal: AbortSignal.timeout(8000) });
  const body = (await res.json().catch(() => null)) as { code?: unknown } | null;
  return { status: res.status, ...(typeof body?.code === "string" ? { code: body.code } : {}) };
};

type Row = { id: string; tenantId: string; clinicianId: string; startsAt: Date; endsAt: Date | null; status: AppointmentStatus; updatedAt: Date };

/**
 * Tells the practitioner's Kiorly calendar when the Clinic has booked, moved or cancelled them, so that other organisations see them as busy.
 * Booking and rescheduling (appointments, recurring series, waitlist autofill, the public reschedule page, home-visit assignment) ask first (reserve): a clinician who is busy elsewhere is refused, unless the user
 * overrides the overlap. If Kiorly is unreachable the booking goes ahead and is reported later. Marketplace bookings are held by Kiorly before
 * they reach the Clinic; imports are only reported after the fact, where Kiorly flags a collision. Only ids and times leave the Clinic.
 * The watermark is in memory: a restart sends every current and future appointment again, which is safe (same reference, same row).
 * A hard delete from the appointments screen is passed in through removed(); one pending at a restart, or made by an import rollback, is not
 * sent and its time stays busy until operations cancels it.
 */
@Injectable()
export class CalendarSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("CalendarSync");
  config = calendarSyncConfig();
  http: CalendarHttp = fetchHttp;
  private watermark: Date | null = null;
  private sent = new Map<string, number>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private deleted = new Map<string, string>();
  private resync = new Set<string>();

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (!this.config || process.env.NODE_ENV === "test") return;
    this.timer = setInterval(() => { void this.tick().catch((e) => this.log.warn(e instanceof Error ? e.message : String(e))); }, TICK_MS);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  enabled(tenantId: string): boolean {
    return !!this.config?.orgs.includes(tenantId);
  }

  /** Hold the clinician's time before writing the appointment. Only "busy elsewhere" refuses; an unlinked clinician or an outage does not. */
  async reserve(a: { tenantId: string; id: string; clinicianId: string; startsAt: Date; endsAt: Date | null }): Promise<void> {
    if (!this.enabled(a.tenantId)) return;
    const res = await this.send("/holds", this.booking(a));
    if (res.status === 409 && res.code === "PRACTITIONER_NOT_AVAILABLE") {
      throw new ConflictException({ code: "CLINICIAN_BUSY_ELSEWHERE", message: "This clinician is already committed elsewhere at that time." });
    }
    // whatever happens next, send the appointment as it ends up: a write that fails after the hold must not leave the new time held
    this.sent.delete(a.id);
    this.resync.add(a.id);
  }

  private booking(a: { tenantId: string; id: string; clinicianId: string; startsAt: Date; endsAt: Date | null }) {
    return {
      orgRef: a.tenantId,
      reference: a.id,
      source: "CLINIC",
      practitionerRef: a.clinicianId,
      category: "APPOINTMENT",
      startsAt: a.startsAt.toISOString(),
      endsAt: (a.endsAt && a.endsAt > a.startsAt ? a.endsAt : new Date(a.startsAt.getTime() + DEFAULT_MINUTES * 60_000)).toISOString(),
    };
  }

  /** A hard-deleted appointment leaves no row to read, so the Clinic says so here; sent on the next pass. */
  removed(tenantId: string, id: string) {
    if (this.config?.orgs.includes(tenantId)) this.deleted.set(id, tenantId);
  }

  /** One pass. Stops at the first failure that a retry can fix and keeps the watermark, so nothing is skipped. */
  async tick(now: Date = new Date()): Promise<{ sent: number; complete: boolean }> {
    if (!this.config || this.running) return { sent: 0, complete: false };
    this.running = true;
    let sent = 0;
    try {
      for (const [id, tenantId] of this.deleted) {
        if (!this.settled(await this.post("/holds/cancel", { orgRef: tenantId, reference: id, source: "CLINIC" }), id)) return { sent, complete: false };
        this.deleted.delete(id);
        this.sent.delete(id);
        sent += 1;
      }
      let after: { updatedAt: Date; id: string } = { updatedAt: new Date(this.watermark ? this.watermark.getTime() - OVERLAP_MS : 0), id: "" };
      for (;;) {
        const rows: Row[] = await this.prisma.appointment.findMany({
          where: {
            tenantId: { in: this.config.orgs },
            startsAt: { gte: new Date(now.getTime() - 86_400_000) },
            OR: [{ updatedAt: { gt: after.updatedAt } }, { updatedAt: after.updatedAt, id: { gt: after.id } }],
          },
          orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
          take: PAGE,
          select: { id: true, tenantId: true, clinicianId: true, startsAt: true, endsAt: true, status: true, updatedAt: true },
        });
        for (const row of rows) {
          if (this.sent.get(row.id) === row.updatedAt.getTime()) continue;
          if (!(await this.push(row))) return { sent, complete: false };
          this.sent.set(row.id, row.updatedAt.getTime());
          sent += 1;
        }
        const last = rows[rows.length - 1];
        if (last) after = last;
        if (rows.length < PAGE) break;
      }
      // rows reserved but untouched by the write (it failed): the watermark would never pick them up again
      for (const id of this.resync) {
        if (!this.sent.has(id)) {
          const row: Row | undefined = (await this.prisma.appointment.findMany({ where: { id }, select: { id: true, tenantId: true, clinicianId: true, startsAt: true, endsAt: true, status: true, updatedAt: true } }))[0];
          // no row: the create failed, and the hold expires by itself
          if (row && !(await this.push(row))) return { sent, complete: false };
        }
        this.resync.delete(id);
      }
      this.watermark = now;
      for (const [id, at] of this.sent) if (at < now.getTime() - OVERLAP_MS) this.sent.delete(id);
      return { sent, complete: true };
    } finally {
      this.running = false;
    }
  }

  /** False means "try again later". */
  private async push(a: Row): Promise<boolean> {
    const ref = { orgRef: a.tenantId, reference: a.id, source: "CLINIC" };
    if (a.status === AppointmentStatus.CANCELLED || a.status === AppointmentStatus.NO_SHOW) return this.settled(await this.post("/holds/cancel", ref), a.id);
    const status = await this.post("/records", this.booking(a));
    // 404: this clinician is not linked to a professional identity. If the appointment was moved from one who is, free their time.
    if (status === 404) return this.settled(await this.post("/holds/cancel", ref), a.id);
    return this.settled(status, a.id);
  }

  private settled(status: number, id: string) {
    if (status >= 200 && status < 300) return true;
    // Refused for this row only (bad data): retrying cannot help, and it must not hold back the others.
    if (status === 400 || status === 409 || status === 422) {
      this.log.warn(`appointment ${id} was refused (${status})`);
      return true;
    }
    return false;
  }

  private async post(path: string, body: Record<string, string>): Promise<number> {
    return (await this.send(path, body)).status;
  }

  private send(path: string, body: Record<string, string>): Promise<{ status: number; code?: string }> {
    return sendSigned(this.config!, this.http, path, body);
  }
}

/** One signed call to the platform's product routes. Status 0 = unreachable. */
export async function sendSigned(config: { url: string; productKey: string; secret: string }, http: CalendarHttp, path: string, body: object): Promise<{ status: number; code?: string }> {
  const raw = JSON.stringify(body);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = signControlPlaneRequest({ secret: config.secret, timestamp, nonce, method: "POST", path: `${BASE}${path}`, body: Buffer.from(raw) });
  try {
    return await http(`${config.url}${BASE}${path}`, {
      headers: { "Content-Type": "application/json", [CONTROL_PLANE_PRODUCT_KEY_HEADER]: config.productKey, "X-Kiorly-Timestamp": timestamp, "X-Kiorly-Nonce": nonce, "X-Kiorly-Signature": signature },
      body: raw,
    });
  } catch {
    return { status: 0 };
  }
}
