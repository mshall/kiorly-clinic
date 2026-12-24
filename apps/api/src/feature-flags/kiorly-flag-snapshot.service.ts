import { CONTROL_PLANE_PRODUCT_KEY_HEADER } from "@kiorly/contracts";
import { FlagSnapshotConsumer, type SnapshotCacheState, type SnapshotMeta, type SnapshotRefreshSource } from "@kiorly/flag-snapshot";
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { notifyOnCall } from "../observability/notify-on-call";
import { PrismaService } from "../prisma/prisma.service";
import { clinicFlagSnapshotConfig, createClinicFlagSnapshotStore } from "./clinic-flag-snapshot.factory";
import { isKnownOrExternalFlagKey } from "./feature-flag-keys";
import {
  diffSnapshots,
  SNAPSHOT_PRODUCT,
  signControlPlaneRequest,
  type FlagSnapshot,
  type SnapshotChange,
  type SnapshotFlag,
} from "./kiorly-flag-snapshot";

export type { SnapshotCacheState, SnapshotMeta, SnapshotRefreshSource };

/**
 * FF03/FF06 facade (W242, AH-C4). The signed poll, ETag, last-known-good cache, anti-rollback, breaker and bounded staleness are the shared
 * `@kiorly/flag-snapshot` consumer; this class keeps the Clinic's method names (30 files inject it) and the product glue that must stay here:
 * audit rows (`onChange`), the on-call alert (`onStaleAlert`), `signedPost` (telemedicine lab orders), the `NODE_ENV=test` skip and the DB table.
 * Evaluation reads {@link getFlag} synchronously from memory.
 */
@Injectable()
export class MarketplaceFlagSnapshotService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("KiorlyFlagSnapshot");
  private readonly config = clinicFlagSnapshotConfig();
  private readonly consumer: FlagSnapshotConsumer;
  /** Test seam clock: pins "now" for the duration of one `setSnapshotForTests` call (so a test can age the snapshot without reaching into the consumer). */
  private frozenNow: number | null = null;
  private readonly changeListeners: Array<(changes: SnapshotChange[]) => void | Promise<void>> = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    this.consumer = new FlagSnapshotConsumer({
      store: createClinicFlagSnapshotStore(prisma),
      config: this.config,
      runtime: {
        now: () => this.frozenNow ?? Date.now(),
        log: (level, message) => (level === "warn" ? this.log.warn(message) : this.log.log(message)),
      },
    });
    // Audit rows first, then the Clinic listeners (marketplace listing re-derivation), as before.
    this.consumer.onChange(async (prev, next, source) => {
      await this.auditChange(prev as FlagSnapshot | null, next as FlagSnapshot, source);
      await this.notifyChanged(diffSnapshots(prev as FlagSnapshot | null, next as FlagSnapshot));
    });
    this.consumer.onStaleAlert((m) => {
      notifyOnCall("FLAG_SNAPSHOT_STALE", {
        message: "Kiorly flag snapshot is stale",
        ageSeconds: m.ageSeconds,
        version: m.version,
        lastError: m.lastError,
      });
    });
  }

  // ---- configuration (read live from the environment, as before) ------------------------------------------------

  /** Control plane base URL; unset ⇒ no polling (code defaults / local DB layers apply). */
  controlPlaneUrl(): string | null {
    return this.config.controlPlaneUrl;
  }

  pollMs(): number {
    return this.config.pollMs;
  }

  staleMs(): number {
    return this.config.staleMs;
  }

  /** Maximum snapshot age before launch-locked flags are held OFF; null = unbounded. */
  maxStaleMs(): number | null {
    return this.config.maxStaleMs;
  }

  /** AH-C4 G2 (opt-in, default unchanged): a longer bound for already-satisfied, non-MFA-gated launch-locked flags; null = no extension (env `KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS`). */
  gateSatisfiedMaxStaleMs(): number | null {
    return this.config.gateSatisfiedMaxStaleMs;
  }

  /** True when this deployment takes flag authority from Kiorly (control plane configured or a snapshot exists). */
  isManaged(): boolean {
    return this.consumer.isManaged();
  }

  // ---- lifecycle -----------------------------------------------------------------------------------------------

  async onModuleInit(): Promise<void> {
    await this.loadPersisted();
    if (!this.controlPlaneUrl() || process.env.NODE_ENV === "test") return;
    this.consumer.startPolling();
  }

  onModuleDestroy(): void {
    this.consumer.stopPolling();
  }

  /** Cache state at `now` (see {@link SnapshotCacheState}). Pure read. */
  cacheState(now = Date.now()): SnapshotCacheState {
    return this.consumer.cacheState(now);
  }

  /**
   * True when a managed deployment has no usable snapshot (cold start with no cache, or older than the staleness bound):
   * launch-locked flags must evaluate OFF. Never true for an unmanaged deployment (that keeps its documented defaults).
   */
  holdsLaunchLockedOff(now = Date.now()): boolean {
    return this.consumer.holdsLaunchLockedOff(now);
  }

  /** Per-flag form of {@link holdsLaunchLockedOff} (AH-C4 G2). Never opens anything: it can only decline to close a flag the last verified snapshot already had open. */
  holdsFlagOff(flag: { gateSatisfied?: boolean } | undefined, mfaGated: boolean, now = Date.now()): boolean {
    return this.consumer.holdsFlagOff(flag, mfaGated, now);
  }

  /** Called by evaluation when it answers from a stale or expired cache; counted, never logged per read (no PHI, no noise). */
  noteServedFromCache(now = Date.now()): void {
    this.consumer.noteServedFromCache(now);
  }

  /** Loads the persisted last-known-good copy (signature-verified; a copy that does not verify is ignored and the service starts cold). */
  async loadPersisted(): Promise<void> {
    await this.consumer.loadPersisted();
  }

  /**
   * Subscribe to flag value changes (a new snapshot version, or a local org switch). Listeners re-derive state that
   * depends on flags (e.g. marketplace listing PAUSED/LIVE) without waiting for the next read. Errors are logged.
   */
  onChange(listener: (changes: SnapshotChange[]) => void | Promise<void>): void {
    this.changeListeners.push(listener);
  }

  async notifyChanged(changes: SnapshotChange[]): Promise<void> {
    for (const l of this.changeListeners) {
      try {
        await l(changes);
      } catch (e) {
        this.log.warn(`flag change listener failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  // ---- evaluation reads ------------------------------------------------------------------------------------------

  getFlag(key: string): SnapshotFlag | undefined {
    return this.consumer.getFlag(key) as SnapshotFlag | undefined;
  }

  getSnapshot(): FlagSnapshot | null {
    return this.consumer.getSnapshot() as FlagSnapshot | null;
  }

  /** PHI-free state, versions, timestamps and counts. The shared meta is a superset of the old Clinic keys (additive: product, notModified, rejectedSignature, restored, ...). */
  meta(now = Date.now()): SnapshotMeta {
    return this.consumer.meta(now);
  }

  /** Test seam: install a snapshot without touching the network or DB. `fetchedAt` sets the age anchor (default: now). */
  setSnapshotForTests(snap: FlagSnapshot | null, fetchedAt?: Date): void {
    this.frozenNow = fetchedAt ? fetchedAt.getTime() : null;
    try {
      this.consumer.setSnapshotForTests(snap as never);
    } finally {
      this.frozenNow = null;
    }
  }

  // ---- refresh -------------------------------------------------------------------------------------------------

  /** Returns true when the control plane answered (200 or 304); false on any failure (last-known kept). */
  refresh(source: SnapshotRefreshSource = "manual"): Promise<boolean> {
    return this.consumer.refresh(source);
  }

  /**
   * Product-key HMAC POST to Kiorly with the same credentials as the flag poll (L-P1-1: the telemedicine lab order). Returns null when Kiorly is not configured here.
   * `path` is the full server path (for example /api/v1/telemedicine/clinician/bookings/<id>/lab-orders); the signature covers the method, path and body hash.
   */
  async signedPost(path: string, body: unknown): Promise<{ status: number; data: any } | null> {
    const base = this.controlPlaneUrl();
    const secret = this.config.secret;
    if (!base || !secret) return null;
    const raw = JSON.stringify(body);
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const signature = signControlPlaneRequest({ secret, timestamp, nonce, method: "POST", path, body: Buffer.from(raw) });
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", [CONTROL_PLANE_PRODUCT_KEY_HEADER]: this.config.productKey, "X-Kiorly-Timestamp": timestamp, "X-Kiorly-Nonce": nonce, "X-Kiorly-Signature": signature },
      body: raw,
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    let data: any = undefined;
    try { data = text ? JSON.parse(text) : undefined; } catch { data = { raw: text.slice(0, 200) }; }
    return { status: res.status, data };
  }

  // ---- FF06: audit + stale alert ---------------------------------------------------------------------------------

  private async auditChange(prev: FlagSnapshot | null, next: FlagSnapshot, source: SnapshotRefreshSource): Promise<void> {
    const unknown = next.flags.filter((f) => !isKnownOrExternalFlagKey(f.key)).map((f) => f.key);
    if (unknown.length) this.log.warn(`Snapshot v${next.version} carries unregistered keys (ignored): ${unknown.join(", ")}`);
    const changes: SnapshotChange[] = diffSnapshots(prev, next).filter((c) => !unknown.includes(c.key));
    try {
      await this.prisma.kiorlyFlagAuditEvent.create({
        data: {
          product: SNAPSHOT_PRODUCT,
          fromVersion: prev?.version ?? null,
          toVersion: next.version,
          source,
          changes: changes as unknown as Prisma.InputJsonValue,
        },
      });
      const orgIds = [...new Set(changes.filter((c) => c.scope === "org" && c.scopeId).map((c) => c.scopeId as string))];
      if (orgIds.length) {
        const tenants = await this.prisma.tenant.findMany({ where: { id: { in: orgIds } }, select: { id: true } });
        for (const t of tenants) {
          await this.audit.recordEvent({
            tenantId: t.id,
            actorId: null,
            clinicId: null,
            action: "FEATURE_FLAG_SNAPSHOT_CHANGED",
            resource: "FeatureFlag",
            resourceId: null,
            metadata: {
              source,
              fromVersion: prev?.version ?? null,
              toVersion: next.version,
              changes: changes.filter((c) => c.scope === "org" && c.scopeId === t.id),
            },
          });
        }
      }
    } catch (e) {
      this.log.warn(`Could not audit snapshot change: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** FF06 hook: on-call alert when the snapshot is older than the threshold (default 10 min). Throttled (30 min). */
  checkStale(now = Date.now()): boolean {
    return this.consumer.checkStale(now);
  }
}
