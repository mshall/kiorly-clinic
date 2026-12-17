import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional, UnprocessableEntityException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { zipSync, strToU8 } from "fflate";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { PassportConsentService } from "./passport-consent.service";
import { PassportFamilyService, FRONT_DESK, type PatientActor } from "./passport-family.service";
import { EXPORT_DEFAULT_TTL_HOURS, EXPORT_MAX_TTL_HOURS, RETAINED_COPY_LIMITS, type Purpose } from "./passport-consent.constants";
import { buildManifest, EXPORT_FORMATS, isSupportedFormat, newPasscode, encryptBundle, type ExportFormat, type ExportItem } from "./export.core";
import { evidenceGrade, minimizeEmergencyCard, previewHeaders, screenUpload, VAULT_CATEGORIES, type VaultCategory, type VaultOrigin, type VaultStatus } from "./vault.core";

const PROVIDERS: UserRole[] = [UserRole.PHYSICIAN, UserRole.NURSE, UserRole.CLINIC_ADMIN, UserRole.BRANCH_MANAGER];
const u8 = (b: Buffer): Uint8Array<ArrayBuffer> => new Uint8Array(b);
const CHUNK = 64 * 1024;
const MAX_OPEN_EXPORTS = 5;

export interface UploadDto { subjectPatientId: string; category: VaultCategory; title: string; mimeType: string; contentBase64: string; claimedSha256?: string; documentDate?: string }
export interface IssueDto { subjectPatientId: string; category: VaultCategory; title: string; issuerName: string; documentDate?: string; mimeType?: string; contentBase64?: string; structured?: Record<string, unknown>; sourceSystem?: string }
export interface ExportDto { subjectPatientId: string; itemIds?: string[]; from?: string; to?: string; issuer?: string; formats: string[]; recipientUserId?: string; ttlHours?: number; locale?: "en" | "ar" }

const meta = (i: { id: string; category: string; title: string; origin: string; sourceSystem: string; issuerName: string | null; subjectPatientId: string; documentDate: string | null; status: string; version: number; rootId: string; supersedesId: string | null; correctionNote: string | null; mimeType: string; sizeBytes: number; sha256: string; reviewStatus: string; quarantineReasons: string[]; createdAt: Date }) => ({
  id: i.id, category: i.category, title: i.title, origin: i.origin, evidence: evidenceGrade(i.origin as VaultOrigin), source: i.sourceSystem, issuer: i.issuerName, subject: i.subjectPatientId, date: i.documentDate, status: i.status, version: i.version, versionChain: i.rootId, supersedes: i.supersedesId, correction: i.correctionNote, mimeType: i.mimeType, sizeBytes: i.sizeBytes, sha256: i.sha256, reviewStatus: i.reviewStatus, quarantineReasons: i.status === "QUARANTINED" ? i.quarantineReasons : [], createdAt: i.createdAt,
});

/** P19. Health Vault and portability. Every read re-checks the caller's authority; nothing is served from quarantine; every byte served is re-hashed against the stored digest. */
@Injectable()
export class PassportVaultService {
  constructor(private readonly prisma: PrismaService, private readonly family: PassportFamilyService, private readonly consent: PassportConsentService, @Optional() private readonly clock: { now: () => Date } = { now: () => new Date() }) {}

  private async event(tenantId: string, kind: string, o: { subjectPatientId?: string | null; actorRef?: string | null; channel?: string; resource?: string; action?: string; reason?: string; outcome?: string; detail?: Record<string, unknown> }) {
    await this.prisma.passportConsentEvent.create({ data: { tenantId, kind, subjectPatientId: o.subjectPatientId ?? null, actorRef: o.actorRef ?? null, channel: o.channel ?? null, resource: o.resource ?? null, action: o.action ?? null, reason: o.reason ?? null, outcome: o.outcome ?? null, detail: (o.detail ?? {}) as never } });
  }
  private assertCategory(c: string): void { if (!(VAULT_CATEGORIES as readonly string[]).includes(c)) throw new BadRequestException("Unknown category"); }

  // ---- intake ---------------------------------------------------------------------------------------------------------------------------------------
  async upload(tenantId: string, user: JwtUser, actor: PatientActor, dto: UploadDto, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    this.assertCategory(dto.category);
    await this.family.requireAuthority(tenantId, actor, dto.subjectPatientId, "UPLOAD_DOCUMENT", now);
    const bytes = Buffer.from(dto.contentBase64, "base64");
    const s = screenUpload(bytes, dto.mimeType, dto.claimedSha256);
    if (s.verdict === "REJECT") {
      await this.event(tenantId, "VAULT_UPLOAD_REJECTED", { subjectPatientId: dto.subjectPatientId, actorRef: actor.accountRef, reason: s.reasons.join(","), detail: { sizeBytes: s.sizeBytes } });
      throw new UnprocessableEntityException({ code: "UPLOAD_REJECTED", reasons: s.reasons });
    }
    const quarantined = s.verdict === "QUARANTINE";
    const id = randomUUID();
    const row = await this.prisma.passportVaultItem.create({ data: { id, tenantId, subjectPatientId: dto.subjectPatientId, rootId: id, version: 1, category: dto.category, title: dto.title.slice(0, 160), origin: "PATIENT_UPLOAD", sourceSystem: "PATIENT_APP", issuerName: null, uploadedByAccountRef: actor.accountRef, documentDate: dto.documentDate ?? null, status: quarantined ? "QUARANTINED" : "ACTIVE", quarantineReasons: s.reasons, mimeType: dto.mimeType, sizeBytes: s.sizeBytes, sha256: s.sha256, content: quarantined ? null : u8(bytes) } });
    await this.event(tenantId, quarantined ? "VAULT_UPLOAD_QUARANTINED" : "VAULT_UPLOAD", { subjectPatientId: dto.subjectPatientId, actorRef: actor.accountRef, resource: `VAULT_ITEM:${id}`, reason: s.reasons.join(",") || undefined });
    return meta(row);
  }
  /** Provider-issued evidence: only staff of the issuing organisation, with issuer and source recorded. A patient can never create or edit one. */
  async issue(tenantId: string, user: JwtUser, dto: IssueDto, now = this.clock.now()) {
    this.family.assertRole(user, PROVIDERS);
    this.assertCategory(dto.category);
    const p = await this.prisma.patient.findFirst({ where: { id: dto.subjectPatientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!p) throw new NotFoundException("Patient not found");
    let bytes: Buffer | null = null;
    let mime = "application/json";
    let sha: string;
    if (dto.contentBase64) {
      bytes = Buffer.from(dto.contentBase64, "base64");
      mime = dto.mimeType ?? "application/pdf";
      const s = screenUpload(bytes, mime);
      if (s.verdict !== "ACCEPT") throw new UnprocessableEntityException({ code: "UPLOAD_REJECTED", reasons: s.reasons });
      sha = s.sha256;
    } else if (dto.structured) {
      bytes = Buffer.from(JSON.stringify(dto.structured));
      sha = createHash("sha256").update(bytes).digest("hex");
    } else throw new BadRequestException("content or structured data is required");
    const id = randomUUID();
    const row = await this.prisma.passportVaultItem.create({ data: { id, tenantId, subjectPatientId: dto.subjectPatientId, rootId: id, version: 1, category: dto.category, title: dto.title.slice(0, 160), origin: "PROVIDER_ISSUED", sourceSystem: dto.sourceSystem ?? "CLINIC", issuerName: dto.issuerName.slice(0, 120), issuerOrgId: tenantId, documentDate: dto.documentDate ?? null, status: "ACTIVE", quarantineReasons: [], mimeType: mime, sizeBytes: bytes.length, sha256: sha, content: u8(bytes), structured: dto.structured as never } });
    await this.event(tenantId, "VAULT_ISSUED", { subjectPatientId: dto.subjectPatientId, actorRef: user.userId, resource: `VAULT_ITEM:${id}`, detail: { category: dto.category } });
    void now;
    return meta(row);
  }

  async list(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string, filter: { category?: string; includeHistory?: boolean } = {}, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "VIEW_DOCUMENTS", now);
    const rows = await this.prisma.passportVaultItem.findMany({ where: { tenantId, subjectPatientId, ...(filter.category ? { category: filter.category } : {}), ...(filter.includeHistory ? {} : { status: { in: ["ACTIVE", "QUARANTINED"] } }), NOT: { category: "EMERGENCY_CARD", reviewStatus: { not: "APPROVED" } } }, orderBy: [{ category: "asc" }, { createdAt: "desc" }], take: 500 });
    return rows.map(meta);
  }

  // ---- reads ---------------------------------------------------------------------------------------------------------------------------------------
  private async load(tenantId: string, id: string) {
    const r = await this.prisma.passportVaultItem.findFirst({ where: { id, tenantId } });
    if (!r) throw new NotFoundException("Item not found");
    return r;
  }
  private checkBytes(r: { status: string; content: Uint8Array | null; sha256: string }): Buffer {
    if (r.status !== "ACTIVE" && r.status !== "SUPERSEDED") throw new ForbiddenException("ITEM_NOT_AVAILABLE");
    if (!r.content) throw new NotFoundException("NO_CONTENT");
    const b = Buffer.from(r.content);
    if (createHash("sha256").update(b).digest("hex") !== r.sha256) throw new ConflictException("INTEGRITY_FAILED");
    return b;
  }
  /** Protected preview or download for the patient or a delegate. Authority is read again on this request. */
  async read(tenantId: string, user: JwtUser, actor: PatientActor, id: string, mode: "preview" | "download", now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    const r = await this.load(tenantId, id);
    await this.family.requireAuthority(tenantId, actor, r.subjectPatientId, "VIEW_DOCUMENTS", now);
    const bytes = this.checkBytes(r);
    const headers = mode === "preview" ? previewHeaders(r.status as VaultStatus, r.mimeType) : { "Content-Type": r.mimeType, "Content-Disposition": "attachment", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store, private" };
    if (!headers) throw new ForbiddenException("ITEM_NOT_AVAILABLE");
    await this.event(tenantId, "ACCESS", { subjectPatientId: r.subjectPatientId, actorRef: actor.accountRef, channel: mode === "preview" ? "IMAGE" : "API", resource: `VAULT_ITEM:${id}`, action: mode === "preview" ? "VIEW" : "DOWNLOAD", outcome: "ALLOW", reason: "SELF_OR_DELEGATE" });
    return { headers, bytes };
  }
  /** Streams in chunks and re-reads the authority before every chunk, so a proxy that expires or is revoked mid-download stops receiving data. */
  async *stream(tenantId: string, user: JwtUser, actor: PatientActor, id: string, clock: () => Date = this.clock.now): AsyncGenerator<Buffer> {
    const r = await this.load(tenantId, id);
    const bytes = this.checkBytes(r);
    for (let off = 0; off < bytes.length; off += CHUNK) {
      await this.family.requireAuthority(tenantId, actor, r.subjectPatientId, "VIEW_DOCUMENTS", clock());
      const fresh = await this.prisma.passportVaultItem.findFirst({ where: { id, tenantId }, select: { status: true } });
      if (!fresh || fresh.status !== r.status) throw new ForbiddenException("ITEM_NOT_AVAILABLE");
      yield bytes.subarray(off, off + CHUNK);
    }
  }
  /** Staff read of a Vault item: only through the consent decision, with the channel recorded (API, IMAGE preview, JOB, EXPORT). */
  async staffRead(tenantId: string, user: JwtUser, id: string, o: { purpose: Purpose; facilityId?: string; action: "VIEW" | "DOWNLOAD"; channel: "API" | "IMAGE" | "JOB" | "EXPORT"; visitRef?: string }, now = this.clock.now()) {
    const r = await this.load(tenantId, id);
    await this.consent.enforce(tenantId, user, { subjectPatientId: r.subjectPatientId, resource: `VAULT_ITEM:${id}`, action: o.action, purpose: o.purpose, channel: o.channel, facilityId: o.facilityId, visitRef: o.visitRef }, now);
    return { headers: previewHeaders(r.status as VaultStatus, r.mimeType) ?? {}, bytes: this.checkBytes(r), meta: meta(r) };
  }

  // ---- release and correction -----------------------------------------------------------------------------------------------------------------------
  async requestChange(tenantId: string, user: JwtUser, actor: PatientActor, dto: { subjectPatientId: string; kind: "RELEASE" | "CORRECTION"; itemId?: string; category?: string; note: string }, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, dto.subjectPatientId, "VIEW_DOCUMENTS", now);
    if (dto.kind === "CORRECTION") {
      if (!dto.itemId) throw new BadRequestException("A correction names the item");
      const it = await this.load(tenantId, dto.itemId);
      if (it.subjectPatientId !== dto.subjectPatientId) throw new NotFoundException("Item not found");
    } else if (dto.category) this.assertCategory(dto.category);
    const r = await this.prisma.passportVaultRequest.create({ data: { tenantId, subjectPatientId: dto.subjectPatientId, itemId: dto.itemId ?? null, kind: dto.kind, category: dto.category ?? null, requestedByAccountRef: actor.accountRef, note: dto.note.slice(0, 1000), status: "OPEN" } });
    await this.event(tenantId, `VAULT_${dto.kind}_REQUESTED`, { subjectPatientId: dto.subjectPatientId, actorRef: actor.accountRef, detail: { requestId: r.id } });
    return r;
  }
  async openRequests(tenantId: string, user: JwtUser) {
    this.family.assertRole(user, PROVIDERS);
    return this.prisma.passportVaultRequest.findMany({ where: { tenantId, status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 200 });
  }
  /** A correction never edits history: the old version stays, marked SUPERSEDED, and the new one points back to it with the reason. A rejected request is kept too. */
  async resolveRequest(tenantId: string, user: JwtUser, requestId: string, dto: { approve: boolean; resolutionNote: string; replacement?: Omit<IssueDto, "subjectPatientId" | "category"> }) {
    this.family.assertRole(user, PROVIDERS);
    const r = await this.prisma.passportVaultRequest.findFirst({ where: { id: requestId, tenantId } });
    if (!r) throw new NotFoundException("Request not found");
    const claim = await this.prisma.passportVaultRequest.updateMany({ where: { id: requestId, tenantId, status: "OPEN" }, data: { status: dto.approve ? "APPROVED" : "REJECTED", resolutionNote: dto.resolutionNote.slice(0, 1000), resolvedBy: user.userId, resolvedAt: new Date() } });
    if (claim.count !== 1) throw new ConflictException("Already resolved");
    let resultItemId: string | null = null;
    if (dto.approve) {
      if (!dto.replacement) throw new BadRequestException("An approved request needs the replacement or released content");
      if (r.kind === "CORRECTION") {
        const old = await this.load(tenantId, r.itemId!);
        const created = await this.issue(tenantId, user, { ...dto.replacement, subjectPatientId: r.subjectPatientId, category: old.category as VaultCategory });
        const v = await this.prisma.passportVaultItem.update({ where: { id: created.id }, data: { rootId: old.rootId, version: old.version + 1, supersedesId: old.id, correctionNote: dto.resolutionNote.slice(0, 500) } });
        await this.prisma.passportVaultItem.update({ where: { id: old.id }, data: { status: "SUPERSEDED" } });
        resultItemId = v.id;
      } else {
        const created = await this.issue(tenantId, user, { ...dto.replacement, subjectPatientId: r.subjectPatientId, category: (r.category as VaultCategory) ?? "INVESTIGATION" });
        resultItemId = created.id;
      }
      await this.prisma.passportVaultRequest.update({ where: { id: requestId }, data: { status: "FULFILLED", resultItemId } });
      await this.family.bumpEpoch(tenantId, r.subjectPatientId);
    }
    await this.event(tenantId, `VAULT_${r.kind}_${dto.approve ? "FULFILLED" : "REJECTED"}`, { subjectPatientId: r.subjectPatientId, actorRef: user.userId, detail: { requestId, resultItemId } });
    return { requestId, status: dto.approve ? "FULFILLED" : "REJECTED", resultItemId };
  }
  /** Patient replaces their own upload: new version, old kept. Provider-issued items cannot be changed this way. */
  async replaceOwnUpload(tenantId: string, user: JwtUser, actor: PatientActor, itemId: string, dto: { title?: string; mimeType: string; contentBase64: string; note: string }, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    const old = await this.load(tenantId, itemId);
    await this.family.requireAuthority(tenantId, actor, old.subjectPatientId, "UPLOAD_DOCUMENT", now);
    if (old.origin !== "PATIENT_UPLOAD") throw new ForbiddenException("Provider-issued evidence can only be corrected by its issuer: use a correction request");
    const created = await this.upload(tenantId, user, actor, { subjectPatientId: old.subjectPatientId, category: old.category as VaultCategory, title: dto.title ?? old.title, mimeType: dto.mimeType, contentBase64: dto.contentBase64, documentDate: old.documentDate ?? undefined }, now);
    await this.prisma.passportVaultItem.update({ where: { id: created.id }, data: { rootId: old.rootId, version: old.version + 1, supersedesId: old.id, correctionNote: dto.note.slice(0, 500) } });
    if (created.status === "ACTIVE") await this.prisma.passportVaultItem.update({ where: { id: old.id }, data: { status: "SUPERSEDED" } });
    return this.load(tenantId, created.id).then(meta);
  }

  // ---- emergency card ---------------------------------------------------------------------------------------------------------------------------
  async saveEmergencyCard(tenantId: string, user: JwtUser, actor: PatientActor, subjectPatientId: string, input: Record<string, unknown>, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, subjectPatientId, "MANAGE_SUBJECT", now);
    const m = minimizeEmergencyCard(input);
    const id = randomUUID();
    const bytes = Buffer.from(JSON.stringify(m.card));
    const row = await this.prisma.passportVaultItem.create({ data: { id, tenantId, subjectPatientId, rootId: id, category: "EMERGENCY_CARD", title: "Emergency card", origin: "PATIENT_UPLOAD", sourceSystem: "PATIENT_APP", uploadedByAccountRef: actor.accountRef, status: "ACTIVE", quarantineReasons: [], reviewStatus: m.reviewStatus, mimeType: "application/json", sizeBytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), content: u8(bytes), structured: m.card as never } });
    return { id: row.id, dropped: m.dropped, reviewStatus: m.reviewStatus, displayable: m.displayable };
  }
  async reviewEmergencyCard(tenantId: string, user: JwtUser, id: string, approve: boolean) {
    this.family.assertRole(user, [UserRole.PHYSICIAN, UserRole.NURSE]);
    const r = await this.load(tenantId, id);
    if (r.category !== "EMERGENCY_CARD") throw new BadRequestException("Not an emergency card");
    await this.prisma.passportVaultItem.update({ where: { id }, data: { reviewStatus: approve ? "APPROVED" : "REJECTED", ...(approve ? {} : { status: "WITHDRAWN" }) } });
    await this.event(tenantId, "EMERGENCY_CARD_REVIEWED", { subjectPatientId: r.subjectPatientId, actorRef: user.userId, outcome: approve ? "APPROVED" : "REJECTED" });
    return { id, reviewStatus: approve ? "APPROVED" : "REJECTED" };
  }

  // ---- export -----------------------------------------------------------------------------------------------------------------------------------
  /** Creates the job, builds the bundle and returns the passcode once. Unsupported formats are refused with the documented gaps; nothing is silently dropped. */
  async requestExport(tenantId: string, user: JwtUser, actor: PatientActor, dto: ExportDto, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    await this.family.requireAuthority(tenantId, actor, dto.subjectPatientId, "VIEW_DOCUMENTS", now);
    await this.consentMayShare(tenantId, actor.accountRef, now);
    const unsupported = dto.formats.filter((f) => !isSupportedFormat(f));
    if (!dto.formats.length || unsupported.length) throw new UnprocessableEntityException({ code: "UNSUPPORTED_FORMAT", unsupported, formats: Object.fromEntries(Object.entries(EXPORT_FORMATS).map(([k, v]) => [k, v])) });
    const ttl = Math.min(EXPORT_MAX_TTL_HOURS, Math.max(1, dto.ttlHours ?? EXPORT_DEFAULT_TTL_HOURS));
    if ((await this.prisma.passportExportJob.count({ where: { tenantId, subjectPatientId: dto.subjectPatientId, status: { in: ["QUEUED", "READY"] } } })) >= MAX_OPEN_EXPORTS) throw new ConflictException("Too many open exports for this person");
    if (dto.recipientUserId) {
      const u = await this.prisma.user.findFirst({ where: { id: dto.recipientUserId, tenantId }, select: { id: true } });
      if (!u) throw new NotFoundException("Recipient not found");
    }
    const job = await this.prisma.passportExportJob.create({ data: { tenantId, subjectPatientId: dto.subjectPatientId, requestedByAccountRef: actor.accountRef, recipientUserId: dto.recipientUserId ?? null, selection: { itemIds: dto.itemIds, from: dto.from, to: dto.to, issuer: dto.issuer, locale: dto.locale ?? "en" } as never, formats: dto.formats, status: "QUEUED", subjectVersion: await this.family.epochOf(tenantId, dto.subjectPatientId), expiresAt: new Date(now.getTime() + ttl * 3_600_000) } });
    const passcode = newPasscode();
    const out = await this.runExport(tenantId, job.id, actor, passcode, now);
    return { jobId: job.id, status: out.status, manifest: out.manifest, passcode, expiresAt: job.expiresAt, passcodeNote: "Shown once. It is never stored and cannot be recovered." };
  }
  private async consentMayShare(tenantId: string, accountRef: string, now: Date): Promise<void> {
    if (await this.prisma.passportClaim.count({ where: { tenantId, claimantRef: accountRef, status: "FROZEN" } })) throw new ForbiddenException("SHARING_PAUSED");
    void now;
  }
  /** The job runner. It re-checks authority at run time, so a withdrawal or an expired proxy between request and build cancels the job. */
  async runExport(tenantId: string, jobId: string, actor: PatientActor, passcode: string, now = this.clock.now()) {
    const job = await this.prisma.passportExportJob.findFirst({ where: { id: jobId, tenantId } });
    if (!job) throw new NotFoundException("Job not found");
    const lock = await this.prisma.passportExportJob.updateMany({ where: { id: jobId, status: "QUEUED" }, data: { status: "RUNNING" } });
    if (lock.count !== 1) return { status: job.status, manifest: job.manifest };
    const cancel = async (reason: string) => { await this.prisma.passportExportJob.update({ where: { id: jobId }, data: { status: "CANCELLED", bundle: null, failureReason: reason } }); return { status: "CANCELLED" as const, manifest: null as unknown }; };
    const auth = await this.family.authority(tenantId, actor.accountRef, job.subjectPatientId, "VIEW_DOCUMENTS", now);
    if (!auth.allow) return cancel("AUTHORITY_ENDED");
    const sel = job.selection as { itemIds?: string[]; from?: string; to?: string; issuer?: string; locale?: "en" | "ar" };
    const rows = await this.prisma.passportVaultItem.findMany({ where: { tenantId, subjectPatientId: job.subjectPatientId, NOT: { category: "EMERGENCY_CARD", reviewStatus: { not: "APPROVED" } } } });
    const candidates: ExportItem[] = rows.map((r) => ({ id: r.id, category: r.category, title: r.title, origin: r.origin, issuerName: r.issuerName, documentDate: r.documentDate, version: r.version, status: r.status, mimeType: r.mimeType, sizeBytes: r.sizeBytes, sha256: r.sha256, hasContent: !!r.content }));
    const manifest = buildManifest({ jobId, subjectPatientId: job.subjectPatientId, generatedAt: now, expiresAt: job.expiresAt, formats: job.formats as ExportFormat[], selection: { itemIds: sel.itemIds, from: sel.from, to: sel.to, issuer: sel.issuer }, candidates, locale: sel.locale ?? "en" });
    // consent may have changed while the manifest was built: authority is read once more before bytes are produced
    const again = await this.family.authority(tenantId, actor.accountRef, job.subjectPatientId, "VIEW_DOCUMENTS", now);
    const fresh = await this.prisma.passportExportJob.findUnique({ where: { id: jobId }, select: { status: true } });
    if (!again.allow || fresh?.status !== "RUNNING") return cancel(again.allow ? "CONSENT_WITHDRAWN" : "AUTHORITY_ENDED");
    const files: Record<string, Uint8Array> = { "manifest.json": strToU8(JSON.stringify(manifest, null, 2)) };
    if (job.formats.includes("ORIGINAL_FILES")) for (const inc of manifest.included) {
      const r = rows.find((x) => x.id === inc.id)!;
      const b = this.checkBytes(r);
      files[`files/${inc.id}-v${inc.version}.${inc.mimeType.split("/")[1] ?? "bin"}`] = b;
    }
    if (job.formats.includes("STRUCTURED_JSON")) files["structured.json"] = strToU8(JSON.stringify({ schema: "kiorly.vault-export/1", items: manifest.included.map((i) => ({ ...i, structured: rows.find((x) => x.id === i.id)?.structured ?? null })) }, null, 2));
    const bundle = encryptBundle(Buffer.from(zipSync(files)), passcode);
    const updated = await this.prisma.passportExportJob.updateMany({ where: { id: jobId, status: "RUNNING" }, data: { status: "READY", manifest: manifest as never, bundle: u8(bundle), bundleSha256: createHash("sha256").update(bundle).digest("hex"), readyAt: now } });
    if (updated.count !== 1) return cancel("CONSENT_WITHDRAWN");
    await this.event(tenantId, "EXPORT_READY", { subjectPatientId: job.subjectPatientId, actorRef: actor.accountRef, channel: "EXPORT", detail: { jobId, included: manifest.included.length, excluded: manifest.excluded.length } });
    return { status: "READY" as const, manifest };
  }
  /** Status for the requester: includes `stale` when an included item has been superseded since the bundle was built. */
  async exportStatus(tenantId: string, user: JwtUser, actor: PatientActor, jobId: string, now = this.clock.now()) {
    this.family.assertRole(user, FRONT_DESK);
    const job = await this.prisma.passportExportJob.findFirst({ where: { id: jobId, tenantId } });
    if (!job) throw new NotFoundException("Job not found");
    await this.family.requireAuthority(tenantId, actor, job.subjectPatientId, "VIEW_DOCUMENTS", now);
    const m = job.manifest as { included?: { id: string; version: number }[] } | null;
    const stale: { id: string; newerVersion: number }[] = [];
    for (const inc of m?.included ?? []) {
      const cur = await this.prisma.passportVaultItem.findFirst({ where: { tenantId, supersedesId: inc.id }, select: { version: true } });
      if (cur) stale.push({ id: inc.id, newerVersion: cur.version });
    }
    const expired = job.expiresAt <= now;
    return { jobId, status: expired && job.status === "READY" ? "EXPIRED" : job.status, expiresAt: job.expiresAt, stale, manifest: job.manifest, sizeBytes: job.bundle ? job.bundle.length : null, sha256: job.bundleSha256, downloads: job.downloads, failureReason: job.failureReason, limits: RETAINED_COPY_LIMITS };
  }
  /** Range download so an interrupted transfer can resume from an offset. Identity, authority, expiry and staleness are checked on every call. */
  async downloadExport(tenantId: string, user: JwtUser, actor: PatientActor | null, jobId: string, o: { offset?: number; length?: number; acceptStale?: boolean } = {}, now = this.clock.now()) {
    const job = await this.prisma.passportExportJob.findFirst({ where: { id: jobId, tenantId } });
    if (!job) throw new NotFoundException("Job not found");
    const isRecipient = !!job.recipientUserId && job.recipientUserId === user.userId;
    if (isRecipient) {
      // a staff recipient is only allowed while the requester's authority still stands
      const a = await this.family.authority(tenantId, job.requestedByAccountRef, job.subjectPatientId, "VIEW_DOCUMENTS", now);
      if (!a.allow) throw new ForbiddenException("AUTHORITY_ENDED");
    } else {
      this.family.assertRole(user, FRONT_DESK);
      if (!actor || actor.accountRef !== job.requestedByAccountRef) throw new ForbiddenException("NOT_THE_REQUESTER");
      await this.family.requireAuthority(tenantId, actor, job.subjectPatientId, "VIEW_DOCUMENTS", now);
    }
    if (job.status !== "READY" || !job.bundle) throw new ConflictException(job.status === "CANCELLED" ? "CONSENT_WITHDRAWN" : `NOT_READY:${job.status}`);
    if (job.expiresAt <= now) throw new ConflictException("EXPIRED");
    const m = job.manifest as { included?: { id: string }[] } | null;
    if (!o.acceptStale) for (const inc of m?.included ?? []) if (await this.prisma.passportVaultItem.count({ where: { tenantId, supersedesId: inc.id } })) throw new ConflictException("STALE_REPORT");
    const all = Buffer.from(job.bundle);
    const off = Math.max(0, o.offset ?? 0);
    const slice = all.subarray(off, o.length ? off + o.length : all.length);
    const complete = off + slice.length >= all.length;
    await this.event(tenantId, complete ? "EXPORT_DOWNLOADED" : "EXPORT_PARTIAL_DOWNLOAD", { subjectPatientId: job.subjectPatientId, actorRef: user.userId, channel: "EXPORT", detail: { jobId, offset: off, bytes: slice.length } });
    if (complete) await this.prisma.passportExportJob.update({ where: { id: jobId }, data: { downloads: { increment: 1 } } });
    return { bytes: slice, totalBytes: all.length, offset: off, complete, sha256: job.bundleSha256 };
  }
  /** Removes the bundle bytes of expired jobs. Safe to run on a schedule and more than once. */
  async cleanupExpired(tenantId: string, now = this.clock.now()) {
    const r = await this.prisma.passportExportJob.updateMany({ where: { tenantId, expiresAt: { lte: now }, status: { in: ["QUEUED", "READY", "RUNNING"] } }, data: { status: "EXPIRED", bundle: null } });
    const stale = await this.prisma.passportShareChallenge.updateMany({ where: { tenantId, status: "ACTIVE", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
    const grants = await this.prisma.passportConsentGrant.updateMany({ where: { tenantId, status: "ACTIVE", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
    return { exports: r.count, challenges: stale.count, grants: grants.count };
  }
}
