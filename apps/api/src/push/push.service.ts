import { opsContactAddress } from "../config/host-config";
import { DevInboxRecorder } from "../messaging/dev-inbox.recorder";
import { isMock } from "../common/provider-mode";
import { BadRequestException, Injectable, Logger, Optional } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { CommsHubService } from "../comms-hub/comms-hub.service";
import { requestForWebPush } from "../comms-hub/comms-hub.mapping.contract";
import type { UpsertPushSubscriptionDto } from "./dto/upsert-push-subscription.dto";

@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly comms?: CommsHubService,
  ) {}

  async upsert(tenantId: string, userId: string, dto: UpsertPushSubscriptionDto) {
    const p256dh = String(dto.keys?.p256dh ?? "").trim();
    const auth = String(dto.keys?.auth ?? "").trim();
    if (!p256dh || !auth) {
      throw new BadRequestException("keys.p256dh and keys.auth are required");
    }
    const row = await this.prisma.pushSubscription.upsert({
      where: { userId_endpoint: { userId, endpoint: dto.endpoint.trim() } },
      create: {
        tenantId,
        userId,
        endpoint: dto.endpoint.trim(),
        p256dh,
        auth,
        userAgent: dto.userAgent?.trim() || null,
      },
      update: {
        p256dh,
        auth,
        userAgent: dto.userAgent?.trim() || null,
      },
    });
    await this.audit.recordEvent({
      tenantId,
      actorId: userId,
      clinicId: null,
      action: "push.subscription_upserted",
      resource: "PushSubscription",
      resourceId: row.id,
      metadata: { endpointHost: safeHost(row.endpoint) },
    });
    return { id: row.id, endpoint: row.endpoint, createdAt: row.createdAt.toISOString() };
  }

  async remove(tenantId: string, userId: string, endpoint: string) {
    const existing = await this.prisma.pushSubscription.findFirst({
      where: { tenantId, userId, endpoint: endpoint.trim() },
    });
    if (!existing) return { removed: false };
    await this.prisma.pushSubscription.delete({ where: { id: existing.id } });
    await this.audit.recordEvent({
      tenantId,
      actorId: userId,
      clinicId: null,
      action: "push.subscription_removed",
      resource: "PushSubscription",
      resourceId: existing.id,
      metadata: { endpointHost: safeHost(existing.endpoint) },
    });
    return { removed: true };
  }

  async listForUser(tenantId: string, userId: string) {
    const rows = await this.prisma.pushSubscription.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r) => ({
      id: r.id,
      endpoint: r.endpoint,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Notify clinicians with push subscriptions about a new Kiorly booking.
   * Delivery requires VAPID keys (`WEB_PUSH_VAPID_PUBLIC` / `WEB_PUSH_VAPID_PRIVATE`);
   * without them we audit a skip so CI stays secret-free.
   */
  async notifyKiorlyBooking(params: {
    tenantId: string;
    clinicianUserId: string;
    appointmentId: string;
    externalRef: string;
    startsAt: Date;
    clinicId?: string | null;
  }): Promise<{ queued: number; skippedReason?: string }> {
    const subs = await this.prisma.pushSubscription.findMany({
      where: { tenantId: params.tenantId, userId: params.clinicianUserId },
    });
    if (subs.length === 0) return { queued: 0, skippedReason: "no_subscriptions" };

    // ADR-101 (contracts 1.40.0): browser notifications through the hub as channel WEB_PUSH, same per-org mode as every other sender
    const hubMode = this.comms ? await this.comms.modeFor(params.tenantId).catch(() => "OFF" as const) : "OFF";
    const hubReq = async (dryRun: boolean) => {
      const clinic = await this.prisma.clinic.findFirst({ where: params.clinicId ? { id: params.clinicId, tenantId: params.tenantId } : { tenantId: params.tenantId }, orderBy: { createdAt: "asc" }, select: { nameAr: true, nameEn: true } });
      return requestForWebPush({ tenantId: params.tenantId, userId: params.clinicianUserId, orgName: clinic?.nameAr || clinic?.nameEn || null, kind: "booking", ref: params.appointmentId, deepLink: { kind: "APPOINTMENT", ref: params.appointmentId }, subscriptions: subs.map((s) => ({ id: s.id, endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth })), dryRun });
    };
    if (hubMode === "PRIMARY") {
      const req = await hubReq(false);
      if (req) {
        await this.comms!.queueRequest(req);
        await this.audit.recordEvent({ tenantId: params.tenantId, actorId: null, clinicId: params.clinicId ?? null, action: "push.kiorly_booking_handed_off", resource: "Appointment", resourceId: params.appointmentId, metadata: { subscriptionCount: req.recipient.webPush?.length ?? 0, externalRef: params.externalRef } });
        return { queued: req.recipient.webPush?.length ?? 0 };
      }
    }
    const legacy = await this.sendWebPushDirect(params, subs);
    if (hubMode === "SHADOW") {
      const req = await hubReq(true);
      const diff = req ? await this.comms!.shadowRequest(req, { channel: legacy.queued > 0 ? "WEB_PUSH" : null, suppressed: false }) : null;
      if (diff) await this.audit.recordEvent({ tenantId: params.tenantId, actorId: null, clinicId: params.clinicId ?? null, action: "COMMS_HUB_SHADOW_WEB_PUSH", resource: "Appointment", resourceId: params.appointmentId, metadata: diff as never });
    }
    return legacy;
  }

  /** The direct VAPID send (legacy path; in PRIMARY only when nothing could be built for the hub). */
  private async sendWebPushDirect(
    params: { tenantId: string; clinicianUserId: string; appointmentId: string; externalRef: string; startsAt: Date; clinicId?: string | null },
    subs: Array<{ id: string; endpoint: string; p256dh: string; auth: string }>,
  ): Promise<{ queued: number; skippedReason?: string }> {

    const publicKey = process.env.WEB_PUSH_VAPID_PUBLIC?.trim();
    const privateKey = process.env.WEB_PUSH_VAPID_PRIVATE?.trim();
    if (isMock("push") || !publicKey || !privateKey) {
      if (isMock("push")) {
        // Mock mode (default): the notification a clinician would get is rendered into the dev inbox.
        await DevInboxRecorder.record({
          channel: "PUSH",
          tenantId: params.tenantId,
          toAddress: params.clinicianUserId,
          templateKey: "kiorly_booking",
          subject: "New Kiorly marketplace booking",
          bodyText: `New Kiorly marketplace booking (${params.externalRef}) starts ${params.startsAt.toISOString()}`,
          relatedId: params.appointmentId,
        });
      }
      this.log.debug("WEB_PUSH_VAPID_* unset — recording intent only");
      await this.audit.recordEvent({
        tenantId: params.tenantId,
        actorId: null,
        clinicId: params.clinicId ?? null,
        action: "push.kiorly_booking_skipped_no_vapid",
        resource: "Appointment",
        resourceId: params.appointmentId,
        metadata: { subscriptionCount: subs.length, externalRef: params.externalRef },
      });
      return { queued: 0, skippedReason: "vapid_unset" };
    }

    let webpush: { setVapidDetails: Function; sendNotification: Function } | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      webpush = require("web-push");
    } catch {
      return { queued: 0, skippedReason: "web_push_module_missing" };
    }
    webpush!.setVapidDetails(
      process.env.WEB_PUSH_VAPID_SUBJECT?.trim() || `mailto:${opsContactAddress()}`,
      publicKey,
      privateKey,
    );

    const payload = JSON.stringify({
      title: "New Kiorly marketplace booking",
      titleAr: "حجز جديد من كيورلي",
      body: `Starts ${params.startsAt.toISOString()}`,
      appointmentId: params.appointmentId,
      externalRef: params.externalRef,
      url: `/appointments/${params.appointmentId}`,
    });

    let queued = 0;
    for (const sub of subs) {
      try {
        await webpush!.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
        );
        queued++;
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await this.prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        }
        this.log.warn(`push send failed for ${safeHost(sub.endpoint)}: ${String(err)}`);
      }
    }
    await this.audit.recordEvent({
      tenantId: params.tenantId,
      actorId: null,
      clinicId: params.clinicId ?? null,
      action: "push.kiorly_booking_sent",
      resource: "Appointment",
      resourceId: params.appointmentId,
      metadata: { queued, externalRef: params.externalRef },
    });
    return { queued };
  }
}

function safeHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "invalid";
  }
}
