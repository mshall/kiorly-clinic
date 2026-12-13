import { Injectable, Logger, Optional } from "@nestjs/common";
import { providerOnboarding as po, providerOnboardingWorkflow as wf } from "@kiorly/engines";
import { UserRole } from "@prisma/client";
import { AuditService } from "../../audit/audit.service";
import { activePacksFor, FeatureFlagsService } from "../../feature-flags/feature-flags-public";
import { PrismaService } from "../../prisma/prisma.service";
import { clinicOrganizationType, clinicVerticals } from "../provider-policy";
import { PrismaOnboardingStore } from "./onboarding-record.store";
import { MockProviderApplicationPort, ProviderApplicationPort, type ContractGate } from "./provider-application.port";

/** Wave 3 gate (pending contracts; see Docs/WAVE3_CLINIC_ONBOARDING.md). OFF: nothing is created or changed and onboarding works exactly as today. */
export const ONBOARDING_ENGINE_FLAG = "clinic.onboarding_engine";

export type CredentialChange = "SUBMITTED" | "VERIFIED" | "REJECTED" | "EXPIRED" | "REVOKED";

export type ApplicationSummary = {
  applicationId: string;
  status: wf.OnboardingRecord["status"];
  policyVersion: string;
  verificationMode: wf.OnboardingRecord["verificationMode"];
  tasks: Array<{ key: string; kind: "DOCUMENT" | "CREDENTIAL"; mandatory: boolean; status: string; capabilities: string[] }>;
  gates: po.ActivationGates;
  gateReasons: po.ActivationDecision["reasons"];
  restrictedCapabilities: string[];
  /** How the record reaches Kiorly's saved application (OB-09): LIVE (signed API) or MOCK (tests, development, not configured). */
  platformMirror: "MOCK" | "LIVE";
  /** Kiorly's server-side decision (OB-11): the application there and its activation gates, as last read; null before the first sync. */
  platform: { applicationId: string | null; gates: ContractGate[]; syncedAt: string | null; error: string | null };
};

const RESYNC_MS = 10 * 60_000;

/**
 * Wave 3: the organisation's onboarding state and gates live in the engines 0.14.0 durable workflow, the ONE state machine (no Clinic-local copy):
 * every change goes through `providerOnboardingWorkflow.apply` with optimistic concurrency (OnboardingWorkflow.dispatch), and gates come from the
 * engine's activationDecision. The Clinic records only what its own people decided (PA-03 human review of the principal clinician's licence);
 * Kiorly-held facts (agreements, subscription, payouts) and go-live stay with Kiorly (wave 2). Every call is a no-op while the flag is OFF, and a
 * failure never breaks the verification flow that called it (logged and audited).
 */
@Injectable()
export class ClinicOnboardingWorkflowService {
  private readonly log = new Logger(ClinicOnboardingWorkflowService.name);
  private readonly port: ProviderApplicationPort;
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, @Optional() private readonly flags?: FeatureFlagsService, @Optional() port?: ProviderApplicationPort) {
    this.port = port ?? new MockProviderApplicationPort();
  }

  async enabled(tenantId: string): Promise<boolean> {
    return this.flags ? this.flags.isEnabled(tenantId, ONBOARDING_ENGINE_FLAG) : false; // no flag service: OFF
  }

  private flow(tenantId: string) {
    return new wf.OnboardingWorkflow(new PrismaOnboardingStore(this.prisma, tenantId), (r) => po.packFor(r.countryCode));
  }

  /** The organisation's record, created on first use from its market's policy (verticals and organisation type as OB-23 classifies them). */
  async ensure(tenantId: string): Promise<wf.OnboardingRecord> {
    const existing = await this.prisma.providerOnboardingRecord.findUnique({ where: { tenantId } });
    if (existing) return existing.recordJson as unknown as wf.OnboardingRecord;
    const t = await this.prisma.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { edition: true, nurseTenantKind: true, market: { select: { code: true } }, _count: { select: { clinics: true } } },
    });
    const staff = await this.prisma.user.count({ where: { tenantId, deletedAt: null, isTenantOwner: false } });
    const packs = await activePacksFor(this.prisma, tenantId);
    const edition = t.edition === "NURSE" ? "NURSE" : "CLINIC";
    const pack = po.packFor(t.market?.code ?? "", new Date().toISOString().slice(0, 10)); // unknown market fails closed (PolicyPackError)
    const rec = wf.createRecord({
      applicationId: `kiorly-clinic:${tenantId}`, orgRef: tenantId, countryCode: pack.countryCode,
      verticals: clinicVerticals({ edition, physioPack: packs.includes("pack_physio") }),
      organizationType: clinicOrganizationType({ edition, nurseKind: t.nurseTenantKind === "AGENCY" ? "AGENCY" : t.nurseTenantKind === "SOLO" ? "SOLO" : null, clinicCount: t._count.clinics, hasStaff: staff > 0 }),
      operatingMode: "KIORLY_STANDALONE", verificationMode: "FIXTURE", at: new Date().toISOString(), by: "kiorly-clinic",
    }, pack);
    const saved = await this.flow(tenantId).create(rec);
    await this.syncPlatform(tenantId, saved);
    return saved;
  }

  /** The principal clinician: the owner when they are a clinician (solo doctor or nurse), else none (each clinician is restricted on their own). */
  async isPrincipal(tenantId: string, userId: string): Promise<boolean> {
    const u = await this.prisma.user.findFirst({ where: { id: userId, tenantId }, select: { isTenantOwner: true, role: true, additionalRoles: true } });
    if (!u?.isTenantOwner) return false;
    const clinical: UserRole[] = [UserRole.PHYSICIAN, UserRole.NURSE];
    return clinical.includes(u.role) || u.additionalRoles.some((r) => clinical.includes(r));
  }

  /** One engine command. A revision conflict (another API instance wrote first) is retried with a short random backoff; the command is idempotent. */
  private async dispatch(tenantId: string, r: wf.OnboardingRecord, key: string, by: string, command: wf.Command): Promise<wf.OnboardingRecord> {
    const e = { idempotencyKey: key, at: new Date().toISOString(), by, command };
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.flow(tenantId).dispatch(r.applicationId, e);
      } catch (err) {
        if ((err as { code?: string }).code !== "REVISION_CONFLICT" || attempt >= 6) throw err;
        await new Promise((res) => setTimeout(res, 10 + Math.floor(Math.random() * 40) * (attempt + 1)));
      }
    }
  }

  /** Changes of one organisation run one after another inside this process (the revision check still guards other instances). */
  private readonly queues = new Map<string, Promise<unknown>>();
  private serialised<T>(tenantId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(tenantId) ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(fn);
    const tail = run.catch(() => undefined);
    this.queues.set(tenantId, tail);
    void tail.then(() => { if (this.queues.get(tenantId) === tail) this.queues.delete(tenantId); });
    return run;
  }

  /**
   * A change to the principal clinician's licence (PRVER). Documents and the credential move through the engine's task states; VERIFIED only with the
   * person who reviewed it; a lapse or revocation is CREDENTIAL_LAPSED (the engine restricts only the capabilities that credential backs).
   */
  async onPrincipalCredential(tenantId: string, userId: string, change: CredentialChange, ctx: { actorId: string; eventRef: string }): Promise<void> {
    return this.serialised(tenantId, () => this.applyPrincipalCredential(tenantId, userId, change, ctx));
  }

  private async applyPrincipalCredential(tenantId: string, userId: string, change: CredentialChange, ctx: { actorId: string; eventRef: string }): Promise<void> {
    try {
      if (!(await this.enabled(tenantId)) || !(await this.isPrincipal(tenantId, userId))) return;
      let r = await this.ensure(tenantId);
      const creds = Object.values(r.tasks).filter((t) => t.kind === "CREDENTIAL" && t.mandatory);
      const keys = [...new Set(creds.flatMap((c) => [...c.dependsOn, c.key]))].filter((k) => r.tasks[k]); // evidence documents first, then the credential
      const step = async (taskKey: string, to: po.TaskStatus, verifier?: { kind: "PERSON"; ref: string }) => {
        const cur = r.tasks[taskKey]!.status;
        if (cur === to) return;
        r = await this.dispatch(tenantId, r, `${ctx.eventRef}:${taskKey}:${to}`, ctx.actorId, { type: "TASK", taskKey, to, ...(verifier ? { verifier } : {}) });
      };
      if (change === "SUBMITTED") {
        if (r.status === "DRAFT") r = await this.dispatch(tenantId, r, `${ctx.eventRef}:app:SUBMITTED`, ctx.actorId, { type: "TRANSITION", to: "SUBMITTED", reason: "clinician submitted the licence" });
        for (const k of keys) if (["REQUIRED", "UNVERIFIED", "REJECTED", "EXPIRED", "REVOKED"].includes(r.tasks[k]!.status)) await step(k, "SUBMITTED");
      } else if (change === "VERIFIED") {
        for (const k of keys) {
          if (["REQUIRED", "UNVERIFIED", "REJECTED", "EXPIRED", "REVOKED"].includes(r.tasks[k]!.status)) await step(k, "SUBMITTED");
          if (r.tasks[k]!.status === "SUBMITTED") await step(k, "PROCESSING");
          if (r.tasks[k]!.status === "PROCESSING") await step(k, "VERIFIED", { kind: "PERSON", ref: ctx.actorId });
        }
      } else if (change === "REJECTED") {
        for (const k of keys) if (["SUBMITTED", "PROCESSING"].includes(r.tasks[k]!.status)) await step(k, "REJECTED");
      } else {
        for (const c of creds) r = await this.dispatch(tenantId, r, `${ctx.eventRef}:${c.key}:${change}`, ctx.actorId, { type: "CREDENTIAL_LAPSED", taskKey: c.key, to: change });
      }
      await this.syncPlatform(tenantId, r);
    } catch (e) {
      this.log.warn(`onboarding workflow (${change}) not applied: ${e instanceof Error ? e.message.slice(0, 160) : "error"}`);
      await this.audit.recordEvent({ tenantId, actorId: ctx.actorId, clinicId: null, action: "onboarding.workflow_failed", resource: "ProviderOnboardingRecord", resourceId: null, metadata: { change, code: (e as { code?: string }).code ?? "ERROR" } });
    }
  }

  /**
   * Mirror the record to Kiorly's saved application and keep the server-side gates it returns. Never throws: a failure keeps the last known result
   * and records an error code (no PHI), and the next change or the next ON-04 view (after 10 minutes) tries again.
   */
  async syncPlatform(tenantId: string, record: wf.OnboardingRecord): Promise<void> {
    const row = await this.prisma.providerOnboardingRecord.findUnique({ where: { tenantId }, select: { platformApplicationId: true } });
    try {
      const r = await this.port.sync({ orgRef: tenantId, record, platformApplicationId: row?.platformApplicationId ?? null });
      await this.prisma.providerOnboardingRecord.update({ where: { tenantId }, data: { platformApplicationId: r.platformApplicationId, platformGatesJson: r.gates as unknown as object, platformSyncedAt: new Date(), platformSyncError: null } });
    } catch (e) {
      const code = ((e as { code?: string }).code ?? "SYNC_FAILED").slice(0, 60);
      this.log.warn(`provider application sync failed: ${code}`);
      await this.prisma.providerOnboardingRecord.update({ where: { tenantId }, data: { platformSyncError: code } }).catch(() => undefined);
    }
  }

  /** The record as ON-04 shows it (status, tasks, engine gates and reasons), or null while the flag is OFF. */
  async summary(tenantId: string): Promise<ApplicationSummary | null> {
    if (!(await this.enabled(tenantId))) return null;
    const r = await this.ensure(tenantId);
    let row = await this.prisma.providerOnboardingRecord.findUnique({ where: { tenantId }, select: { platformApplicationId: true, platformGatesJson: true, platformSyncedAt: true, platformSyncError: true } });
    if (!row?.platformSyncedAt || Date.now() - row.platformSyncedAt.getTime() > RESYNC_MS) {
      await this.syncPlatform(tenantId, r);
      row = await this.prisma.providerOnboardingRecord.findUnique({ where: { tenantId }, select: { platformApplicationId: true, platformGatesJson: true, platformSyncedAt: true, platformSyncError: true } });
    }
    const pack = po.packFor(r.countryCode);
    const draft = wf.toDraft(r);
    const d = po.activationDecision(draft, po.assessRisk(draft, pack), pack);
    return {
      applicationId: r.applicationId, status: r.status, policyVersion: r.policyVersion, verificationMode: r.verificationMode,
      tasks: Object.values(r.tasks).map((t) => ({ key: t.key, kind: t.kind, mandatory: t.mandatory, status: t.status, capabilities: t.capabilities })),
      gates: d.gates, gateReasons: d.reasons, restrictedCapabilities: r.restrictedCapabilities, platformMirror: this.port.mode,
      platform: { applicationId: row?.platformApplicationId ?? null, gates: (row?.platformGatesJson as ContractGate[] | null) ?? [], syncedAt: row?.platformSyncedAt?.toISOString() ?? null, error: row?.platformSyncError ?? null },
    };
  }
}
