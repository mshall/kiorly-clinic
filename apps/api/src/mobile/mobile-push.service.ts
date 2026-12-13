import { Injectable, Logger, Optional } from "@nestjs/common";
import { providers } from "@kiorly/engines";
import { ClinicProviderHost, providerFamilyEnabled } from "../provider-host/provider-host.service";
import { createHash } from "node:crypto";
import { UserRole } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { PushSender, pushConfigFromEnv, pushProblems } from "../common/vendors/push";
import { providerMode } from "../common/provider-mode";
import { CommsHubService } from "../comms-hub/comms-hub.service";
import { requestForPush } from "../comms-hub/comms-hub.mapping.contract";

export type MobileKind = "GENERAL" | "SAFETY" | "CLINICAL" | "OPS";
interface Template { kind: MobileKind; title: string; titleAr: string; body: string; bodyAr: string }

/** Bilingual templates. NO raw clinical values (ids and counts only). TODO_NEEDS_HUMAN: final wording with the CMO. */
export const MOBILE_TEMPLATES: Record<string, Template> = {
  HOME_SAFETY_ALERT: { kind: "SAFETY", title: "Home-visit safety alert", titleAr: "تنبيه سلامة لزيارة منزلية", body: "A safety alert was raised on a home visit. Check in with the clinician now.", bodyAr: "تم رفع تنبيه سلامة على زيارة منزلية. تواصل مع الممارس الآن." },
  CRITICAL_VITALS: { kind: "SAFETY", title: "Critical vital signs recorded", titleAr: "علامات حيوية حرجة", body: "A critical observation needs an escalation entry.", bodyAr: "ملاحظة حرجة تحتاج إلى تسجيل إجراء التصعيد." },
  LAB_RESULT_READY: { kind: "CLINICAL", title: "Lab results ready", titleAr: "نتائج التحاليل جاهزة", body: "Results for one of your patients are ready for review.", bodyAr: "نتائج أحد مرضاك جاهزة للمراجعة." },
  LAB_CRITICAL_ESCALATED: { kind: "SAFETY", title: "Critical lab result needs acknowledgement", titleAr: "نتيجة تحليل حرجة تحتاج إلى إقرار", body: "A critical lab result for your patient passed its acknowledgement deadline. Open it and acknowledge.", bodyAr: "نتيجة تحليل حرجة لمريضك تجاوزت مهلة الإقرار. افتحها وأقرّ باستلامها." },
  LAB_REPORT_CORRECTED: { kind: "CLINICAL", title: "A lab report was corrected", titleAr: "تم تصحيح تقرير تحليل", body: "The laboratory released a corrected report for your patient. The earlier version is superseded; review the new one.", bodyAr: "أصدر المعمل تقريرًا مصححًا لمريضك. النسخة السابقة لم تعد سارية؛ راجع النسخة الجديدة." },
  LAB_REPORT_REVOKED: { kind: "CLINICAL", title: "A lab report was withdrawn", titleAr: "تم سحب تقرير تحليل", body: "The laboratory withdrew a report for your patient. Do not rely on it; check the order.", bodyAr: "سحب المعمل تقريرًا لمريضك. لا تعتمد عليه وراجع الطلب." },
  PATIENT_CHECKED_IN: { kind: "CLINICAL", title: "Patient checked in", titleAr: "وصل المريض", body: "Your next patient has checked in and is waiting.", bodyAr: "وصل مريضك التالي وهو في الانتظار." },
  UPGRADE_REQUEST: { kind: "OPS", title: "Staff asked to upgrade Kiorly", titleAr: "طلب موظف ترقية كيورلي", body: "A team member asked for the Kiorly staff app (Pro plan). Review plans in Billing.", bodyAr: "طلب أحد أعضاء الفريق تطبيق كيورلي للموظفين (باقة Pro). راجع الباقات من الفوترة." },
  TEST: { kind: "GENERAL", title: "Kiorly test notification", titleAr: "إشعار تجريبي من كيورلي", body: "Push is working on this device.", bodyAr: "الإشعارات تعمل على هذا الجهاز." },
};

const fill = (s: string, p: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k: string) => String(p[k] ?? ""));

/**
 * Kiorly push sender. MOBILE_PUSH_MODE=mock (default): stores the message (= the in-app inbox) and marks it DELIVERED. real: FCM HTTP v1 / Expo push (PUSH_* env, see Docs/KIORLY_NEEDS_HUMAN.md "Provider go-live").
 */
@Injectable()
export class MobilePushService {
  private readonly log = new Logger(MobilePushService.name);
  constructor(private readonly prisma: PrismaService, @Optional() private readonly providerHost?: ClinicProviderHost, @Optional() private readonly comms?: CommsHubService) {}

  /** E38: with PROVIDER_PUSH_ENABLED=true real-mode sends go through the shared provider host (idempotency, breaker, retry, audit per call); otherwise the sender below, unchanged. */
  private viaHost(): boolean { return !!this.providerHost && providerFamilyEnabled("push"); }

  /** Android channel id (created by the app, see kiorly src/lib/notificationChannels.ts). */
  static channelFor(kind: MobileKind): string { return kind === "SAFETY" ? "safety" : kind === "CLINICAL" ? "clinical" : kind === "OPS" ? "ops" : "default"; }

  /** Test seam for the push providers (FCM v1 / Expo). */
  static fetchImpl?: typeof fetch;

  /** MOBILE_PUSH_MODE (legacy) or KIORLY_PROVIDER_MODE_PUSH / PUSH_MODE = real. */
  static mode(): "mock" | "real" {
    return process.env.MOBILE_PUSH_MODE === "real" ? "real" : process.env.MOBILE_PUSH_MODE === "mock" ? "mock" : providerMode("push");
  }

  /**
   * ADR-101 single communication layer (behind clinic.comms_via_hub, per-org SHADOW/PRIMARY, OFF by default):
   *  - the in-app inbox row is ALWAYS written first and awaited: it is the local alert;
   *  - OFF: device push straight to FCM/Expo as before;
   *  - SHADOW: as OFF, plus a dryRun request (channel PUSH) to the hub and the comparison audited (COMMS_HUB_SHADOW_PUSH); never a second send;
   *  - PRIMARY: the request (channel PUSH, purpose STAFF_ALERT) is queued on the durable CommsOutbox and the Clinic does not send to devices;
   *    a SAFETY alert (purpose SAFETY_ALERT, local-first) is offered to the hub at once and the Clinic sends to the devices itself ONLY when the
   *    hub does not accept it (unreachable, breaker open, refused). Nothing the hub cannot deliver (no device token) leaves the inbox.
   */
  async send(input: { tenantId: string; userId: string; templateId: string; params?: Record<string, string | number>; data?: Record<string, unknown> }) {
    const tpl = MOBILE_TEMPLATES[input.templateId];
    if (!tpl) throw new Error(`unknown mobile push template ${input.templateId}`);
    const p = input.params ?? {};
    const hubMode = this.comms ? await this.comms.modeFor(input.tenantId).catch(() => "OFF" as const) : "OFF";
    const real = MobilePushService.mode() === "real";
    if (real && hubMode !== "PRIMARY" && pushProblems(process.env).length) throw new Error("push credentials are not set (PUSH_FCM_SERVICE_ACCOUNT_JSON and/or PUSH_EXPO_ENABLED / PUSH_EXPO_ACCESS_TOKEN)");
    // The inbox row is always written (it is the in-app inbox); real mode additionally hands it to FCM v1 / the Expo push service for the user's devices.
    const row = await this.prisma.mobilePush.create({
      data: { tenantId: input.tenantId, userId: input.userId, kind: tpl.kind, templateId: input.templateId, title: fill(tpl.title, p), titleAr: fill(tpl.titleAr, p), body: fill(tpl.body, p), bodyAr: fill(tpl.bodyAr, p), data: (input.data ?? {}) as never, status: real ? "SENT" : "DELIVERED", provider: real ? "push" : "mock", deliveredAt: real ? null : new Date() },
    });
    if (hubMode === "OFF") {
      if (real) await this.sendDirect(row, input, tpl);
      return row;
    }
    const req = await this.hubRequest(row, input);
    if (hubMode === "SHADOW" || !req) {
      const sent = real ? await this.sendDirect(row, input, tpl) : 0;
      if (hubMode === "SHADOW" && req) {
        const diff = await this.comms!.shadowRequest(req, { channel: sent > 0 ? "PUSH" : null, suppressed: false });
        if (diff) await this.prisma.auditLog.create({ data: { tenantId: input.tenantId, actorId: null, action: "COMMS_HUB_SHADOW_PUSH", resource: "MobilePush", resourceId: row.id, metadata: { purpose: req.purpose, ...diff } as never } }).catch(() => undefined);
      }
      return row;
    }
    // PRIMARY
    if (req.purpose === "SAFETY_ALERT") {
      const out = await this.comms!.sendNow(req);
      if (out.kind === "accepted" && out.status !== "SUPPRESSED") {
        return this.prisma.mobilePush.update({ where: { id: row.id }, data: { status: "HANDED_OFF", provider: "hub", deliveredAt: null } });
      }
      // local-first safety rule: the hub did not take it, so the Clinic sends to the devices itself (and says why)
      await this.prisma.auditLog.create({ data: { tenantId: input.tenantId, actorId: null, action: "COMMS_HUB_SAFETY_LOCAL_FALLBACK", resource: "MobilePush", resourceId: row.id, metadata: { outcome: out.kind, code: out.kind === "accepted" ? out.status : out.code } } }).catch(() => undefined);
      if (!pushProblems(process.env).length) await this.sendDirect(row, input, tpl, true);
      else this.log.warn(`safety push ${row.id}: hub did not accept and no direct push credentials; the in-app alert stands`);
      return this.prisma.mobilePush.findUniqueOrThrow({ where: { id: row.id } });
    }
    await this.comms!.queueRequest(req);
    return this.prisma.mobilePush.update({ where: { id: row.id }, data: { status: "HANDED_OFF", provider: "hub", deliveredAt: null } });
  }

  private async hubRequest(row: { id: string; kind: string }, input: { tenantId: string; userId: string }) {
    const [devices, clinic] = await Promise.all([
      this.prisma.mobileDevice.findMany({ where: { tenantId: input.tenantId, userId: input.userId, status: "ACTIVE", pushToken: { not: null } }, select: { id: true, pushToken: true, platform: true }, orderBy: { lastSeenAt: "desc" } }),
      this.prisma.clinic.findFirst({ where: { tenantId: input.tenantId }, orderBy: { createdAt: "asc" }, select: { nameAr: true, nameEn: true } }),
    ]);
    return requestForPush({ pushId: row.id, tenantId: input.tenantId, userId: input.userId, kind: row.kind, orgName: clinic?.nameAr || clinic?.nameEn || null, devices: devices.map((d) => ({ id: d.id, token: d.pushToken!, platform: d.platform })) });
  }

  /** The direct FCM/Expo send (legacy path; in PRIMARY only the safety fallback). Returns how many devices accepted. */
  private async sendDirect(row: { id: string; title: string; body: string }, input: { tenantId: string; userId: string; data?: Record<string, unknown> }, tpl: Template, fallback = false): Promise<number> {
    const devices = await this.prisma.mobileDevice.findMany({ where: { tenantId: input.tenantId, userId: input.userId, status: "ACTIVE", pushToken: { not: null } }, select: { pushToken: true } });
    const tokens = devices.map((d) => d.pushToken!).filter((t) => t && !t.startsWith("mock-"));
    const sender = new PushSender(pushConfigFromEnv(process.env), MobilePushService.fetchImpl ?? fetch);
    let ok = 0; const dead: string[] = [];
    for (const token of tokens) {
      const data = { ...(input.data ?? {}), pushId: row.id };
      if (this.viaHost()) {
        try {
          const key = `push-${row.id}-${createHash("sha256").update(token).digest("hex").slice(0, 16)}`;
          const h = await this.providerHost!.host.call(providers.push.pushFamily, { orgId: input.tenantId }, "send", (pt) => pt.send({ idempotencyKey: key, token, title: row.title, body: row.body, data }), { idempotencyKey: key });
          if (h.value.accepted) ok++; else if (h.value.invalidToken) dead.push(token);
        } catch (e) { this.log.warn(`push via provider host failed for inbox ${row.id}: ${(e as Error).message}`); }
        continue;
      }
      const r = await sender.send({ token, title: row.title, body: row.body, data, channelId: MobilePushService.channelFor(tpl.kind) });
      if (r.ok) ok++; else if (r.invalidToken) dead.push(token);
    }
    if (dead.length) await this.prisma.mobileDevice.updateMany({ where: { tenantId: input.tenantId, pushToken: { in: dead } }, data: { pushToken: null, pushProvider: null } }); // uninstalled: stop pushing
    if (tokens.length && !ok) { await this.prisma.mobilePush.update({ where: { id: row.id }, data: { status: "FAILED" } }); this.log.warn(`push provider rejected every device for inbox ${row.id}`); }
    else if (fallback && ok) await this.prisma.mobilePush.update({ where: { id: row.id }, data: { status: "SENT", provider: "push-local-fallback" } });
    return ok;
  }

  /** Informational: never throws. */
  async notifyUsers(tenantId: string, userIds: string[], templateId: string, data: Record<string, unknown> = {}): Promise<number> {
    let n = 0;
    for (const userId of new Set(userIds)) {
      try { await this.send({ tenantId, userId, templateId, data }); n++; } catch (e) { this.log.warn(`mobile push skipped: ${(e as Error).message}`); }
    }
    return n;
  }

  async notifyRoles(tenantId: string, roles: UserRole[], templateId: string, data: Record<string, unknown> = {}): Promise<number> {
    try {
      const users = await this.prisma.user.findMany({ where: { tenantId, role: { in: roles }, deletedAt: null, deactivatedAt: null }, select: { id: true } });
      return this.notifyUsers(tenantId, users.map((u) => u.id), templateId, data);
    } catch (e) {
      this.log.warn(`mobile push skipped: ${(e as Error).message}`);
      return 0;
    }
  }
}
