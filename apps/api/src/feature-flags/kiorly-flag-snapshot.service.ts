import { CONTROL_PLANE_PRODUCT_KEY_HEADER } from "@kiorly/contracts";
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { notifyOnCall } from "../observability/notify-on-call";
import { PrismaService } from "../prisma/prisma.service";
import { isKnownOrExternalFlagKey } from "./feature-flag-keys";
import {
  diffSnapshots,
  SNAPSHOT_PATH,
  SNAPSHOT_PRODUCT,
  signControlPlaneRequest,
  validateSnapshotShape,
  verifySnapshot,
  type FlagSnapshot,
  type SnapshotChange,
  type SnapshotFlag,
} from "./kiorly-flag-snapshot";

export type SnapshotRefreshSource = "startup" | "poll" | "webhook" | "manual";

export type SnapshotMeta = {
  managed: boolean;
  version: number | null;
  generatedAt: string | null;
  /** Last successful contact with the control plane (200 or 304). */
  fetchedAt: string | null;
  ageSeconds: number | null;
  stale: boolean;
  lastError: string | null;
  /** Last-known-good cache state (design stage 1). No PHI: counts and times only. */
  cacheState: SnapshotCacheState;
  /** True when launch-locked flags are held OFF because there is no usable snapshot (cold start or beyond the staleness bound). */
  launchLockedHeldOff: boolean;
  maxStaleSeconds: number | null;
  /** AH-C4 G2: opt-in longer bound for already-satisfied launch-locked flags; null = no extension. */
  gateSatisfiedMaxStaleSeconds: number | null;
  refreshOk: number;
  refreshFailed: number;
  consecutiveFailures: number;
  servedStaleReads: number;
  /** V20.2 s11: validly signed snapshots refused because their version was lower than the applied one (anti-rollback). */
  rejectedRollback: number;
  breakerOpen: boolean;
};

/**
 * UNMANAGED: no control plane configured and no snapshot (local dev; code defaults and UNMANAGED_DEFAULT_ON apply).
 * COLD: managed but no snapshot and no cache (launch-locked flags stay OFF).
 * FRESH / STALE: snapshot younger / older than the stale alert threshold (still served, fail-static).
 * EXPIRED: older than the configured maximum staleness; launch-locked flags are held OFF, ordinary flags keep their last values.
 */
export type SnapshotCacheState = "UNMANAGED" | "COLD" | "FRESH" | "STALE" | "EXPIRED";

const DEFAULT_POLL_MS = 30_000;
const DEFAULT_STALE_MS = 10 * 60 * 1000;
const ALERT_REPEAT_MS = 30 * 60 * 1000;
/** Bounded staleness: beyond this age launch-locked flags are held OFF (never fail open). Override with KIORLY_FLAGS_MAX_STALE_MS; 0 disables the bound. */
const DEFAULT_MAX_STALE_MS = 24 * 60 * 60 * 1000;
/** Circuit breaker on the poll: after this many consecutive failures, polls back off (probe at most every BREAKER_PROBE_MS). */
const BREAKER_THRESHOLD = 3;
const BREAKER_PROBE_MS = 5 * 60 * 1000;

/**
 * FF03/FF06 — pulls the signed flag snapshot (ETag, 30 s), persists the last-known copy (fail-static), audits
 * changes and raises the stale-snapshot alert. Evaluation reads {@link getFlag} synchronously from memory.
 */
@Injectable()
export class MarketplaceFlagSnapshotService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("KiorlyFlagSnapshot");
  private snapshot: FlagSnapshot | null = null;
  private byKey = new Map<string, SnapshotFlag>();
  private etag: string | null = null;
  private fetchedAt: Date | null = null;
  private lastError: string | null = null;
  private startedAt = Date.now();
  private lastAlertAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private refreshing: Promise<boolean> | null = null;
  private refreshOk = 0;
  private refreshFailed = 0;
  private consecutiveFailures = 0;
  private servedStaleReads = 0;
  private rejectedRollback = 0;
  private lastState: SnapshotCacheState | null = null;
  private nextProbeAt = 0;
  private readonly changeListeners: Array<(changes: SnapshotChange[]) => void | Promise<void>> = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ---- configuration -------------------------------------------------------------------------------------------

  private env(name: string): string | undefined {
    return process.env[name]?.trim() || undefined;
  }

  /** Control plane base URL; unset ⇒ no polling (code defaults / local DB layers apply). */
  controlPlaneUrl(): string | null {
    return (this.env("KIORLY_CONTROL_PLANE_URL") ?? this.env("KIORLY_FLAGS_URL") ?? "").replace(/\/+$/, "") || null;
  }

  private productKey(): string {
    return this.env("KIORLY_FLAGS_PRODUCT_KEY") ?? `ff_${SNAPSHOT_PRODUCT}_dev`;
  }

  private secret(): string | null {
    const s = this.env("KIORLY_FLAGS_SECRET");
    if (s) return s;
    return process.env.NODE_ENV === "production" ? null : "ff_dev_secret_change_me";
  }

  pollMs(): number {
    const n = Number(this.env("KIORLY_FLAGS_POLL_MS"));
    return Number.isFinite(n) && n >= 1000 ? n : DEFAULT_POLL_MS;
  }

  staleMs(): number {
    const n = Number(this.env("KIORLY_FLAGS_STALE_ALERT_MS"));
    return Number.isFinite(n) && n > 0 ? n : DEFAULT_STALE_MS;
  }

  /** Maximum snapshot age before launch-locked flags are held OFF; null = unbounded. */
  maxStaleMs(): number | null {
    const raw = this.env("KIORLY_FLAGS_MAX_STALE_MS");
    if (raw === undefined) return DEFAULT_MAX_STALE_MS;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return DEFAULT_MAX_STALE_MS;
    return n === 0 ? null : n;
  }

  /**
   * AH-C4 G2 (opt-in, default unchanged): a longer bound that applies ONLY to launch-locked flags whose gate was already satisfied in the
   * last-known snapshot (a launched feature). Beyond `maxStaleMs` such flags stay on their last-known value until this bound, then close.
   * Unset, invalid, 0 or not above `maxStaleMs` => null (no extension: every launch-locked flag closes at `maxStaleMs`, as before).
   * Env `KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS`. The proposed 72 h value needs the founder validity-window decision (D4) before it is set anywhere.
   */
  gateSatisfiedMaxStaleMs(): number | null {
    const base = this.maxStaleMs();
    const raw = this.env("KIORLY_FLAGS_GATE_SATISFIED_MAX_STALE_MS");
    if (base == null || raw === undefined) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > base ? n : null;
  }

  /** True when this deployment takes flag authority from Kiorly (control plane configured or a snapshot exists). */
  isManaged(): boolean {
    return this.snapshot != null || this.controlPlaneUrl() != null;
  }

  // ---- lifecycle -----------------------------------------------------------------------------------------------

  async onModuleInit(): Promise<void> {
    await this.loadPersisted();
    if (!this.controlPlaneUrl() || process.env.NODE_ENV === "test") return;
    void this.refresh("startup");
    this.timer = setInterval(() => void this.tick(), this.pollMs());
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    // Circuit breaker: while the control plane keeps failing, probe at most every BREAKER_PROBE_MS instead of every poll.
    if (this.breakerOpen() && Date.now() < this.nextProbeAt) {
      this.checkStale();
      return;
    }
    await this.refresh("poll");
    this.checkStale();
  }

  private breakerOpen(): boolean {
    return this.consecutiveFailures >= BREAKER_THRESHOLD;
  }

  /** Cache state at `now` (see {@link SnapshotCacheState}). Pure read. */
  cacheState(now = Date.now()): SnapshotCacheState {
    if (!this.isManaged()) return "UNMANAGED";
    if (!this.snapshot) return "COLD";
    if (this.controlPlaneUrl() == null) return "FRESH";
    const age = now - (this.fetchedAt?.getTime() ?? this.startedAt);
    const max = this.maxStaleMs();
    if (max != null && age > max) return "EXPIRED";
    return age > this.staleMs() ? "STALE" : "FRESH";
  }

  /**
   * True when a managed deployment has no usable snapshot (cold start with no cache, or older than the staleness bound):
   * launch-locked flags must evaluate OFF. Never true for an unmanaged deployment (that keeps its documented defaults).
   */
  holdsLaunchLockedOff(now = Date.now()): boolean {
    const st = this.cacheState(now);
    return st === "COLD" || st === "EXPIRED";
  }

  /**
   * Per-flag form of {@link holdsLaunchLockedOff} (AH-C4 G2). COLD always holds OFF. EXPIRED holds OFF unless the opt-in extension is set,
   * the flag is not MFA-gated, its gate was satisfied in the last-known snapshot, and the snapshot is still within the extended bound.
   * Never opens anything: it can only decline to close a flag the last verified snapshot already had open.
   */
  holdsFlagOff(flag: { gateSatisfied?: boolean } | undefined, mfaGated: boolean, now = Date.now()): boolean {
    const st = this.cacheState(now);
    if (st === "COLD") return true;
    if (st !== "EXPIRED") return false;
    const ext = this.gateSatisfiedMaxStaleMs();
    if (ext == null || mfaGated || flag?.gateSatisfied !== true) return true;
    const age = now - (this.fetchedAt?.getTime() ?? this.startedAt);
    return age > ext;
  }

  /** Called by evaluation when it answers from a stale or expired cache; counted, never logged per read (no PHI, no noise). */
  noteServedFromCache(now = Date.now()): void {
    const st = this.cacheState(now);
    if (st === "STALE" || st === "EXPIRED") this.servedStaleReads++;
  }

  private logTransition(): void {
    const st = this.cacheState();
    if (st === this.lastState) return;
    const prev = this.lastState;
    this.lastState = st;
    if (prev === null && st === "FRESH") return;
    const line = `flag cache state ${prev ?? "-"} -> ${st} version=${this.snapshot?.version ?? "-"} failures=${this.consecutiveFailures}`;
    if (st === "FRESH") this.log.log(`${line} (control plane recovered)`);
    else this.log.warn(line);
  }

  async loadPersisted(): Promise<void> {
    try {
      const row = await this.prisma.kiorlyFlagSnapshot.findUnique({ where: { product: SNAPSHOT_PRODUCT } });
      if (!row) return;
      const snap = row.payload as unknown as FlagSnapshot;
      if (validateSnapshotShape(snap)) return;
      const secret = this.secret();
      if (!secret || !verifySnapshot(secret, snap)) {
        // A cache that does not verify, or that cannot be verified (no secret in production), is not trusted:
        // start cold (launch-locked stay OFF) and let the poll refill it (AH-C4 G9).
        this.log.warn(`Persisted snapshot ${secret ? "failed signature verification" : "cannot be verified (no flags secret)"}; ignoring the cache`);
        return;
      }
      this.setCurrent(snap, row.etag, row.fetchedAt);
      this.lastError = row.lastError;
      this.logTransition();
    } catch (e) {
      this.log.warn(`Could not load persisted snapshot: ${e instanceof Error ? e.message : String(e)}`);
    }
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
    return this.byKey.get(key);
  }

  getSnapshot(): FlagSnapshot | null {
    return this.snapshot;
  }

  meta(now = Date.now()): SnapshotMeta {
    const age = this.fetchedAt ? Math.floor((now - this.fetchedAt.getTime()) / 1000) : null;
    return {
      managed: this.isManaged(),
      version: this.snapshot?.version ?? null,
      generatedAt: this.snapshot?.generatedAt ?? null,
      fetchedAt: this.fetchedAt?.toISOString() ?? null,
      ageSeconds: age,
      stale: this.controlPlaneUrl() != null && this.isStale(now),
      lastError: this.lastError,
      cacheState: this.cacheState(now),
      launchLockedHeldOff: this.holdsLaunchLockedOff(now),
      maxStaleSeconds: this.maxStaleMs() == null ? null : Math.floor((this.maxStaleMs() as number) / 1000),
      gateSatisfiedMaxStaleSeconds: this.gateSatisfiedMaxStaleMs() == null ? null : Math.floor((this.gateSatisfiedMaxStaleMs() as number) / 1000),
      refreshOk: this.refreshOk,
      refreshFailed: this.refreshFailed,
      consecutiveFailures: this.consecutiveFailures,
      servedStaleReads: this.servedStaleReads,
      rejectedRollback: this.rejectedRollback,
      breakerOpen: this.breakerOpen(),
    };
  }

  /** Test seam: install a snapshot without touching the network or DB. */
  setSnapshotForTests(snap: FlagSnapshot | null): void {
    if (!snap) {
      this.snapshot = null;
      this.byKey = new Map();
      this.fetchedAt = null;
      return;
    }
    this.setCurrent(snap, null, new Date());
  }

  private setCurrent(snap: FlagSnapshot, etag: string | null, fetchedAt: Date): void {
    this.snapshot = snap;
    this.byKey = new Map(snap.flags.map((f) => [f.key, f]));
    this.etag = etag;
    this.fetchedAt = fetchedAt;
  }

  // ---- refresh -------------------------------------------------------------------------------------------------

  /** Returns true when the control plane answered (200 or 304); false on any failure (last-known kept). */
  refresh(source: SnapshotRefreshSource = "manual"): Promise<boolean> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.doRefresh(source).finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  /**
   * Product-key HMAC POST to Kiorly with the same credentials as the flag poll (L-P1-1: the telemedicine lab order). Returns null when Kiorly is not configured here.
   * `path` is the full server path (for example /api/v1/telemedicine/clinician/bookings/<id>/lab-orders); the signature covers the method, path and body hash.
   */
  async signedPost(path: string, body: unknown): Promise<{ status: number; data: any } | null> {
    const base = this.controlPlaneUrl();
    const secret = this.secret();
    if (!base || !secret) return null;
    const raw = JSON.stringify(body);
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const signature = signControlPlaneRequest({ secret, timestamp, nonce, method: "POST", path, body: Buffer.from(raw) });
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", [CONTROL_PLANE_PRODUCT_KEY_HEADER]: this.productKey(), "X-Kiorly-Timestamp": timestamp, "X-Kiorly-Nonce": nonce, "X-Kiorly-Signature": signature },
      body: raw,
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    let data: any = undefined;
    try { data = text ? JSON.parse(text) : undefined; } catch { data = { raw: text.slice(0, 200) }; }
    return { status: res.status, data };
  }

  private async doRefresh(source: SnapshotRefreshSource): Promise<boolean> {
    const base = this.controlPlaneUrl();
    const secret = this.secret();
    if (!base || !secret) return false;
    const attemptAt = new Date();
    try {
      const timestamp = String(Date.now());
      const nonce = randomUUID();
      const signature = signControlPlaneRequest({ secret, timestamp, nonce, method: "GET", path: SNAPSHOT_PATH });
      const headers: Record<string, string> = {
        Accept: "application/json",
        [CONTROL_PLANE_PRODUCT_KEY_HEADER]: this.productKey(),
        "X-Kiorly-Timestamp": timestamp,
        "X-Kiorly-Nonce": nonce,
        "X-Kiorly-Signature": signature,
      };
      if (this.etag) headers["If-None-Match"] = this.etag;
      const res = await fetch(`${base}${SNAPSHOT_PATH}?product=${SNAPSHOT_PRODUCT}`, {
        headers,
        signal: AbortSignal.timeout(8000),
      });

      if (res.status === 304) {
        this.fetchedAt = new Date();
        this.lastError = null;
        this.noteSuccess();
        await this.touchPersisted(attemptAt, null);
        return true;
      }
      if (!res.ok) throw new Error(`control plane responded ${res.status}`);

      const body = (await res.json()) as unknown;
      const shapeError = validateSnapshotShape(body);
      if (shapeError) throw new Error(`invalid snapshot: ${shapeError}`);
      const snap = body as FlagSnapshot;
      if (!verifySnapshot(secret, snap)) throw new Error("snapshot signature mismatch");

      // V20.2 s11 anti-rollback (same rule as provider-services): a validly signed snapshot with a LOWER version than the applied one is refused,
      // so an older copy can never lift a restriction. Equal is idempotent. A deliberate reset of the origin's version counter needs the operator
      // override KIORLY_FLAGS_ACCEPT_VERSION_RESET=kiorly-clinic (logged).
      if (this.snapshot && snap.version < this.snapshot.version) {
        if (this.env("KIORLY_FLAGS_ACCEPT_VERSION_RESET") !== SNAPSHOT_PRODUCT) {
          this.rejectedRollback++;
          throw new Error(`snapshot version ${snap.version} is lower than the applied ${this.snapshot.version}: refused (anti-rollback)`);
        }
        this.log.warn(`Snapshot version reset accepted by operator override (from ${this.snapshot.version} to ${snap.version})`);
      }

      const prev = this.snapshot;
      const etag = res.headers.get("etag");
      this.setCurrent(snap, etag, new Date());
      this.lastError = null;
      this.noteSuccess();
      await this.persist(snap, etag, attemptAt);
      if (!prev || prev.version !== snap.version) {
        await this.auditChange(prev, snap, source);
        await this.notifyChanged(diffSnapshots(prev, snap));
      }
      return true;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : String(e);
      this.refreshFailed++;
      this.consecutiveFailures++;
      this.nextProbeAt = Date.now() + BREAKER_PROBE_MS;
      this.log.warn(`Snapshot refresh (${source}) failed, keeping last-known: ${this.lastError}`);
      this.logTransition();
      await this.touchPersisted(attemptAt, this.lastError);
      return false;
    }
  }

  private noteSuccess(): void {
    this.refreshOk++;
    this.consecutiveFailures = 0;
    this.nextProbeAt = 0;
    this.logTransition();
  }

  private async persist(snap: FlagSnapshot, etag: string | null, attemptAt: Date): Promise<void> {
    try {
      const data = {
        version: snap.version,
        etag,
        payload: snap as unknown as Prisma.InputJsonValue,
        signature: snap.signature,
        generatedAt: new Date(snap.generatedAt),
        fetchedAt: new Date(),
        lastAttemptAt: attemptAt,
        lastError: null,
      };
      await this.prisma.kiorlyFlagSnapshot.upsert({
        where: { product: SNAPSHOT_PRODUCT },
        create: { product: SNAPSHOT_PRODUCT, ...data },
        update: data,
      });
    } catch (e) {
      this.log.warn(`Could not persist snapshot: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async touchPersisted(attemptAt: Date, error: string | null): Promise<void> {
    if (!this.snapshot) return;
    try {
      await this.prisma.kiorlyFlagSnapshot.updateMany({
        where: { product: SNAPSHOT_PRODUCT },
        data: {
          lastAttemptAt: attemptAt,
          lastError: error,
          ...(error ? {} : { fetchedAt: this.fetchedAt ?? new Date() }),
        },
      });
    } catch {
      /* persistence is best-effort */
    }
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

  private isStale(now = Date.now()): boolean {
    const last = this.fetchedAt?.getTime() ?? this.startedAt;
    return now - last > this.staleMs();
  }

  /** FF06 hook: on-call alert when the snapshot is older than the threshold (default 10 min). Throttled. */
  checkStale(now = Date.now()): boolean {
    if (!this.controlPlaneUrl() || !this.isStale(now)) return false;
    if (now - this.lastAlertAt < ALERT_REPEAT_MS) return true;
    this.lastAlertAt = now;
    const m = this.meta(now);
    notifyOnCall("FLAG_SNAPSHOT_STALE", {
      message: "Kiorly flag snapshot is stale",
      ageSeconds: m.ageSeconds,
      version: m.version,
      lastError: m.lastError,
    });
    return true;
  }
}
