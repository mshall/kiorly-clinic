import { BadRequestException, ConflictException, Injectable, Optional } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { PLAN_GATED_FEATURE_FLAGS } from "../entitlements/plans-matrix";
import { EntitlementsService } from "../entitlements/entitlements.service";
import { entitlementTruthy, parseEntitlementValue } from "../entitlements/entitlement-value";
import {
  CLINIC_FLAG_KEYS,
  EXTERNAL_PARENT_FLAG_KEYS,
  getFlagDefinition,
  isKnownFeatureFlagKey,
  isLegacyFeatureFlagKey,
  type FeatureFlagKey,
  type FlagClass,
  type FlagScopeName,
} from "./feature-flag-keys";
import { resolveFlag, type FlagBlockedBy, type FlagResolution, type FlagValue } from "./feature-flag-resolution";
import type { SnapshotFlag } from "./kiorly-flag-snapshot";
import { holdExpiredOffEnabled, isLocallyOff } from "./flag-local-off";
import { unmanagedUnlockEnvDeclared } from "./unmanaged-env-declaration";
import { managedKeysForEnv } from "./managed-keys";
import { isMfaGatedFlag, launchStateOpen } from "./launch-state";
import { MarketplaceFlagSnapshotService } from "./kiorly-flag-snapshot.service";

export type FeatureFlagLayerView = {
  key: string;
  description: string;
  descriptionAr: string;
  class: FlagClass;
  scopes: FlagScopeName[];
  dependsOn: string[];
  launchLocked: boolean;
  /** Launch-locked flag that is ON in every scope but has no gate evidence yet ("ON · awaiting gate"). */
  awaitingGate: boolean;
  globalEnabled: boolean;
  marketEnabled: boolean | null;
  tenantEnabled: boolean | null;
  effective: boolean;
  /** Which rule decided the effective value. */
  source: FlagResolution["source"];
  /** True when the Kiorly control plane is the authority (platform/market layers are read-only mirrors). */
  managed: boolean;
};

export type FlagEvaluation = FlagResolution & { key: string };

type EvalContext = {
  tenantId: string | null;
  marketCode: string | null;
  planEntitlements: Record<string, unknown> | null;
  legacyGlobal: Map<string, boolean>;
  legacyMarket: Map<string, boolean | null>;
  legacyTenant: Map<string, boolean | null>;
  /** ADR-031 — organization edition; nurse.* keys are effective only for NURSE tenants. Undefined when not loaded (unit-test stubs). */
  edition?: string | null;
  /**
   * contracts 1.56.0 orgScope packs: specialty packs the organisation has explicitly enabled (an unexpired, truthy tenant entitlement override such as
   * pack_physio). A pack merely included in the plan (Enterprise includes pack_physio) does NOT count, so general clinics on any plan see no change.
   */
  activePacks?: readonly string[];
};

const EMPTY_CTX: EvalContext = {
  tenantId: null,
  marketCode: null,
  planEntitlements: null,
  legacyGlobal: new Map(),
  legacyMarket: new Map(),
  legacyTenant: new Map(),
};

@Injectable()
export class FeatureFlagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
    @Optional() private readonly snapshots?: MarketplaceFlagSnapshotService,
  ) {}

  /** True when Kiorly is the authority for platform/market flag values (FF05 read-only mode). Per-key snapshot mode (G4) is not whole-deployment managed. */
  isManaged(): boolean {
    if (managedKeysForEnv().size > 0) return false;
    return this.snapshots?.isManaged() ?? false;
  }

  snapshotMeta() {
    return this.snapshots?.meta() ?? null;
  }

  async isEnabled(tenantId: string, key: FeatureFlagKey | string): Promise<boolean> {
    return (await this.evaluate(tenantId, key)).effective;
  }

  /** Tenant orgs: platform ∧ market ∧ org. Platform users without tenantId: global master only. */
  async isEnabledForUser(tenantId: string | null | undefined, key: FeatureFlagKey | string): Promise<boolean> {
    return (await this.evaluate(tenantId ?? null, key)).effective;
  }

  /** Full evaluation (rules 1–7) with the deciding source/scope, used by the 403 FEATURE_DISABLED guard. */
  async evaluate(tenantId: string | null, key: string): Promise<FlagEvaluation> {
    if (!isKnownFeatureFlagKey(key) && !(EXTERNAL_PARENT_FLAG_KEYS as readonly string[]).includes(key)) {
      return { key, effective: false, source: "global", scope: "global" };
    }
    let ctx = tenantId ? await this.loadContext(tenantId, [key]) : EMPTY_CTX;
    if (!ctx.tenantId) {
      // Platform users without a tenant: global master only.
      const globals = await this.prisma.featureFlag.findMany({ where: { key: { in: [...CLINIC_FLAG_KEYS] } } });
      ctx = { ...EMPTY_CTX, legacyGlobal: new Map(globals.map((g) => [g.key, g.enabled])) };
    }
    return { key, ...this.evalKey(ctx, key, []) };
  }

  /**
   * Launch-locked specialty templates: hidden when a Kiorly snapshot exists AND (it marks the specialty flag
   * gate-unsatisfied, or the flag is switched OFF for this scope). No snapshot (local dev, fresh deploy) or a
   * snapshot that does not carry the flag at all => visible (dev defaults show them).
   */
  async isSpecialtyTemplateVisible(tenantId: string, specialtyFlagKey: string): Promise<boolean> {
    // Q-440 G4: in per-key snapshot mode only listed keys use the snapshot; every other key keeps today's unmanaged behaviour.
    const perKey = managedKeysForEnv();
    if (perKey.size > 0 && !perKey.has(specialtyFlagKey)) return unmanagedUnlockEnvDeclared() || launchStateOpen();
    // Unmanaged and no snapshot: visible only in a declared test environment (D-C); undeclared/pilot/production stays hidden.
    // A listed key in per-key mode is snapshot-authoritative: absent/cold snapshot stays OFF (hidden).
    if (!this.snapshots?.getSnapshot()) return perKey.size > 0 ? false : !(this.snapshots?.isManaged() ?? false) && (unmanagedUnlockEnvDeclared() || launchStateOpen());
    if (this.snapshots.holdsLaunchLockedOff()) return false;
    const snap = this.snapshots.getFlag(specialtyFlagKey);
    if (!snap) return true;
    if (snap.launchLocked && snap.gateSatisfied !== true) return false;
    const ctx = await this.loadContext(tenantId, [specialtyFlagKey]);
    const { g, m, o } = this.layerValues(ctx, specialtyFlagKey);
    return g !== "OFF" && m !== "OFF" && o !== "OFF";
  }

  async listForTenant(tenantId: string): Promise<FeatureFlagLayerView[]> {
    const keys = this.listedKeys();
    const ctx = await this.loadContext(tenantId, keys);
    if (!ctx.tenantId) return [];
    return keys.map((key) => this.toView(ctx, key, true));
  }

  async listForMarket(marketId: string): Promise<FeatureFlagLayerView[]> {
    const market = await this.prisma.market.findUnique({ where: { id: marketId }, include: { featureFlags: true } });
    if (!market) return [];
    const globals = await this.prisma.featureFlag.findMany({ where: { key: { in: [...CLINIC_FLAG_KEYS] } } });
    const ctx: EvalContext = {
      ...EMPTY_CTX,
      marketCode: market.code,
      legacyGlobal: new Map(globals.map((g) => [g.key, g.enabled])),
      legacyMarket: new Map(
        CLINIC_FLAG_KEYS.map((k) => {
          const row = market.featureFlags.find((f) => f.key === k);
          return [k, row ? row.enabled : this.marketDefaultFromJson(market.featureDefaults, k)] as const;
        }),
      ),
    };
    return this.listedKeys().map((key) => this.toView(ctx, key, false));
  }

  /** Platform → Overview rows: global layer per flag (mirrors the snapshot when managed). */
  async listGlobal(): Promise<FeatureFlagLayerView[]> {
    const globals = await this.prisma.featureFlag.findMany({ where: { key: { in: [...CLINIC_FLAG_KEYS] } } });
    const ctx: EvalContext = { ...EMPTY_CTX, legacyGlobal: new Map(globals.map((g) => [g.key, g.enabled])) };
    return this.listedKeys().map((key) => this.toView(ctx, key, false));
  }

  async setTenantFlag(tenantId: string, key: string, enabled: boolean) {
    const def = getFlagDefinition(key);
    if (!def) throw new BadRequestException("Unknown feature flag key");
    if (!def.scopes.includes("org")) {
      throw new BadRequestException("This flag cannot be switched at organization scope");
    }
    const row = await this.prisma.tenantFeatureFlag.upsert({
      where: { tenantId_key: { tenantId, key } },
      create: { tenantId, key, enabled, description: def.descriptionEn },
      update: { enabled },
    });
    if (key === "whatsapp_reminders") {
      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: { whatsAppRemindersEnabled: enabled },
      });
    }
    // Local org switch: let flag-derived state (listing status) recompute immediately.
    await this.snapshots?.notifyChanged([
      { key, scope: "org", scopeId: tenantId, from: enabled ? "OFF" : "INHERIT", to: enabled ? "INHERIT" : "OFF" },
    ]);
    return row;
  }

  async setMarketFlag(marketId: string, key: string, enabled: boolean) {
    const def = getFlagDefinition(key);
    if (!def) throw new BadRequestException("Unknown feature flag key");
    this.assertNotManaged();
    return this.prisma.marketFeatureFlag.upsert({
      where: { marketId_key: { marketId, key } },
      create: { marketId, key, enabled, description: def.descriptionEn },
      update: { enabled },
    });
  }

  /** FF05: platform/market writes are rejected when Kiorly is the authority. */
  assertNotManaged(): void {
    if (this.isManaged()) {
      throw new ConflictException({
        statusCode: 409,
        code: "FLAG_MANAGED_BY_KIORLY",
        message: "Feature flags are managed in the Kiorly super admin.",
      });
    }
  }

  async allowedTransferChannels(tenantId: string): Promise<Set<string>> {
    const { resolveTenantTransferCollectionContext } = await import("../common/market-transfer-context");
    const ctx = await resolveTenantTransferCollectionContext(this.prisma, this, tenantId);
    return ctx.allowedTransferChannels;
  }

  // ---- internals -------------------------------------------------------------------------------------------------

  private listedKeys(): string[] {
    const fromSnapshot = (this.snapshots?.getSnapshot()?.flags ?? [])
      .map((f) => f.key)
      .filter((k) => getFlagDefinition(k) && !CLINIC_FLAG_KEYS.includes(k));
    return [...CLINIC_FLAG_KEYS, ...fromSnapshot];
  }

  private async loadContext(tenantId: string, keys: string[]): Promise<EvalContext> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { market: { include: { featureFlags: true } }, tenantFeatureFlags: true },
    });
    if (!tenant) return EMPTY_CTX;
    const globals = await this.prisma.featureFlag.findMany({ where: { key: { in: [...CLINIC_FLAG_KEYS] } } });
    const legacyTenant = new Map<string, boolean | null>();
    for (const k of new Set([...keys, ...CLINIC_FLAG_KEYS])) {
      const row = tenant.tenantFeatureFlags.find((f) => f.key === k);
      let v: boolean | null = row ? row.enabled : null;
      if (k === "whatsapp_reminders" && row == null) v = tenant.whatsAppRemindersEnabled;
      legacyTenant.set(k, v);
    }
    const legacyMarket = new Map<string, boolean | null>();
    for (const k of CLINIC_FLAG_KEYS) {
      const row = tenant.market?.featureFlags.find((f) => f.key === k);
      legacyMarket.set(k, row ? row.enabled : this.marketDefaultFromJson(tenant.market?.featureDefaults, k));
    }
    const ent = await this.entitlements.resolve(tenantId);
    const activePacks = await activePacksFor(this.prisma, tenantId);
    return {
      tenantId,
      edition: (tenant as { edition?: string }).edition,
      activePacks,
      marketCode: tenant.market?.code ?? null,
      planEntitlements: (ent?.entitlements as Record<string, unknown> | undefined) ?? null,
      legacyGlobal: new Map(globals.map((g) => [g.key, g.enabled])),
      legacyMarket,
      legacyTenant,
    };
  }

  private layerValues(ctx: EvalContext, key: string): { g: FlagValue; m: FlagValue; o: FlagValue; snap?: SnapshotFlag } {
    const snapState = this.snapshots?.getSnapshot() ?? null;
    // Q-440 G4: in per-key snapshot mode only the listed keys read the snapshot; every other key uses the unmanaged layers as today.
    const perKey = managedKeysForEnv();
    const useSnapshots = perKey.size > 0 ? perKey.has(key) : snapState !== null;
    const snap = useSnapshots ? this.snapshots?.getFlag(key) : undefined;
    const toVal = (b: boolean | null | undefined): FlagValue => (b === false ? "OFF" : b === true ? "ON" : null);
    // AH-C4 G5: a kill switch (OFF) stays OFF past its expiresAt until a newer verified snapshot lifts it; the origin sweep already reverts
    // expired OFFs online. Default (V20.2 s11): held while the snapshot cannot be confirmed (outage); KIORLY_FLAGS_HOLD_EXPIRED_OFF=1 always, =0 never.
    const live = (() => {
      if (holdExpiredOffEnabled(this.snapshots?.cacheState())) return true;
      const exp = snap?.expiresAt ? Date.parse(snap.expiresAt) : NaN;
      return !(Number.isFinite(exp) && exp <= Date.now());
    })();

    let g: FlagValue = null;
    let m: FlagValue = null;
    if (useSnapshots) {
      if (snap && live) {
        if (snap.values.global === "OFF") g = "OFF";
        const code = ctx.marketCode?.toUpperCase();
        if (code && Object.entries(snap.values.markets ?? {}).some(([k, v]) => k.toUpperCase() === code && v === "OFF")) {
          m = "OFF";
        }
      }
    } else if (CLINIC_FLAG_KEYS.includes(key)) {
      // Unmanaged / no snapshot yet: the pre-v2 local platform and market layers still apply.
      if (ctx.legacyGlobal.get(key) === false) g = "OFF";
      m = toVal(ctx.legacyMarket.get(key));
    }

    // AH-C4 G6: operator break-glass, narrows only (OFF), names only, no effect when unset.
    if (isLocallyOff(key)) g = "OFF";

    // Organization scope: snapshot OFF for this org ∨ the org admin's own switch (org-scope flags only).
    let o: FlagValue = toVal(ctx.legacyTenant.get(key));
    if (useSnapshots && snap && live && ctx.tenantId && snap.values.orgs?.[ctx.tenantId] === "OFF") o = "OFF";
    return { g, m, o, snap };
  }

  private evalKey(ctx: EvalContext, key: string, path: string[]): FlagResolution {
    if (path.includes(key)) return { effective: false, source: "dependency", scope: "global", blockedParent: key };
    const def = getFlagDefinition(key);
    // ADR-031: nurse.* capabilities exist only inside the Nurse edition. A Clinic-edition org is never "OFF at global", it simply is not a Nurse org.
    if (def?.edition === "NURSE" && ctx.tenantId && ctx.edition !== undefined && ctx.edition !== def.edition) {
      return { effective: false, source: "org", scope: "org", outOfOrgScope: true };
    }
    const { g, m, o, snap } = this.layerValues(ctx, key);

    const entKey = isLegacyFeatureFlagKey(key) ? PLAN_GATED_FEATURE_FLAGS[key] : undefined;
    const planEntitled =
      !entKey || !ctx.planEntitlements ? true : entitlementTruthy(ctx.planEntitlements[entKey] as never);

    // contracts 1.56.0 orgScope, in the contracts' order (after global/market/org OFF and plan, before the gate): Nurse-edition and physiotherapy-pack
    // features are OFF for every other organisation (general clinics) and with no organisation (fail closed)
    if (def?.orgScope && g !== "OFF" && m !== "OFF" && o !== "OFF" && planEntitled && !orgInScope(def.orgScope, ctx)) {
      return { effective: false, source: "org", scope: "org", outOfOrgScope: true };
    }

    // Founder 14 Dec 2026: unmanaged AWS/local (no control-plane snapshot) defaults product
    // launch-locked flags ON so the pilot ships enabled. AI / Pay / acquisition / counsel stay locked.
    // Q-440 G4: in per-key snapshot mode a listed key is snapshot-authoritative; every other key is treated as unmanaged (today's behaviour),
    // even when a control-plane URL is configured or a snapshot is held in memory.
    const perKey = managedKeysForEnv();
    const perKeyMode = perKey.size > 0;
    const listed = perKeyMode && perKey.has(key);
    const snapState = perKeyMode ? (listed ? (this.snapshots?.getSnapshot() ?? null) : null) : (this.snapshots?.getSnapshot() ?? null);
    let launchLocked = (def?.launchLocked ?? false) || snap?.launchLocked === true;
    let gateSatisfied = snap?.gateSatisfied === true;
    // Stage-1 last-known-good cache: the unmanaged unlock applies ONLY to a deployment with no control plane configured. A managed
    // deployment that cold-starts with no snapshot and no cache (or whose cache is older than the staleness bound) keeps launch-locked OFF.
    const managed = perKeyMode ? listed : (this.snapshots?.isManaged() ?? false);
    // G4: a listed key is authoritative to the signed snapshot; a missing/cold snapshot never opens an ordinary key either.
    if (listed && !snap) { launchLocked = true; gateSatisfied = false; }
    // D-C: only an explicitly declared non-production test environment (KIORLY_ENV / ENV_TAG) may open launch-locked flags; undeclared, pilot and production stay closed.
    // Live/pilot: opened only by a signed launch state from the release evaluator (all G01-G20 PASS + recorded founder approval), never for MFA-gated flags.
    if (!snapState && !managed && def?.launchLocked && (unmanagedUnlockEnvDeclared() || (!isMfaGatedFlag(def) && launchStateOpen())) && this.unmanagedProductUnlock(key, def)) {
      launchLocked = false;
      gateSatisfied = true;
    }
    if (launchLocked && this.snapshots?.holdsFlagOff(snap, def ? isMfaGatedFlag(def) : false)) gateSatisfied = false;
    this.snapshots?.noteServedFromCache();
    const deps = (def?.dependsOn ?? snap?.dependsOn ?? []);
    const parents = deps.map((p) => {
      const r = this.evalKey(ctx, p, [...path, key]);
      return { key: p, effective: r.effective, blockedBy: r.source as FlagBlockedBy, scope: r.scope };
    });
    return resolveFlag({
      globalValue: g,
      marketValue: m,
      orgValue: o,
      planEntitled,
      launchLocked,
      gateSatisfied,
      parents,
    });
  }

  /**
   * Enterprise Launch V2 §08B — product capabilities default ON on unmanaged AWS TEST / local
   * (no control-plane snapshot). Explicit admin OFF in DB layers still wins via resolveFlag.
   *
   * Safeguards stay locked: AI, live Pay routes, live messaging send, counsel-gated clinical
   * outbound events, and production-activation style gates. Feature ON never asserts a
   * payment credential or sends live money/messages.
   */
  static readonly UNMANAGED_DEFAULT_ON = new Set([
    "clinic.ops_depth_v4",
    "clinic.branch_hours_v2",
    "clinic.patient_profile_v2",
    "clinic.insurance_v2",
    "clinic.invoice_lifecycle",
    "clinic.accountant_export",
    "clinic.credential_expiry_v2",
    "clinic.data_retention_v2",
    "clinic.workflow_automation",
    "clinic.prearrival_checkin",
    "clinic.queue_display_v2",
    "clinic.onboarding_provider_policy",
    "clinic.onboarding_engine",
    "clinic.credential_events",
    "clinic.org_import_receiver",
    // §08B named enterprise / growth product surfaces (TEST unmanaged)
    "clinic.enterprise_org",
    "clinic.patient_crm_v1",
    "clinic.enterprise_mpi",
    "clinic.enterprise_interop",
    "clinic.business_growth_v1",
    "clinic.migration_hub_v1",
    // 22 Dec 2026 founder instruction ("turn ALL flags on automatically"): product flags gated only by a founder approval.
    // Unmanaged deployments only; a managed deployment still needs the gate evidence (MFA step-up write in the Control Center).
    "clinic.free_forever_v1",
    "clinic.passport_portal_v1",
    "clinic.passport_signin_v1",
    "clinic.passport_identity_v1",
    "clinic.passport_consent_v1",
    "clinic.passport_v2_g2",
    "clinic.passport_v2_commerce_v1",
    "platform.i18n_fr",
    "platform.i18n_es",
  ]);

  /** Keys that must remain launch-locked OFF even when unmanaged (independent safeguards). */
  static readonly UNMANAGED_KEEP_LOCKED = new Set([
    "clinic.ai_scribe",
    "clinic.whatsapp_ai_receptionist",
    "clinic.health_twin_marks",
    "clinic.kiorly_pay_gateway",
    "clinic.kiorly_pay_deposits",
    "clinic.pay_collections",
    "clinic.session_plans",
    "dental.kiorly_pay",
    "dental.messaging",
    "dental.comms_via_hub",
    "clinic.comms_via_hub",
    "clinic.continuity_events",
    "clinic.rx_clarification",
    "clinic.agency_requests",
    "clinic.direct_site_api_v1", // W104: new authentication scope, security-sensitive access: never swept on, even unmanaged
  ]);

  private unmanagedProductUnlock(key: string, def: { class: string; gate: string | null }): boolean {
    if (FeatureFlagsService.UNMANAGED_KEEP_LOCKED.has(key)) return false;
    if (def.class === "AI") return false;
    if (FeatureFlagsService.UNMANAGED_DEFAULT_ON.has(key)) return true;
    // Module-class product capabilities default ON unmanaged (08B); Launch-locked stay
    // gated unless explicitly listed above.
    return def.class === "Module" || def.class === "Commercial";
  }

  private toView(ctx: EvalContext, key: string, forTenant: boolean): FeatureFlagLayerView {
    const def = getFlagDefinition(key)!;
    const { g, m, o } = this.layerValues(ctx, key);
    const res = this.evalKey(ctx, key, []);
    return {
      key,
      description: def.descriptionEn,
      descriptionAr: def.descriptionAr,
      class: def.class,
      scopes: [...def.scopes],
      dependsOn: [...def.dependsOn],
      launchLocked: def.launchLocked,
      awaitingGate: def.launchLocked && res.source === "gate",
      globalEnabled: g !== "OFF",
      marketEnabled: m === "OFF" ? false : m === "ON" ? true : null,
      tenantEnabled: forTenant ? (o === "OFF" ? false : o === "ON" ? true : null) : null,
      effective: res.effective,
      source: res.source,
      managed: this.isManaged(),
    };
  }

  private marketDefaultFromJson(featureDefaults: unknown, key: string): boolean | null {
    if (!featureDefaults || typeof featureDefaults !== "object" || Array.isArray(featureDefaults)) return null;
    const m = featureDefaults as Record<string, unknown>;
    const legacy: Record<string, string> = {
      whatsapp_reminders: "whatsAppReminders",
      instapay: "instapay",
      fawry: "fawry",
      card_payments: "cardPayments",
      ai_assistant: "aiAssistant",
    };
    const name = legacy[key];
    if (!name) return null;
    const v = m[name];
    return typeof v === "boolean" ? v : null;
  }
}

/**
 * contracts 1.56.0 orgScope (same rule as `evaluateFlag` in @kiorly/contracts): in scope when the organisation's edition is listed, or it has explicitly enabled one of
 * the listed packs (tenant entitlement override, see EvalContext.activePacks). No organisation, or an edition that was not loaded, is out of scope unless a pack matches.
 */
export function orgInScope(scope: NonNullable<FlagDefinitionLike["orgScope"]>, ctx: { tenantId: string | null; edition?: string | null; activePacks?: readonly string[] }): boolean {
  if (!ctx.tenantId) return false;
  const editions = scope.editions ?? [];
  const packs = scope.packs ?? [];
  if (!editions.length && !packs.length) return true;
  const ed = ctx.edition?.toUpperCase();
  if (ed && editions.some((e) => e.toUpperCase() === ed)) return true;
  return packs.some((p) => (ctx.activePacks ?? []).includes(p));
}
type FlagDefinitionLike = { orgScope?: { readonly editions?: readonly string[]; readonly packs?: readonly string[] } };

/**
 * Specialty packs the organisation has EXPLICITLY enabled (unexpired, truthy tenant entitlement override such as pack_physio). The one rule used by flag
 * orgScope and by the physiotherapy workspace: a pack merely included in the plan (Enterprise includes pack_physio) does not count.
 */
export async function activePacksFor(prisma: Pick<PrismaService, "tenantEntitlementOverride">, tenantId: string): Promise<string[]> {
  const rows = (await prisma.tenantEntitlementOverride?.findMany({ where: { tenantId, key: { startsWith: "pack_" } } })) ?? [];
  const now = new Date();
  return rows.filter((r) => !(r.expiresAt && r.expiresAt <= now) && entitlementTruthy(parseEntitlementValue(r.valueJson))).map((r) => r.key);
}

