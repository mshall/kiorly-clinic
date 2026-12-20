import { HOLD_CHANNEL_KIORLY_APP } from "../common/contract-wire";
import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { createHash } from "node:crypto";
import { AppointmentStatus, Prisma } from "@prisma/client";
import { DateTime } from "luxon";
import { AuditService } from "../audit/audit.service";
import { directAccessAllowed } from "../clinical/physio-pack.contract";
import { programmeOf } from "../clinical/physio-wc.service";
import { instrumentByCode } from "../clinical/instruments/instruments.contract";
import { activePacksFor, FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { FeatureDisabledException } from "../feature-flags/feature-disabled.exception";
import { PASSPORT_REF_SYSTEM } from "../patient-onboarding/onboarding-config.contract";
import { PrismaService } from "../prisma/prisma.service";
import { signEvidenceRequest } from "../kiorly/attribution-evidence.service";
import { statementSigningSecret } from "../kiorly/commission-statement-signing.contract";
import { marketplaceApiBase } from "../marketplace/kiorly-connect.service";
import { SLOT_CHANNEL } from "../scheduling/slot-channel.contract";
import { SlotService } from "../scheduling/slot.service";
import { MarketplaceBookingService } from "../marketplace/marketplace-booking.service";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";
import { SlotHoldService } from "../marketplace/slot-hold.service";
import { InstrumentError, scoreInstrument, type Answers } from "../clinical/instruments/instruments.contract";
import { OutboxEventService } from "../messaging/outbox-event.service";
import { emitVerticalEvent, VERTICAL_EVENT } from "../common/vertical-events";

export type VerticalProduct = "NURSE" | "PHYSIO";
const FLAGS = {
  NURSE: { booking: "nurse.online_booking", forms: "nurse.digital_forms" },
  PHYSIO: { booking: "clinic.physio_online_booking", forms: "clinic.physio_digital_forms" },
} as const;
const minor = (d: Prisma.Decimal | number | null | undefined) => (d == null ? null : Math.round(Number(d) * 100));

/** Canonical JSON (keys sorted, no whitespace, undefined dropped): the estimate digest Kiorly echoes on plan acceptance. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
}

/**
 * N04 family grant check (contracts 1.58.0): the Clinic asks Kiorly `POST /api/v1/vertical/grants/verify {grantRef, orgRef, patientRef}`, signed like the
 * Health Passport partner calls (client key, timestamp, nonce, HMAC; X-Kiorly-Org-Ref = the organisation). The family view answers ONLY when Kiorly says
 * ACTIVE with the VIEW scope. Everything else fails closed (409 GRANT_NOT_ACTIVE): another status, missing VIEW, 403 (flag off at Kiorly), any other HTTP
 * status, a timeout or network error, or Kiorly not configured. Mode `KIORLY_FAMILY_GRANTS=mock` (dev and tests, never production) accepts
 * `kx_cf_mock_<patientRef>` for that patient only.
 */
export interface FamilyGrantVerifier {
  verify(g: { grantRef: string; orgRef: string; patientRef: string }): Promise<{ active: boolean; reason?: string }>;
}

export class MarketplaceFamilyGrantVerifier implements FamilyGrantVerifier {
  constructor(private readonly env: Record<string, string | undefined> = process.env, private readonly fetchImpl: typeof fetch = fetch) {}
  async verify(g: { grantRef: string; orgRef: string; patientRef: string }) {
    const base = marketplaceApiBase(this.env);
    const secret = statementSigningSecret(this.env.KIORLY_OUTBOX_WEBHOOK_SECRET?.trim() ?? "", this.env);
    if (!base || !secret) return { active: false, reason: "KIORLY_NOT_CONFIGURED" };
    const url = new URL(`${base}/vertical/grants/verify`);
    const raw = JSON.stringify({ grantRef: g.grantRef, orgRef: g.orgRef, patientRef: g.patientRef });
    const headers = signEvidenceRequest({ secret, clientKey: this.env.KIORLY_PASSPORT_CLIENT_KEY?.trim() || this.env.KIORLY_EVIDENCE_CLIENT_KEY?.trim() || this.env.KIORLY_MARKETPLACE_CLIENT_KEY?.trim() || "kx_dev_client", method: "POST", path: url.pathname, orgRef: g.orgRef, body: raw });
    try {
      const res = await this.fetchImpl(url, { method: "POST", headers: { ...headers, accept: "application/json", "content-type": "application/json" }, body: raw, signal: AbortSignal.timeout(5000) });
      if (res.status !== 200) return { active: false, reason: `KIORLY_${res.status}` };
      const b = (await res.json().catch(() => null)) as { status?: unknown; scopes?: unknown; expiresAt?: unknown } | null;
      const scopes = Array.isArray(b?.scopes) ? (b!.scopes as unknown[]) : [];
      const notExpired = typeof b?.expiresAt !== "string" || Date.parse(b.expiresAt as string) > Date.now();
      if (b?.status === "ACTIVE" && scopes.includes("VIEW") && notExpired) return { active: true };
      return { active: false, reason: typeof b?.status === "string" ? `GRANT_${b.status}` : "GRANT_UNKNOWN" };
    } catch {
      return { active: false, reason: "KIORLY_UNREACHABLE" };
    }
  }
}

export const familyGrantVerifier = (env: Record<string, string | undefined> = process.env): FamilyGrantVerifier =>
  env.NODE_ENV !== "production" && (env.KIORLY_FAMILY_GRANTS ?? "mock").trim().toLowerCase() === "mock"
    ? { verify: async (g) => ({ active: g.grantRef === `kx_cf_mock_${g.patientRef}` }) }
    : new MarketplaceFamilyGrantVerifier(env);

/**
 * contracts 1.57.0 patient-side reads Kiorly calls on Kiorly Clinic for NURSE-edition and pack_physio organisations (`/vertical/v1`, HMAC-signed by the
 * marketplace guard). A general clinic is never a vertical provider: every organisation route answers 404 for it, so nothing changes for general clinics.
 * Patients are addressed only by the organisation-local Kiorly pseudonym (PatientExternalRef `kiorly-passport`); responses carry no names or contacts.
 */
@Injectable()
export class VerticalV1Service {
  private grants: FamilyGrantVerifier = familyGrantVerifier();
  constructor(
    private readonly prisma: PrismaService,
    private readonly slots: SlotService,
    private readonly audit: AuditService,
    @Optional() private readonly flags?: FeatureFlagsService,
    @Optional() private readonly holds?: SlotHoldService,
    @Optional() private readonly bookings?: MarketplaceBookingService,
    @Optional() private readonly outbox?: OutboxEventService,
  ) {}

  setFamilyGrantVerifierForTests(v: FamilyGrantVerifier) {
    this.grants = v;
  }

  /** NURSE edition, PHYSIO when the pack is explicitly enabled; null for a general clinic. */
  private ve() {
    return { prisma: this.prisma, flags: this.flags, outbox: this.outbox };
  }

  async productOf(tenantId: string): Promise<VerticalProduct | null> {
    const t = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { edition: true } });
    if (!t) return null;
    if (t.edition === "NURSE") return "NURSE";
    return (await activePacksFor(this.prisma, tenantId)).includes("pack_physio") ? "PHYSIO" : null;
  }

  private async org(orgRef: string | undefined) {
    if (!orgRef?.trim()) throw new BadRequestException({ code: "ORG_REF_REQUIRED", message: "X-Kiorly-Org-Ref is required" });
    const product = await this.productOf(orgRef.trim());
    if (!product) throw new NotFoundException({ code: "ORG_NOT_FOUND", message: "Unknown provider organisation" });
    return { tenantId: orgRef.trim(), product };
  }

  private async flag(tenantId: string, key: string) {
    if (!this.flags) return;
    const r = await this.flags.evaluate(tenantId, key);
    if (!r.effective) throw new FeatureDisabledException(key, r.scope ?? "org");
  }

  private async patient(tenantId: string, patientRef: string) {
    const ref = await this.prisma.patientExternalRef.findFirst({ where: { tenantId, system: PASSPORT_REF_SYSTEM, value: patientRef }, select: { patientId: true } });
    if (!ref) throw new NotFoundException({ code: "PATIENT_NOT_FOUND", message: "Unknown patient" });
    return ref.patientId;
  }

  private async timezone(tenantId: string) {
    return (await this.prisma.clinic.findFirst({ where: { tenantId }, orderBy: { createdAt: "asc" }, select: { timezone: true } }))?.timezone ?? "Africa/Cairo";
  }

  // ---------------------------------------------------------------- S01 reads
  async providers(product: string) {
    if (product !== "NURSE" && product !== "PHYSIO") throw new BadRequestException("product must be NURSE or PHYSIO for Kiorly Clinic");
    const candidates =
      product === "NURSE"
        ? await this.prisma.tenant.findMany({ where: { edition: "NURSE" }, select: { id: true }, take: 500 })
        : (await this.prisma.tenantEntitlementOverride.findMany({ where: { key: "pack_physio" }, select: { tenantId: true }, take: 500 })).map((r) => ({ id: r.tenantId }));
    const items = [];
    for (const c of candidates) {
      if ((await this.productOf(c.id)) !== product) continue;
      if (this.flags && !(await this.flags.evaluate(c.id, FLAGS[product].booking)).effective) continue;
      const t = await this.prisma.tenant.findUniqueOrThrow({ where: { id: c.id }, select: { name: true, nameAr: true } });
      const clinic = await this.prisma.clinic.findFirst({ where: { tenantId: c.id }, orderBy: { createdAt: "asc" }, select: { city: true, timezone: true } });
      const home = await this.prisma.appointmentType.count({ where: { tenantId: c.id, serviceLocation: "HOME", isActive: true } });
      items.push({ orgRef: c.id, name: t.name.slice(0, 160), ...(t.nameAr ? { nameAr: t.nameAr.slice(0, 160) } : {}), ...(clinic?.city ? { area: clinic.city.slice(0, 80) } : {}), timezone: clinic?.timezone ?? "Africa/Cairo", homeVisits: home > 0 });
    }
    return { items };
  }

  async services(orgRef: string | undefined) {
    const { tenantId, product } = await this.org(orgRef);
    await this.flag(tenantId, FLAGS[product].booking);
    const [types, tenant] = await Promise.all([
      this.prisma.appointmentType.findMany({ where: { tenantId, isActive: true, marketplaceBookable: true }, orderBy: { nameEn: "asc" } }),
      this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { baseCurrency: true, market: { select: { clinicalConfig: true } } } }),
    ]);
    // physiotherapy without a doctor's referral only where the market allows direct access (FD rule): otherwise never listed as self-bookable
    const physioSelf = product === "PHYSIO" ? directAccessAllowed(tenant.market?.clinicalConfig) : true;
    return {
      items: types.map((x) => ({
        serviceRef: x.id,
        name: x.nameEn.slice(0, 160),
        ...(x.nameAr ? { nameAr: x.nameAr.slice(0, 160) } : {}),
        durationMinutes: Math.max(5, Math.min(480, x.durationMinutes)),
        atHome: x.serviceLocation === "HOME",
        priceMinor: minor(x.feeAmount),
        currency: tenant.baseCurrency ?? "EGP",
        depositMinor: minor((x as { depositAmount?: Prisma.Decimal | null }).depositAmount ?? null),
        selfBookable: physioSelf,
      })),
    };
  }

  async freeSlots(orgRef: string | undefined, q: { serviceRef?: string; from?: string; to?: string; clinicianRef?: string }) {
    const { tenantId, product } = await this.org(orgRef);
    await this.flag(tenantId, FLAGS[product].booking);
    const from = new Date(q.from ?? ""), to = new Date(q.to ?? "");
    if (!q.serviceRef || Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) throw new BadRequestException("serviceRef, from and to are required");
    if (to.getTime() - from.getTime() > 31 * 86_400_000) throw new BadRequestException("At most 31 days per call");
    const type = await this.prisma.appointmentType.findFirst({ where: { id: q.serviceRef, tenantId, isActive: true, marketplaceBookable: true }, select: { id: true, clinicId: true } });
    if (!type) throw new NotFoundException({ code: "SERVICE_NOT_FOUND", message: "Unknown service" });
    const profession = product === "NURSE" ? "NURSE" : "PHYSIOTHERAPIST";
    const clinicians = q.clinicianRef
      ? await this.prisma.user.findMany({ where: { id: q.clinicianRef, tenantId, deletedAt: null }, select: { id: true } })
      : await this.prisma.user.findMany({ where: { tenantId, deletedAt: null, deactivatedAt: null, profession }, select: { id: true }, take: 10 });
    const clinicId = type.clinicId ?? (await this.prisma.clinic.findFirst({ where: { tenantId }, select: { id: true } }))?.id;
    if (!clinicId) return { items: [] };
    const items: { startsAt: string; endsAt: string; clinicianRef: string }[] = [];
    for (const c of clinicians) {
      const r = await this.slots.getSlots({ tenantId, clinicId, clinicianId: c.id, typeId: type.id, from, to, channel: SLOT_CHANNEL.MARKETPLACE }).catch(() => ({ slots: [] as { startsAt: string | Date; endsAt: string | Date }[] }));
      for (const s of r.slots) items.push({ startsAt: new Date(s.startsAt).toISOString(), endsAt: new Date(s.endsAt).toISOString(), clinicianRef: c.id });
    }
    items.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return { items: items.slice(0, 500) };
  }

  // ---------------------------------------------------------------- S03 / T02 forms due
  /** Outcome questionnaires the provider asked the patient to complete (open invites), with the patient's own earlier scores. Nurse: no form engine yet (empty). */
  async formsDue(orgRef: string | undefined, patientRef: string) {
    const { tenantId, product } = await this.org(orgRef);
    await this.flag(tenantId, FLAGS[product].forms);
    const patientId = await this.patient(tenantId, patientRef);
    if (product !== "PHYSIO") return { items: [] };
    const invites = await this.prisma.physioOutcomeInvite.findMany({ where: { tenantId, patientId, completedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "asc" } });
    const scores = await this.prisma.physioOutcomeScore.findMany({ where: { tenantId, patientId }, orderBy: { scoredAt: "asc" } });
    const seen = new Set<string>();
    const items = [];
    for (const inv of invites) {
      if (seen.has(inv.instrument)) continue;
      seen.add(inv.instrument);
      const inst = instrumentByCode(inv.instrument);
      if (!inst) continue;
      const mine = scores.filter((s) => s.instrument === inv.instrument);
      items.push({ templateRef: `instrument:${inst.code}`, version: inst.version, kind: "OUTCOME", title: inst.name.en, titleAr: inst.name.ar, dueBy: inv.expiresAt.toISOString(), reason: "OUTCOME_CHECK", ...(mine.length ? { lastSubmittedAt: mine.at(-1)!.scoredAt.toISOString() } : {}), scores: mine.map((s) => ({ at: s.scoredAt.toISOString(), score: Number(s.score), max: inst.maxScore, band: s.band })) });
    }
    return { items };
  }

  // ---------------------------------------------------------------- S16 plans
  async plans(orgRef: string | undefined, patientRef: string) {
    const { tenantId, product } = await this.org(orgRef);
    const patientId = await this.patient(tenantId, patientRef);
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { baseCurrency: true } });
    const currency = tenant.baseCurrency ?? "EGP";
    const out = [];
    const state = (s: string) => (s === "DISCHARGED" || s === "ENDED" ? "COMPLETED" : "IN_PROGRESS");
    const view = (planRef: string, kind: "TREATMENT" | "CARE" | "PROGRAMME", title: string, titleAr: string | undefined, st: string, planned: number, done: number) => {
      const estimate = { currency, lines: [] as unknown[], totalMinor: null, patientShareMinor: null };
      return { planRef, version: 1, kind, title: title.slice(0, 160), ...(titleAr ? { titleAr } : {}), state: state(st), phases: [{ phase: 1, title: title.slice(0, 160), ...(titleAr ? { titleAr } : {}), items: [{ ref: planRef.slice(0, 80), label: title.slice(0, 160), ...(titleAr ? { labelAr: titleAr } : {}), sessionsPlanned: planned, sessionsDone: done, status: st }] }], estimate, estimateSha256: createHash("sha256").update(canonicalJson(estimate)).digest("hex") };
    };
    if (product === "PHYSIO") {
      for (const p of await this.prisma.physioTreatmentPlan.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" } })) out.push(view(p.id, "TREATMENT", "Physiotherapy plan", "خطة العلاج الطبيعي", p.status, p.sessionCount, p.sessionsCompleted));
    }
    for (const c of await this.prisma.carePlan.findMany({ where: { tenantId, patientId }, orderBy: { createdAt: "desc" } })) out.push(view(c.id, "CARE", c.title, undefined, c.status, c.visitsTotal, c.visitsDone));
    return { items: out };
  }

  // ---------------------------------------------------------------- T03 programmes and adherence
  async programmes(orgRef: string | undefined, patientRef: string) {
    const { tenantId, product } = await this.org(orgRef);
    if (product !== "PHYSIO") throw new NotFoundException({ code: "NOT_A_PHYSIO_PROVIDER", message: "Home exercise programmes are physiotherapy only" });
    await this.flag(tenantId, "clinic.physio_hep_app");
    const patientId = await this.patient(tenantId, patientRef);
    const tz = await this.timezone(tenantId);
    const plans = await this.prisma.physioTreatmentPlan.findMany({ where: { tenantId, patientId, status: "ACTIVE" }, orderBy: { createdAt: "desc" } });
    const items = [];
    for (const p of plans) {
      const ex = programmeOf(p.homeProgramme);
      if (!ex.length) continue;
      const logs = await this.prisma.hepAdherenceLog.findMany({ where: { tenantId, planId: p.id }, orderBy: { doneOn: "asc" } });
      items.push({
        programmeRef: p.id,
        title: "Home exercise programme",
        titleAr: "برنامج التمارين المنزلية",
        startsOn: DateTime.fromJSDate(p.createdAt, { zone: tz }).toISODate()!,
        timezone: tz,
        exercises: ex.map((e) => ({ ref: e.ref.slice(0, 80), name: e.nameEn.slice(0, 160), nameAr: e.nameAr.slice(0, 160), sets: Math.max(1, Math.min(20, e.sets ?? 1)), ...(e.reps ? { reps: e.reps } : {}), ...(e.holdSeconds ? { holdSeconds: e.holdSeconds } : {}), perDay: Math.max(1, Math.min(10, e.timesPerDay ?? 1)), days: [0, 1, 2, 3, 4, 5, 6] })),
        log: logs.map((l) => ({ date: l.doneOn.toISOString().slice(0, 10), exerciseRef: l.exerciseRef, done: Math.max(1, Math.min(10, l.rounds)) })),
      });
    }
    return { items };
  }

  /** Kiorly relays the patient's tick: today or yesterday (clinic time), an exercise of the programme, at most its rounds per day. Idempotent per day and exercise. */
  async logAdherence(orgRef: string | undefined, programmeRef: string, idemKey: string | undefined, b: { patientRef: string; date: string; exerciseRef: string; done: number; tickRef: string }, now = new Date()) {
    const { tenantId, product } = await this.org(orgRef);
    if (product !== "PHYSIO") throw new NotFoundException({ code: "NOT_A_PHYSIO_PROVIDER", message: "Home exercise programmes are physiotherapy only" });
    await this.flag(tenantId, "clinic.physio_hep_app");
    if (!idemKey || idemKey.length < 8) throw new BadRequestException({ code: "IDEMPOTENCY_KEY_REQUIRED", message: "Idempotency-Key is required" });
    const patientId = await this.patient(tenantId, b.patientRef);
    const plan = await this.prisma.physioTreatmentPlan.findFirst({ where: { id: programmeRef, tenantId } });
    if (!plan || plan.patientId !== patientId) throw new NotFoundException({ code: "PROGRAMME_NOT_FOUND", message: "Unknown programme" });
    const tz = await this.timezone(tenantId);
    const today = DateTime.fromJSDate(now, { zone: tz }).toISODate()!;
    const yesterday = DateTime.fromJSDate(now, { zone: tz }).minus({ days: 1 }).toISODate()!;
    const ex = programmeOf(plan.homeProgramme).find((e) => e.ref === b.exerciseRef);
    const perDay = Math.max(1, Math.min(10, ex?.timesPerDay ?? 1));
    if (plan.status !== "ACTIVE" || !ex || ![today, yesterday].includes(b.date) || !Number.isInteger(b.done) || b.done < 1 || b.done > perDay) {
      throw new ConflictException({ code: "TICK_REFUSED", message: "Date not allowed, exercise not due that day, or above the daily rounds" });
    }
    const where = { planId_exerciseRef_doneOn: { planId: plan.id, exerciseRef: b.exerciseRef, doneOn: new Date(b.date) } };
    const data = { rounds: b.done, tickRef: b.tickRef.slice(0, 128) };
    await this.prisma.hepAdherenceLog
      .upsert({ where, create: { tenantId, planId: plan.id, exerciseRef: b.exerciseRef, doneOn: new Date(b.date), ...data }, update: data })
      .catch((e: unknown) => {
        if ((e as { code?: string })?.code === "P2002") return this.prisma.hepAdherenceLog.update({ where, data });
        throw e;
      });
    return { ok: true };
  }

  // ---------------------------------------------------------------- N04 family view
  /** Only what the owner's grant covers: schedule, care plan title, family-facing visit summaries (tasks done), invoice totals. Every read is audited. */
  async familyView(orgRef: string | undefined, patientRef: string, grantRef: string | undefined) {
    const { tenantId, product } = await this.org(orgRef);
    if (product !== "NURSE") throw new NotFoundException({ code: "NOT_A_NURSE_PROVIDER", message: "The family view is for Nurse providers" });
    await this.flag(tenantId, "nurse.family_portal");
    if (!grantRef || grantRef.length < 4) throw new BadRequestException("grantRef is required");
    const patientId = await this.patient(tenantId, patientRef);
    const g = await this.grants.verify({ grantRef, orgRef: tenantId, patientRef });
    if (!g.active) throw new ConflictException({ code: "GRANT_NOT_ACTIVE", message: "The family grant is revoked, expired or not for this patient", ...(g.reason ? { reason: g.reason } : {}) });
    const now = new Date();
    const [appts, shifts, plan, records, invoices] = await Promise.all([
      this.prisma.appointment.findMany({ where: { tenantId, patientId, startsAt: { gte: new Date(now.getTime() - 30 * 86_400_000), lt: new Date(now.getTime() + 60 * 86_400_000) }, status: { not: AppointmentStatus.CANCELLED } }, orderBy: { startsAt: "asc" }, take: 100, select: { id: true, startsAt: true, endsAt: true, status: true } }),
      this.prisma.shiftBooking.findMany({ where: { tenantId, patientId, startsAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } }, orderBy: { startsAt: "asc" }, take: 100 }),
      this.prisma.carePlan.findFirst({ where: { tenantId, patientId, status: { in: ["ACTIVE", "PAUSED"] } }, orderBy: { createdAt: "desc" }, select: { title: true } }),
      this.prisma.visitRecord.findMany({ where: { tenantId, patientId, status: "SIGNED" }, orderBy: { signedAt: "desc" }, take: 20 }),
      this.prisma.invoice.findMany({ where: { tenantId, patientId }, orderBy: { issueDate: "desc" }, take: 24, include: { lines: { select: { amountPaid: true } }, billingPayments: { select: { totalAmount: true } } } }),
    ]);
    const nurses = await this.prisma.user.findMany({ where: { id: { in: [...new Set(records.map((r) => r.nurseId))] } }, select: { id: true, displayName: true } });
    await this.audit.recordEvent({ tenantId, actorId: null, clinicId: null, action: "family_view.read", resource: "Patient", resourceId: patientId, metadata: { grantRef } });
    return {
      schedule: [
        ...appts.map((a) => ({ ref: a.id, startsAt: a.startsAt.toISOString(), endsAt: (a.endsAt ?? a.startsAt).toISOString(), state: a.status, kind: "VISIT" as const })),
        ...shifts.map((s) => ({ ref: s.id, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), state: s.status, kind: "SHIFT" as const })),
      ].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      carePlan: plan ? { title: plan.title.slice(0, 160), goals: [] as string[] } : null,
      visitSummaries: records.map((r) => {
        const tasks = (Array.isArray(r.checklistJson) ? (r.checklistJson as { task?: string; done?: boolean }[]) : []).filter((x) => x.done && x.task).map((x) => x.task);
        const first = nurses.find((n) => n.id === r.nurseId)?.displayName.split(/\s+/)[0] ?? "";
        return { ref: r.id, at: (r.signedAt ?? r.createdAt).toISOString(), summary: `Visit completed${first ? ` by ${first}` : ""}${tasks.length ? `: ${tasks.join(", ")}` : ""}`.slice(0, 600) };
      }),
      invoices: invoices.map((i) => {
        const total = i.lines.reduce((s, l) => s + Number(l.amountPaid), 0);
        const paid = i.billingPayments.reduce((s, p) => s + Number(p.totalAmount), 0);
        return { invoiceRef: i.id, issuedAt: i.issueDate.toISOString(), totalMinor: Math.round(total * 100), balanceMinor: i.billingPayments.length ? Math.max(0, Math.round((total - paid) * 100)) : 0, currency: i.currency };
      }),
    };
  }

  // ---------------------------------------------------------------- S01 holds and confirmation
  private holdView(h: { id: string; status: string; expiresAt: Date; bookingRef: string | null }, deposit: { minor: number | null; currency: string }) {
    const status = h.status === "HELD" && h.expiresAt.getTime() < Date.now() ? "EXPIRED" : h.status;
    return { holdId: h.id, status, expiresAt: h.expiresAt.toISOString(), ...(h.bookingRef ? { bookingRef: h.bookingRef } : {}), ...(deposit.minor ? { depositRequiredMinor: deposit.minor, currency: deposit.currency } : {}) };
  }

  /**
   * S01 — Kiorly holds a free time of a Nurse or physiotherapy service (the Clinic SlotHold rules: listed provider, slot still free, expiry). Idempotent on
   * holdRef. Home services are not held here (the visit address travels on the marketplace home-visit flow); physiotherapy needs market direct access.
   */
  async createHold(client: PlatformIntegrationPrincipal, orgRefHeader: string | undefined, b: { holdRef: string; product: string; orgRef: string; clinicianRef?: string; serviceRef: string; startsAt: string; endsAt: string; channel: string; patientRef?: string }) {
    const { tenantId, product } = await this.org(orgRefHeader ?? b.orgRef);
    if (orgRefHeader && b.orgRef && orgRefHeader !== b.orgRef) throw new BadRequestException("orgRef does not match X-Kiorly-Org-Ref");
    if (b.product !== product) throw new BadRequestException({ code: "PRODUCT_MISMATCH", message: `This organisation is a ${product} provider` });
    await this.flag(tenantId, FLAGS[product].booking);
    if (!this.holds) throw new ConflictException({ code: "HOLDS_UNAVAILABLE", message: "Holds are not available" });
    const existing = await this.prisma.verticalHold.findUnique({ where: { holdRef: b.holdRef } });
    const type = await this.prisma.appointmentType.findFirst({ where: { id: b.serviceRef, tenantId, isActive: true, marketplaceBookable: true } });
    if (!type) throw new NotFoundException({ code: "SERVICE_NOT_FOUND", message: "Unknown service" });
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { baseCurrency: true, market: { select: { clinicalConfig: true } } } });
    const deposit = { minor: minor((type as { depositAmount?: Prisma.Decimal | null }).depositAmount ?? null), currency: tenant.baseCurrency ?? "EGP" };
    if (existing) {
      if (existing.tenantId !== tenantId) throw new ConflictException({ code: "HOLD_REF_REUSED", message: "holdRef already used" });
      return this.holdView(existing, deposit);
    }
    if (type.serviceLocation === "HOME") throw new BadRequestException({ code: "HOME_ADDRESS_REQUIRED", message: "Home visits are held through the marketplace home-visit flow, which carries the address" });
    if (product === "PHYSIO" && !directAccessAllowed(tenant.market?.clinicalConfig)) throw new BadRequestException({ code: "SERVICE_NOT_SELF_BOOKABLE", message: "Physiotherapy needs a doctor's referral in this market" });
    if (b.patientRef) await this.patient(tenantId, b.patientRef);
    let clinicianId = b.clinicianRef;
    if (!clinicianId) {
      const free = await this.freeSlots(tenantId, { serviceRef: b.serviceRef, from: b.startsAt, to: b.endsAt });
      clinicianId = free.items.find((x) => x.startsAt === new Date(b.startsAt).toISOString())?.clinicianRef;
      if (!clinicianId) throw new ConflictException({ code: "SLOT_UNAVAILABLE", message: "That time is no longer free" });
    }
    let slotHold: { id?: string; holdId?: string; expiresAt?: string | Date };
    try {
      slotHold = (await this.holds.createHold(client, { clinicId: type.clinicId!, clinicianId, typeId: type.id, startsAt: b.startsAt, endsAt: b.endsAt, externalRef: b.holdRef })) as never;
    } catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 409) throw new ConflictException({ code: "SLOT_UNAVAILABLE", message: "That time is no longer free" });
      throw e;
    }
    const sh = await this.prisma.slotHold.findUniqueOrThrow({ where: { externalRef: b.holdRef } });
    let createdHere = true;
    const h = await this.prisma.verticalHold.create({ data: { tenantId, holdRef: b.holdRef, slotHoldId: sh.id, product, serviceRef: type.id, clinicianId, startsAt: sh.startsAt, endsAt: sh.endsAt, patientRef: b.patientRef ?? null, expiresAt: sh.expiresAt } }).catch(async (e: unknown) => {
      createdHere = false;
      if ((e as { code?: string })?.code === "P2002") return this.prisma.verticalHold.findUniqueOrThrow({ where: { holdRef: b.holdRef } });
      throw e;
    });
    void slotHold;
    if (createdHere) {
      const patientId = h.patientRef ? await this.patient(tenantId, h.patientRef).catch(() => null) : null;
      await emitVerticalEvent(this.ve(), { tenantId, type: VERTICAL_EVENT.BOOKING_HELD, aggregateId: h.id, data: { holdId: h.holdRef, serviceRef: h.serviceRef, startsAt: h.startsAt.toISOString(), endsAt: h.endsAt.toISOString(), holdExpiresAt: h.expiresAt.toISOString(), channel: [HOLD_CHANNEL_KIORLY_APP, "WEB_WIDGET", "STAFF"].includes(b.channel) ? b.channel : HOLD_CHANNEL_KIORLY_APP, patientRef: patientId ?? undefined, ...(deposit.minor ? { depositRequiredMinor: deposit.minor, currency: deposit.currency } : {}) } });
    }
    return this.holdView(h, deposit);
  }

  /** S01 — confirm: books the appointment for the linked patient through the Clinic marketplace booking rules (exactly once: idempotent on the hold). */
  async confirmHold(client: PlatformIntegrationPrincipal, orgRef: string | undefined, holdId: string, patientRefIn?: string) {
    const { tenantId, product } = await this.org(orgRef);
    await this.flag(tenantId, FLAGS[product].booking);
    const h = await this.prisma.verticalHold.findFirst({ where: { OR: [{ id: holdId }, { holdRef: holdId }], tenantId } });
    if (!h) throw new NotFoundException({ code: "HOLD_NOT_FOUND", message: "Unknown hold" });
    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { baseCurrency: true } });
    const type = await this.prisma.appointmentType.findFirst({ where: { id: h.serviceRef, tenantId } });
    const deposit = { minor: minor((type as { depositAmount?: Prisma.Decimal | null } | null)?.depositAmount ?? null), currency: tenant.baseCurrency ?? "EGP" };
    if (h.status === "CONFIRMED") return this.holdView(h, deposit);
    if (h.status === "HELD" && h.expiresAt.getTime() < Date.now()) {
      const n = await this.prisma.verticalHold.updateMany({ where: { id: h.id, status: "HELD" }, data: { status: "EXPIRED" } });
      if (n.count) await emitVerticalEvent(this.ve(), { tenantId, type: VERTICAL_EVENT.BOOKING_HOLD_RESOLVED, aggregateId: h.id, data: { holdId: h.holdRef, outcome: "EXPIRED", resolvedAt: new Date().toISOString() } });
    }
    if (h.status !== "HELD" || h.expiresAt.getTime() < Date.now()) throw new ConflictException({ code: "HOLD_EXPIRED", message: "The hold expired" });
    const patientRef = h.patientRef ?? patientRefIn;
    if (!patientRef) throw new BadRequestException({ code: "PATIENT_REF_REQUIRED", message: "The hold has no patient" });
    const patientId = await this.patient(tenantId, patientRef);
    const p = await this.prisma.patient.findUniqueOrThrow({ where: { id: patientId }, select: { phone: true, firstNameEn: true, lastNameEn: true, firstNameAr: true, lastNameAr: true, gender: true } });
    if (!this.bookings) throw new ConflictException({ code: "BOOKING_UNAVAILABLE", message: "Booking is not available" });
    let booked: { appointmentId: string };
    try {
      booked = (await this.bookings.createBooking(client, `vertical-hold:${h.holdRef}`, { clinicId: type!.clinicId!, clinicianId: h.clinicianId, typeId: h.serviceRef, startsAt: h.startsAt.toISOString(), endsAt: h.endsAt.toISOString(), holdExternalRef: h.holdRef, patient: { phone: p.phone ?? "", firstNameEn: p.firstNameEn, lastNameEn: p.lastNameEn, firstNameAr: p.firstNameAr ?? undefined, lastNameAr: p.lastNameAr ?? undefined, gender: p.gender }, channel: "MARKETPLACE" })) as never;
    } catch (e) {
      if ((e as { status?: number }).status === 409) throw new ConflictException({ code: "SLOT_UNAVAILABLE", message: "That time is no longer free" });
      throw e;
    }
    const done = await this.prisma.verticalHold.updateMany({ where: { id: h.id, status: "HELD" }, data: { status: "CONFIRMED", bookingRef: booked.appointmentId, patientRef } });
    if (done.count) await emitVerticalEvent(this.ve(), { tenantId, type: VERTICAL_EVENT.BOOKING_HOLD_RESOLVED, aggregateId: h.id, data: { holdId: h.holdRef, outcome: "CONFIRMED", bookingRef: booked.appointmentId, resolvedAt: new Date().toISOString() } });
    return this.holdView(await this.prisma.verticalHold.findUniqueOrThrow({ where: { id: h.id } }), deposit);
  }

  // ---------------------------------------------------------------- S03 forms (outcome instruments)
  private instrumentFor(templateRef: string) {
    const m = /^instrument:([A-Z_]+)$/.exec(templateRef ?? "");
    const inst = m ? instrumentByCode(m[1]!) : null;
    if (!inst || !inst.selfCompletable) throw new NotFoundException({ code: "TEMPLATE_NOT_FOUND", message: "Unknown form template" });
    return inst;
  }

  /** S03 — the questionnaire as a form template (patient-completable instruments; items are the instrument's criteria, provider-chosen). */
  async formTemplate(orgRef: string | undefined, templateRef: string) {
    const { tenantId, product } = await this.org(orgRef);
    if (product !== "PHYSIO") throw new NotFoundException({ code: "TEMPLATE_NOT_FOUND", message: "Unknown form template" });
    await this.flag(tenantId, FLAGS[product].forms);
    const inst = this.instrumentFor(templateRef);
    const fields = inst.items.flatMap((it) => {
      if (it.kind === "choice") return [{ id: it.id.toLowerCase(), kind: "SINGLE_CHOICE", label: it.label, required: true, options: it.options.map((o) => ({ value: o.value, en: o.label.en, ar: o.label.ar })) }];
      if (it.kind === "number") return [{ id: it.id.toLowerCase(), kind: "NUMBER", label: it.label, required: !it.optional }];
      return Array.from({ length: it.max }, (_, k) => [
        { id: `${it.id}_${k + 1}_name`, kind: "TEXT", label: { en: `Activity ${k + 1}`, ar: `النشاط ${k + 1}` }, required: k < it.min },
        { id: `${it.id}_${k + 1}_rating`, kind: "NUMBER", label: { en: `Activity ${k + 1}: rating ${it.scaleMin}-${it.scaleMax}`, ar: `النشاط ${k + 1}: التقييم ${it.scaleMin}-${it.scaleMax}` }, required: k < it.min },
      ]).flat();
    });
    return { templateRef, version: inst.version, product, orgRef: tenantId, kind: "QUESTIONNAIRE", title: inst.name, fields, requiresSignature: false, status: "PUBLISHED", authoredBy: "PROVIDER" };
  }

  /** S03 — the patient's answers through Kiorly: digest checked, scored with the shared instruments, stored as a patient-completed outcome; idempotent on submissionId. */
  async submitForm(orgRef: string | undefined, templateRef: string, b: { submissionId: string; templateRef: string; templateVersion: number; orgRef: string; patientRef: string; channel: string; answers: Record<string, unknown>; answersSha256: string; submittedAt: string }) {
    const { tenantId, product } = await this.org(orgRef ?? b.orgRef);
    if (product !== "PHYSIO") throw new NotFoundException({ code: "TEMPLATE_NOT_FOUND", message: "Unknown form template" });
    await this.flag(tenantId, FLAGS[product].forms);
    const inst = this.instrumentFor(templateRef);
    if (b.templateRef !== templateRef || b.templateVersion !== inst.version) throw new BadRequestException({ code: "TEMPLATE_VERSION_MISMATCH", message: "The form changed; reload it" });
    const digest = createHash("sha256").update(canonicalJson(b.answers ?? {})).digest("hex");
    if (digest !== b.answersSha256) throw new BadRequestException({ code: "ANSWERS_DIGEST_MISMATCH", message: "answersSha256 does not match the answers" });
    const prior = await this.prisma.verticalFormSubmission.findUnique({ where: { submissionId: b.submissionId } });
    if (prior) {
      if (prior.tenantId !== tenantId || prior.answersSha256 !== digest) throw new ConflictException({ code: "SUBMISSION_ID_REUSED", message: "submissionId already used" });
      return { submissionId: prior.submissionId, answersSha256: prior.answersSha256 };
    }
    const patientId = await this.patient(tenantId, b.patientRef);
    const answers: Answers = {};
    for (const it of inst.items) {
      if (it.kind === "choice") answers[it.id] = String(b.answers[it.id.toLowerCase()] ?? "");
      else if (it.kind === "number") answers[it.id] = Number(b.answers[it.id.toLowerCase()]);
      else answers[it.id] = Array.from({ length: it.max }, (_, k) => ({ name: String(b.answers[`${it.id}_${k + 1}_name`] ?? "").trim(), rating: Number(b.answers[`${it.id}_${k + 1}_rating`]) })).filter((x) => x.name);
    }
    let r;
    try {
      r = scoreInstrument(inst, answers);
    } catch (e) {
      if (e instanceof InstrumentError) throw new BadRequestException({ code: e.code, message: e.message });
      throw e;
    }
    await this.prisma.$transaction(async (tx) => {
      const score = await tx.physioOutcomeScore.create({ data: { tenantId, patientId, instrument: inst.code, instrumentVersion: inst.version, answersJson: r.normalised as unknown as Prisma.InputJsonValue, score: new Prisma.Decimal(r.score), band: r.band, completedBy: "PATIENT" } });
      await tx.verticalFormSubmission.create({ data: { tenantId, submissionId: b.submissionId, templateRef, templateVersion: inst.version, patientId, channel: b.channel, answersSha256: digest, scoreId: score.id, submittedAt: new Date(b.submittedAt) } });
      await emitVerticalEvent(this.ve(), { tenantId, type: VERTICAL_EVENT.FORM_SUBMITTED, aggregateId: b.submissionId, data: { submissionId: b.submissionId, templateRef, templateVersion: inst.version, kind: "QUESTIONNAIRE", channel: "PATIENT_APP", patientRef: patientId, answersSha256: digest, submittedAt: new Date(b.submittedAt).toISOString() } }, tx);
      await emitVerticalEvent(this.ve(), { tenantId, type: VERTICAL_EVENT.ASSESSMENT_SCORED, aggregateId: score.id, data: { recordId: score.id, instrumentRef: inst.code, instrumentVersion: inst.version, completedBy: "PATIENT", patientRef: patientId, scoredAt: score.scoredAt.toISOString() } }, tx);
    }).catch(async (e: unknown) => {
      if ((e as { code?: string })?.code !== "P2002") throw e;
    });
    return { submissionId: b.submissionId, answersSha256: digest };
  }

  // ---------------------------------------------------------------- S16 plan acceptance
  /** S16 — the patient accepted the plan they read (version and estimate digest must still match: 409 PLAN_CHANGED). Idempotent per plan version. */
  async acceptPlan(orgRef: string | undefined, planRef: string, b: { planVersion: number; estimateSha256: string; acceptedAt: string; patientRef?: string }) {
    const { tenantId } = await this.org(orgRef);
    if (!b.patientRef) throw new BadRequestException({ code: "PATIENT_REF_REQUIRED", message: "patientRef is required" });
    const patientId = await this.patient(tenantId, b.patientRef);
    const current = (await this.plans(tenantId, b.patientRef)).items.find((x) => x.planRef === planRef);
    if (!current) throw new NotFoundException({ code: "PLAN_NOT_FOUND", message: "Unknown plan" });
    if (current.version !== b.planVersion || current.estimateSha256 !== b.estimateSha256) throw new ConflictException({ code: "PLAN_CHANGED", message: "The plan or estimate changed since the patient read it" });
    const at = new Date(b.acceptedAt);
    if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 5 * 60_000) throw new BadRequestException("acceptedAt must be a past time");
    await this.prisma.verticalPlanAcceptance.upsert({ where: { planRef_planVersion: { planRef, planVersion: b.planVersion } }, create: { tenantId, planRef, planVersion: b.planVersion, estimateSha256: b.estimateSha256, patientId, acceptedAt: at }, update: {} }).catch(async (e: unknown) => {
      if ((e as { code?: string })?.code !== "P2002") throw e;
    });
    await this.audit.recordEvent({ tenantId, actorId: null, clinicId: null, action: "plan.accepted_by_patient", resource: "Plan", resourceId: planRef, metadata: { version: b.planVersion } });
    return { ok: true };
  }
}

