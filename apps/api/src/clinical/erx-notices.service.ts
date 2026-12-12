import { Injectable, Logger } from "@nestjs/common";
import type { Prisma, PrismaClient } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { rxPrescriptionId } from "./rx-lifecycle-events";

/**
 * eRx notices for the prescribing doctor (founder request 30 Nov 2026): the issued prescription was cancelled or replaced by someone else, or the patient chose or changed
 * the pharmacy. In-app, closed kinds, ids and a pharmacy business name only (no patient data, no drug text). Off unless ERX_DOCTOR_NOTICES is on, so the live Clinic does nothing new.
 * The patient is told by Kiorly (patient app, push, e-mail, WhatsApp through its consent gate); the Clinic does not message the patient about these, so nobody gets two.
 */
export const ERX_NOTICE_KINDS = ["RX_CANCELLED", "RX_SUPERSEDED", "RX_PHARMACY_CHOSEN", "RX_PHARMACY_CHANGED", "RX_CLARIFICATION_REQUESTED"] as const;
export type ErxNoticeKind = (typeof ERX_NOTICE_KINDS)[number];
export const erxDoctorNoticesEnabled = (env: NodeJS.ProcessEnv = process.env): boolean => ["1", "true", "on"].includes((env.ERX_DOCTOR_NOTICES ?? "").trim().toLowerCase());

type Db = PrismaClient | Prisma.TransactionClient;
export interface NoticeInput { tenantId: string; clinicId: string; encounterId: string; version?: number | null; kind: ErxNoticeKind; recipientUserId: string; actorUserId?: string | null; pharmacyName?: string | null; dedupeKey: string }

/**
 * Writes one notice. No-op while the flag is off, and when the actor is the recipient (nobody needs telling about their own action). Never throws into the caller, so a failed
 * notice can never fail a cancel or an amend. A plain function so the services that already exist need no new constructor argument.
 */
export async function writeErxNotice(db: Db, i: NoticeInput, log: Pick<Logger, "warn"> = new Logger("ErxNotice")): Promise<boolean> {
  if (!erxDoctorNoticesEnabled()) return false;
  if (i.actorUserId && i.actorUserId === i.recipientUserId) return false;
  try {
    await db.erxNotice.create({
      data: {
        tenantId: i.tenantId, clinicId: i.clinicId, encounterId: i.encounterId, rxId: rxPrescriptionId(i.encounterId, i.version ?? 1), version: i.version ?? null, kind: i.kind,
        recipientUserId: i.recipientUserId, actorUserId: i.actorUserId ?? null, pharmacyName: i.pharmacyName?.slice(0, 120) ?? null, dedupeKey: i.dedupeKey.slice(0, 200),
      },
    });
    return true;
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") return false; // the same event twice is one notice
    log.warn(`eRx notice not written: ${e instanceof Error ? e.message.slice(0, 80) : "error"}`);
    return false;
  }
}

@Injectable()
export class ErxNoticeService {
  private readonly log = new Logger(ErxNoticeService.name);
  constructor(private readonly prisma: PrismaService) {}

  /** Writes one notice (see `writeErxNotice`). */
  notify(i: NoticeInput, db: Db = this.prisma): Promise<boolean> { return writeErxNotice(db, i, this.log); }

  list(tenantId: string, userId: string, o: { unreadOnly?: boolean; limit?: number } = {}) {
    return this.prisma.erxNotice.findMany({
      where: { tenantId, recipientUserId: userId, ...(o.unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: "desc" }, take: Math.min(Math.max(o.limit ?? 30, 1), 100),
      select: { id: true, encounterId: true, rxId: true, version: true, kind: true, pharmacyName: true, createdAt: true, readAt: true },
    });
  }

  async unreadCount(tenantId: string, userId: string): Promise<number> {
    return this.prisma.erxNotice.count({ where: { tenantId, recipientUserId: userId, readAt: null } });
  }

  async markRead(tenantId: string, userId: string, id: string): Promise<{ updated: number }> {
    const r = await this.prisma.erxNotice.updateMany({ where: { id, tenantId, recipientUserId: userId, readAt: null }, data: { readAt: new Date() } });
    return { updated: r.count };
  }

  /**
   * Inbound from Kiorly (machine API, signed): `PrescriptionPharmacyChosen` (contracts 1.23.0). Resolved to the encounter and its prescriber; an unknown prescription
   * or a clinic mismatch is acknowledged and ignored (a retry cannot help). Idempotent per event id.
   */
  async handleInbound(body: { type?: string; eventId?: string; data?: Record<string, unknown> }): Promise<{ outcome: "APPLIED" | "DUPLICATE" | "IGNORED" | "DISABLED" }> {
    if (!erxDoctorNoticesEnabled()) return { outcome: "DISABLED" };
    if (body?.type !== "PrescriptionPharmacyChosen") return { outcome: "IGNORED" };
    const d = body.data ?? {};
    const rxId = typeof d.prescriptionId === "string" ? d.prescriptionId : "";
    const clinicId = typeof d.clinicId === "string" ? d.clinicId : "";
    const m = /^(.+?)(?::v(\d+))?$/.exec(rxId);
    if (!m || !clinicId) return { outcome: "IGNORED" };
    const encounterId = m[1]!;
    const version = m[2] ? Number(m[2]) : 1;
    const enc = await this.prisma.encounter.findFirst({ where: { id: encounterId, clinicId }, select: { tenantId: true, clinicId: true, clinicianId: true } });
    if (!enc) return { outcome: "IGNORED" };
    const kind: ErxNoticeKind = d.choiceKind === "CHANGED" ? "RX_PHARMACY_CHANGED" : "RX_PHARMACY_CHOSEN";
    const dedupeKey = `kx:${typeof body.eventId === "string" ? body.eventId : `${rxId}:${kind}:${String(d.chosenAt ?? "")}`}`;
    const wrote = await this.notify({ tenantId: enc.tenantId, clinicId: enc.clinicId, encounterId, version, kind, recipientUserId: enc.clinicianId, pharmacyName: typeof d.pharmacyName === "string" ? d.pharmacyName : null, dedupeKey });
    return { outcome: wrote ? "APPLIED" : "DUPLICATE" };
  }
}
