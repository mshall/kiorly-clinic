import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { ConflictException, ForbiddenException, GoneException, NotFoundException } from "@nestjs/common";
import { objectStore } from "@kiorly/engines";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { hasAnyRole, hasAnyRoleInSet } from "../common/effective-roles";
import { PrismaService } from "../prisma/prisma.service";
import { UPLOAD_BLOB_STORAGE, type UploadBlobStorage } from "../storage/upload-blob.storage.contract";
import { reject, inspectCapturePart, isSha256Hex, sha256Hex } from "./capture-inspect";
import {
  CAPTURE_MANAGER_ROLES, CAPTURE_MIME_ALLOWLIST, DOCUMENT_MODE_POLICIES, ORIGINAL_ROUTE_FOR, PART_ROLES, PATIENT_CAPTURE_READER_ROLES, captureLimitsFromEnv, isDocumentCaptureMode, isOriginalFidelityMode,
  type CaptureLimits, type DocumentCaptureMode, type PartRole, type RetentionClass,
} from "./capture-modes";
import { sanitiseCaptureSidecar } from "./capture-sidecar";

const KIND = "document-capture" as const;
const { keyBelongsTo, objectKey } = objectStore;
/** A FINALISING claim older than this is abandoned (a crashed completer) and may be taken over. */
const FINALISING_LEASE_MS = 5 * 60 * 1000;
const KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;

/** Lifecycle hook: a deployment or a later policy engine decides how long a completed capture is kept. Default: no automatic expiry. */
export const CAPTURE_RETENTION_POLICY = Symbol("CAPTURE_RETENTION_POLICY");
export interface CaptureRetentionPolicy {
  retainUntil(ctx: { tenantId: string; mode: DocumentCaptureMode; retentionClass: RetentionClass; completedAt: Date }): Date | null;
}

export interface PartDeclaration { mime: string; byteSize: number; sha256: string; role: PartRole }
export interface ChunkMeta { mode: string; partCount: number; role: string; mime: string; byteSize: number; sha256: string; chunkCount: number; chunkOffset: number; patientId?: string }
export interface CompleteInput { mode: string; patientId?: string; parts: PartDeclaration[]; metadata?: unknown }

type UploadRow = Prisma.CaptureUploadGetPayload<{ include: { parts: true } }>;

export function documentCaptureEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DOCUMENT_CAPTURE_UPLOADS?.trim().toLowerCase() !== "false"; // default ON; `false` is the kill switch
}

@Injectable()
export class DocumentCaptureService {
  private readonly log = new Logger(DocumentCaptureService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(UPLOAD_BLOB_STORAGE) private readonly storage: UploadBlobStorage,
    @Optional() @Inject(CAPTURE_RETENTION_POLICY) private readonly retention?: CaptureRetentionPolicy,
  ) {}

  private limits(): CaptureLimits { return captureLimitsFromEnv(); }
  private assertEnabled() { if (!documentCaptureEnabled()) throw new ForbiddenException({ code: "FEATURE_DISABLED", message: "Document capture uploads are switched off" }); }

  // ---- classification and access -------------------------------------------------------------------------------------------------------------------

  /** Mode check at the API: unknown modes and original-fidelity modes never enter this route. */
  private documentMode(mode: unknown): DocumentCaptureMode {
    if (isOriginalFidelityMode(mode)) {
      throw reject(422, "CAPTURE_MODE_REQUIRES_ORIGINAL_ROUTE", "This mode stores the original byte-identical on its own route, never through document capture", { mode, originalRoute: ORIGINAL_ROUTE_FOR[mode] });
    }
    if (!isDocumentCaptureMode(mode)) throw reject(422, "CAPTURE_MODE_UNKNOWN", "Unknown capture mode");
    return mode;
  }
  private assertWriter(user: JwtUser, mode: DocumentCaptureMode) {
    if (user.isTenantOwner || hasAnyRole(user, [...DOCUMENT_MODE_POLICIES[mode].writerRoles])) return;
    throw new ForbiddenException({ code: "CAPTURE_ROLE_NOT_ALLOWED", message: "Your role may not upload this kind of document" });
  }
  private isManager(user: JwtUser) { return Boolean(user.isTenantOwner) || hasAnyRoleInSet(user, CAPTURE_MANAGER_ROLES); }
  private canRead(user: JwtUser, row: { createdById: string; patientId: string | null }) {
    return row.createdById === user.userId || this.isManager(user) || (row.patientId !== null && hasAnyRoleInSet(user, PATIENT_CAPTURE_READER_ROLES));
  }
  private canManage(user: JwtUser, row: { createdById: string }) { return row.createdById === user.userId || this.isManager(user); }
  /** Not found in this organisation OR not allowed to see it: the same 404, so existence never leaks across tenants or colleagues. */
  private async load(tenantId: string, id: string): Promise<UploadRow> {
    const row = await this.prisma.captureUpload.findFirst({ where: { id, tenantId }, include: { parts: { orderBy: { partIndex: "asc" } } } });
    if (!row) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    return row;
  }

  private event(tenantId: string, user: JwtUser | null, action: string, resourceId: string | null, metadata: Record<string, unknown> = {}) {
    // Counts and codes only: never a file name, a hash of content, or any content.
    return this.audit.recordEvent({ tenantId, actorId: user?.userId ?? null, clinicId: null, action: `document_capture.${action}`, resource: "CaptureUpload", resourceId, metadata }).catch((e) => this.log.warn(`audit failed: ${(e as Error).message}`));
  }

  // ---- chunked, resumable upload (the shape the SDK `UploadTarget` expects) -------------------------------------------------------------------------

  /** Chunk indexes the server already holds for this key and part. Unknown keys (also another colleague's) report nothing. */
  async status(tenantId: string, user: JwtUser, key: string, partIndex: number) {
    this.assertEnabled();
    if (!KEY_RE.test(key)) throw reject(400, "IDEMPOTENCY_KEY_INVALID", "The idempotency key is not valid");
    const up = await this.prisma.captureUpload.findFirst({ where: { tenantId, createdById: user.userId, idempotencyKey: key }, select: { id: true, status: true } });
    if (!up) return { state: "NONE" as const, received: [] as number[], chunkCount: null as number | null };
    const part = await this.prisma.captureUploadPart.findFirst({ where: { tenantId, uploadId: up.id, partIndex }, select: { id: true, status: true, chunkCount: true } });
    if (!part) return { state: up.status, received: [] as number[], chunkCount: null as number | null };
    if (part.status === "STORED") return { state: up.status, received: Array.from({ length: part.chunkCount }, (_, i) => i), chunkCount: part.chunkCount };
    const rows = await this.prisma.captureUploadChunk.findMany({ where: { tenantId, partId: part.id }, select: { chunkIndex: true }, orderBy: { chunkIndex: "asc" } });
    return { state: up.status, received: rows.map((r) => r.chunkIndex), chunkCount: part.chunkCount };
  }

  async putChunk(tenantId: string, user: JwtUser, key: string, partIndex: number, chunkIndex: number, m: ChunkMeta, file: { buffer?: Buffer } | undefined) {
    this.assertEnabled();
    const L = this.limits();
    if (!KEY_RE.test(key)) throw reject(400, "IDEMPOTENCY_KEY_INVALID", "The idempotency key is not valid");
    const mode = this.documentMode(m.mode);
    this.assertWriter(user, mode);
    const int = (v: unknown, lo: number, hi: number, f: string) => { if (typeof v !== "number" || !Number.isInteger(v) || v < lo || v > hi) throw reject(400, "UPLOAD_FIELD_INVALID", `${f} is not valid`); return v; };
    int(m.partCount, 1, L.maxParts, "partCount"); int(partIndex, 0, m.partCount - 1, "partIndex");
    int(m.byteSize, 1, Number.MAX_SAFE_INTEGER, "byteSize");
    if (m.byteSize > L.maxPartBytes) throw reject(413, "UPLOAD_TOO_LARGE", `The file is larger than ${Math.floor(L.maxPartBytes / (1024 * 1024))} MB`, { maxBytes: L.maxPartBytes });
    int(m.chunkCount, 1, L.maxChunksPerPart, "chunkCount"); int(chunkIndex, 0, m.chunkCount - 1, "chunkIndex");
    int(m.chunkOffset, 0, m.byteSize - 1, "chunkOffset");
    if (!PART_ROLES.includes(m.role as PartRole)) throw reject(400, "UPLOAD_FIELD_INVALID", "role is not valid");
    const role = m.role as PartRole;
    if (role === "ORIGINAL_AS_CAPTURED" && !DOCUMENT_MODE_POLICIES[mode].originalPartExpected) throw reject(422, "PART_ROLE_NOT_ALLOWED", "This mode does not keep an original beside the copy");
    if (!(CAPTURE_MIME_ALLOWLIST as readonly string[]).includes(m.mime)) throw reject(415, "UPLOAD_TYPE_NOT_ALLOWED", "Only PDF, JPEG, PNG or WEBP documents are accepted");
    if (!isSha256Hex(m.sha256)) throw reject(400, "UPLOAD_FIELD_INVALID", "sha256 is not valid");
    const bytes = file?.buffer;
    if (!bytes?.length) throw reject(400, "UPLOAD_REQUIRED", "A chunk is required in the 'file' field");
    if (bytes.length > L.maxChunkBytes) throw reject(413, "CHUNK_TOO_LARGE", "The chunk is larger than allowed", { maxBytes: L.maxChunkBytes });
    if (m.chunkOffset + bytes.length > m.byteSize) throw reject(422, "CHUNK_OUT_OF_RANGE", "The chunk runs past the declared size");
    if (m.chunkOffset + bytes.length < m.byteSize && bytes.length < L.minChunkBytes) throw reject(422, "CHUNK_TOO_SMALL", "Only the last chunk may be smaller than the minimum", { minBytes: L.minChunkBytes });
    if (m.patientId) await this.assertPatient(tenantId, m.patientId);

    const up = await this.openUpload(tenantId, user, key, mode, m.partCount, m.patientId ?? null);
    if (up.status === "DELETED") throw new GoneException({ code: "UPLOAD_DELETED", message: "This upload was deleted" });
    if (up.status !== "OPEN") throw new ConflictException({ code: "UPLOAD_ALREADY_COMPLETED", message: "This upload is already complete" });
    if (up.mode !== mode || up.partCount !== m.partCount || (up.patientId ?? null) !== (m.patientId ?? null)) throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotency key belongs to a different upload" });

    const part = await this.openPart(tenantId, up, partIndex, { role, mime: m.mime, byteSize: m.byteSize, sha256: m.sha256, chunkCount: m.chunkCount });
    if (part.status !== "OPEN") throw new ConflictException({ code: "UPLOAD_ALREADY_COMPLETED", message: "This part is already stored" });

    const sha = sha256Hex(bytes);
    const existing = await this.prisma.captureUploadChunk.findFirst({ where: { tenantId, partId: part.id, chunkIndex } });
    if (existing) {
      if (existing.sha256 === sha && existing.sizeBytes === bytes.length && existing.byteOffset === m.chunkOffset) return this.chunkAck(up.id, partIndex, chunkIndex, m.chunkCount, true, part.id, tenantId);
      throw new ConflictException({ code: "CHUNK_CONFLICT", message: "This chunk was already received with different content" });
    }
    await this.storage.put(KIND, this.chunkKey(tenantId, up.id, partIndex, chunkIndex), bytes, "application/octet-stream"); // goes through the malware-scanning wrapper
    try {
      await this.prisma.captureUploadChunk.create({ data: { partId: part.id, tenantId, chunkIndex, byteOffset: m.chunkOffset, sizeBytes: bytes.length, sha256: sha } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      const other = await this.prisma.captureUploadChunk.findFirst({ where: { tenantId, partId: part.id, chunkIndex } });
      if (!other || other.sha256 !== sha) throw new ConflictException({ code: "CHUNK_CONFLICT", message: "This chunk was already received with different content" });
      return this.chunkAck(up.id, partIndex, chunkIndex, m.chunkCount, true, part.id, tenantId);
    }
    return this.chunkAck(up.id, partIndex, chunkIndex, m.chunkCount, false, part.id, tenantId);
  }

  private async chunkAck(uploadId: string, partIndex: number, chunkIndex: number, chunkCount: number, replayed: boolean, partId: string, tenantId: string) {
    const receivedCount = await this.prisma.captureUploadChunk.count({ where: { tenantId, partId } });
    return { uploadId, partIndex, chunkIndex, receivedCount, chunkCount, replayed };
  }
  private chunkKey(tenantId: string, uploadId: string, partIndex: number, chunkIndex: number) { return `${tenantId}/capture-chunks/${uploadId}/p${partIndex}/c${chunkIndex}`; }

  private async assertPatient(tenantId: string, patientId: string) {
    const p = await this.prisma.patient.findFirst({ where: { id: patientId, tenantId, deletedAt: null }, select: { id: true } });
    if (!p) throw new NotFoundException({ code: "PATIENT_NOT_FOUND", message: "Patient not found" });
  }

  private async openUpload(tenantId: string, user: JwtUser, key: string, mode: DocumentCaptureMode, partCount: number, patientId: string | null) {
    const where = { tenantId, createdById: user.userId, idempotencyKey: key };
    const found = await this.prisma.captureUpload.findFirst({ where });
    if (found) return found;
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { market: { select: { dataRegion: true } } } });
    if (!tenant) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Organisation not found" });
    try {
      return await this.prisma.captureUpload.create({
        data: {
          tenantId, createdById: user.userId, patientId, mode, idempotencyKey: key, partCount, dataRegion: tenant.market?.dataRegion ?? "unassigned",
          consentState: patientId ? "ACCESS_ALLOWED" : "NOT_REQUIRED", retentionClass: DOCUMENT_MODE_POLICIES[mode].retentionClass, expiresAt: new Date(Date.now() + this.limits().openUploadTtlMs),
        },
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      const again = await this.prisma.captureUpload.findFirst({ where });
      if (!again) throw e;
      return again;
    }
  }

  private async openPart(tenantId: string, up: { id: string }, partIndex: number, d: { role: PartRole; mime: string; byteSize: number; sha256: string; chunkCount: number }) {
    const where = { tenantId, uploadId: up.id, partIndex };
    const same = (p: { role: string; declaredMime: string; declaredBytes: number; declaredSha256: string; chunkCount: number }) => p.role === d.role && p.declaredMime === d.mime && p.declaredBytes === d.byteSize && p.declaredSha256 === d.sha256 && p.chunkCount === d.chunkCount;
    const mismatch = () => new ConflictException({ code: "PART_MISMATCH", message: "This part was declared differently before" });
    const found = await this.prisma.captureUploadPart.findFirst({ where });
    if (found) { if (!same(found)) throw mismatch(); return found; }
    const used = await this.prisma.captureUploadPart.aggregate({ where: { tenantId, uploadId: up.id }, _sum: { declaredBytes: true } });
    if ((used._sum.declaredBytes ?? 0) + d.byteSize > this.limits().maxTotalBytes) throw reject(413, "UPLOAD_TOTAL_TOO_LARGE", "The upload is larger than allowed in total", { maxBytes: this.limits().maxTotalBytes });
    try {
      return await this.prisma.captureUploadPart.create({ data: { uploadId: up.id, tenantId, partIndex, role: d.role, declaredMime: d.mime, declaredBytes: d.byteSize, declaredSha256: d.sha256, chunkCount: d.chunkCount } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      const again = await this.prisma.captureUploadPart.findFirst({ where });
      if (!again || !same(again)) throw mismatch();
      return again;
    }
  }

  // ---- complete: assemble, verify, inspect, scan, store ----------------------------------------------------------------------------------------------

  async complete(tenantId: string, user: JwtUser, key: string, input: CompleteInput) {
    this.assertEnabled();
    if (!KEY_RE.test(key)) throw reject(400, "IDEMPOTENCY_KEY_INVALID", "The idempotency key is not valid");
    const mode = this.documentMode(input.mode);
    this.assertWriter(user, mode);
    const found = await this.prisma.captureUpload.findFirst({ where: { tenantId, createdById: user.userId, idempotencyKey: key }, include: { parts: { orderBy: { partIndex: "asc" } } } });
    if (!found) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    if (found.mode !== mode || (found.patientId ?? null) !== (input.patientId ?? null)) throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotency key belongs to a different upload" });
    if (found.status === "DELETED") throw new GoneException({ code: "UPLOAD_DELETED", message: "This upload was deleted" });
    const declared = input.parts ?? [];
    if (declared.length !== found.partCount || found.parts.length !== found.partCount) throw new ConflictException({ code: "UPLOAD_INCOMPLETE", message: "Not every part was uploaded", retryable: true });
    found.parts.forEach((p, i) => {
      const d = declared[i];
      if (!d || d.mime !== p.declaredMime || d.byteSize !== p.declaredBytes || d.sha256 !== p.declaredSha256 || d.role !== p.role) throw new ConflictException({ code: "PART_MISMATCH", message: "The completed parts differ from what was uploaded" });
    });
    if (found.status === "COMPLETED") return { ...(await this.view(tenantId, found.id)), replayed: true };

    const sc = input.metadata === undefined ? null : sanitiseCaptureSidecar(input.metadata, mode);
    const policy = DOCUMENT_MODE_POLICIES[mode];
    const deliveries = found.parts.filter((p) => p.role === "DELIVERY_COPY").length;
    const originals = found.parts.length - deliveries;
    if (deliveries < 1) throw reject(422, "PART_ROLE_NOT_ALLOWED", "At least one delivery copy is required");
    if (policy.originalPartExpected ? originals !== deliveries : originals !== 0) throw reject(422, "ORIGINAL_PART_REQUIRED", policy.originalPartExpected ? "This mode keeps the untouched original beside every page" : "This mode keeps no separate original");
    // Claim: only one completer at a time (an abandoned claim older than the lease is taken over).
    const now = new Date();
    const claim = await this.prisma.captureUpload.updateMany({ where: { id: found.id, tenantId, OR: [{ status: "OPEN" }, { status: "FINALISING", updatedAt: { lt: new Date(now.getTime() - FINALISING_LEASE_MS) } }] }, data: { status: "FINALISING" } });
    if (claim.count === 0) {
      const cur = await this.prisma.captureUpload.findFirst({ where: { id: found.id, tenantId }, select: { status: true } });
      if (cur?.status === "COMPLETED") return { ...(await this.view(tenantId, found.id)), replayed: true };
      throw new ConflictException({ code: "UPLOAD_IN_PROGRESS", message: "This upload is being finished by another request", retryable: true });
    }

    const partsMissing = await this.missingChunks(tenantId, found);
    if (partsMissing.length) {
      await this.prisma.captureUpload.updateMany({ where: { id: found.id, tenantId, status: "FINALISING" }, data: { status: "OPEN" } });
      throw new ConflictException({ code: "UPLOAD_INCOMPLETE", message: "Some chunks are still missing", retryable: true, missing: partsMissing });
    }
    const written: string[] = [];
    const results: { partId: string; key: string; mime: string; size: number; sha: string; pages: number | null; w: number | null; h: number | null }[] = [];
    try {
      for (const p of found.parts) {
        const bytes = await this.assemble(tenantId, found.id, p);
        if (sha256Hex(bytes) !== p.declaredSha256 || bytes.length !== p.declaredBytes) {
          await this.resetPart(tenantId, found.id, p); // discard the corrupt chunks so the client resends them
          throw reject(422, "CHECKSUM_MISMATCH", "The uploaded bytes do not match the declared checksum", { retryable: true, partIndex: p.partIndex });
        }
        const info = await inspectCapturePart(bytes, { declaredMime: p.declaredMime, limits: this.limits() });
        const finalKey = objectKey(tenantId, "DOCUMENT", now.toISOString(), randomUUID().replace(/-/g, ""));
        await this.storage.put(KIND, finalKey, bytes, info.mime); // malware scan hook: the scanning wrapper refuses (422 UPLOAD_QUARANTINED) and stores nothing
        written.push(finalKey);
        results.push({ partId: p.id, key: finalKey, mime: info.mime, size: info.sizeBytes, sha: info.sha256, pages: info.pageCount, w: info.width, h: info.height });
      }
    } catch (e) {
      for (const k of written) await this.storage.deleteObject(KIND, k).catch(() => undefined);
      await this.prisma.captureUpload.updateMany({ where: { id: found.id, tenantId, status: "FINALISING" }, data: { status: "OPEN" } }); // released: a retry may succeed (for example after a scanner outage)
      await this.event(tenantId, user, "rejected", found.id, { mode, code: (e as { code?: string }).code ?? "ERROR" });
      throw e;
    }
    const retainUntil = this.retention?.retainUntil({ tenantId, mode, retentionClass: policy.retentionClass, completedAt: now }) ?? null;
    await this.prisma.$transaction(async (tx) => {
      for (const r of results) await tx.captureUploadPart.updateMany({ where: { id: r.partId, tenantId }, data: { status: "STORED", mimeType: r.mime, sizeBytes: r.size, sha256: r.sha, storageKey: r.key, pageCount: r.pages, width: r.w, height: r.h } });
      await tx.captureUploadChunk.deleteMany({ where: { tenantId, partId: { in: results.map((r) => r.partId) } } });
      await tx.captureUpload.updateMany({ where: { id: found.id, tenantId }, data: { status: "COMPLETED", completedAt: now, expiresAt: null, retainUntil, ...(sc ? { sidecar: sc.sidecar as unknown as Prisma.InputJsonValue } : {}) } });
    });
    for (const p of found.parts) for (let c = 0; c < p.chunkCount; c++) await this.storage.deleteObject(KIND, this.chunkKey(tenantId, found.id, p.partIndex, c)).catch(() => undefined);
    await this.event(tenantId, user, "completed", found.id, { mode, parts: found.parts.length, totalBytes: results.reduce((n, r) => n + r.size, 0), droppedSidecarFields: sc?.droppedFieldCount ?? 0, retentionClass: policy.retentionClass });
    return { ...(await this.view(tenantId, found.id)), replayed: false };
  }

  private async missingChunks(tenantId: string, up: UploadRow) {
    const out: { partIndex: number; missing: number }[] = [];
    for (const p of up.parts) {
      if (p.status === "STORED") continue;
      const n = await this.prisma.captureUploadChunk.count({ where: { tenantId, partId: p.id } });
      if (n !== p.chunkCount) out.push({ partIndex: p.partIndex, missing: p.chunkCount - n });
    }
    return out;
  }

  private async assemble(tenantId: string, uploadId: string, p: { id: string; partIndex: number; chunkCount: number; declaredBytes: number }): Promise<Buffer> {
    const rows = await this.prisma.captureUploadChunk.findMany({ where: { tenantId, partId: p.id }, orderBy: { chunkIndex: "asc" } });
    let at = 0;
    const parts: Buffer[] = [];
    for (const r of rows) {
      if (r.byteOffset !== at) throw reject(422, "CHUNKS_NOT_CONTIGUOUS", "The chunks do not cover the part without gaps or overlaps", { retryable: true });
      const stream = await this.storage.getReadStream(KIND, this.chunkKey(tenantId, uploadId, p.partIndex, r.chunkIndex));
      const buf = await readAll(stream);
      if (buf.length !== r.sizeBytes || sha256Hex(buf) !== r.sha256) throw reject(422, "CHECKSUM_MISMATCH", "A stored chunk no longer matches what was received", { retryable: true });
      parts.push(buf);
      at += r.sizeBytes;
    }
    if (at !== p.declaredBytes) throw reject(422, "CHUNKS_NOT_CONTIGUOUS", "The chunks do not add up to the declared size", { retryable: true });
    return Buffer.concat(parts);
  }

  private async resetPart(tenantId: string, uploadId: string, p: { id: string; partIndex: number; chunkCount: number }) {
    await this.prisma.captureUploadChunk.deleteMany({ where: { tenantId, partId: p.id } });
    await this.prisma.captureUpload.updateMany({ where: { id: uploadId, tenantId, status: "FINALISING" }, data: { status: "OPEN" } });
    for (let c = 0; c < p.chunkCount; c++) await this.storage.deleteObject(KIND, this.chunkKey(tenantId, uploadId, p.partIndex, c)).catch(() => undefined);
  }

  // ---- single request convenience (web and small files): the same state machine, one part and one chunk ----------------------------------------------

  async uploadWhole(tenantId: string, user: JwtUser, f: { mode: string; idempotencyKey: string; sha256?: string; patientId?: string; metadata?: unknown; role?: string }, file: { buffer?: Buffer; mimetype?: string } | undefined) {
    this.assertEnabled();
    const bytes = file?.buffer;
    if (!bytes?.length) throw reject(400, "UPLOAD_REQUIRED", "A file is required in the 'file' field");
    const sha = sha256Hex(bytes);
    if (f.sha256 !== undefined && f.sha256 !== sha) throw reject(422, "CHECKSUM_MISMATCH", "The uploaded bytes do not match the declared checksum");
    const sniffed = objectStore.sniffType(bytes);
    const mime = sniffed && (CAPTURE_MIME_ALLOWLIST as readonly string[]).includes(sniffed) ? sniffed : (file?.mimetype ?? "application/octet-stream");
    const declaredMime = (file?.mimetype ?? "").split(";")[0]!.trim().toLowerCase();
    if (declaredMime && declaredMime !== "application/octet-stream" && sniffed && declaredMime !== sniffed && !(sniffed === "image/jpeg" && declaredMime === "image/jpg")) throw reject(415, "UPLOAD_TYPE_MISMATCH", "The declared file type does not match the file content");
    const role = (f.role ?? "DELIVERY_COPY") as PartRole;
    // A chunk smaller than the minimum is fine here: it is the only (last) chunk. Size caps are enforced by the same checks as the chunked path.
    const meta: ChunkMeta = { mode: f.mode, partCount: 1, role, mime, byteSize: bytes.length, sha256: sha, chunkCount: 1, chunkOffset: 0, ...(f.patientId ? { patientId: f.patientId } : {}) };
    const doc = documentModeOrThrow(f.mode);
    if (DOCUMENT_MODE_POLICIES[doc].originalPartExpected) throw reject(422, "ORIGINAL_PART_REQUIRED", "This mode keeps the untouched original beside the copy: use the chunked upload with both parts");
    if (bytes.length > this.limits().maxChunkBytes) throw reject(413, "UPLOAD_TOO_LARGE", "Use the chunked upload for files larger than one chunk", { maxBytes: this.limits().maxChunkBytes });
    const prior = KEY_RE.test(f.idempotencyKey) ? await this.prisma.captureUpload.findFirst({ where: { tenantId, createdById: user.userId, idempotencyKey: f.idempotencyKey }, include: { parts: true } }) : null;
    if (prior?.status === "COMPLETED") { // retry of a finished upload: the same bytes replay the stored result, different bytes are a misuse of the key
      if (prior.mode === doc && prior.parts.length === 1 && prior.parts[0]!.declaredSha256 === sha) return { ...(await this.view(tenantId, prior.id)), replayed: true };
      throw new ConflictException({ code: "IDEMPOTENCY_KEY_REUSED", message: "This idempotency key belongs to a different upload" });
    }
    await this.putChunk(tenantId, user, f.idempotencyKey, 0, 0, meta, { buffer: bytes });
    return this.complete(tenantId, user, f.idempotencyKey, { mode: f.mode, ...(f.patientId ? { patientId: f.patientId } : {}), parts: [{ mime, byteSize: bytes.length, sha256: sha, role }], ...(f.metadata === undefined ? {} : { metadata: f.metadata }) });
  }

  // ---- read side ---------------------------------------------------------------------------------------------------------------------------------------

  async view(tenantId: string, id: string) {
    const r = await this.load(tenantId, id);
    return {
      id: r.id, mode: r.mode, status: r.status, partCount: r.partCount, patientId: r.patientId, dataRegion: r.dataRegion, consentState: r.consentState, retentionClass: r.retentionClass,
      retainUntil: r.retainUntil, completedAt: r.completedAt, createdAt: r.createdAt, sidecar: r.sidecar ?? null,
      parts: r.parts.map((p) => ({ partIndex: p.partIndex, role: p.role, status: p.status, mime: p.mimeType, sizeBytes: p.sizeBytes, sha256: p.sha256, pageCount: p.pageCount, width: p.width, height: p.height })),
    };
  }

  async get(tenantId: string, user: JwtUser, id: string) {
    this.assertEnabled();
    const r = await this.load(tenantId, id);
    if (!this.canRead(user, r)) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    return this.view(tenantId, id);
  }

  async list(tenantId: string, user: JwtUser, q: { patientId?: string; mode?: string }) {
    this.assertEnabled();
    const rows = await this.prisma.captureUpload.findMany({
      where: { tenantId, status: { in: ["COMPLETED"] }, ...(q.patientId ? { patientId: q.patientId } : {}), ...(q.mode ? { mode: q.mode } : {}), ...(this.isManager(user) ? {} : { OR: [{ createdById: user.userId }, ...(hasAnyRoleInSet(user, PATIENT_CAPTURE_READER_ROLES) ? [{ patientId: { not: null } }] : [])] }) },
      orderBy: { createdAt: "desc" }, take: 100, select: { id: true },
    });
    return { items: await Promise.all(rows.map((r) => this.view(tenantId, r.id))) };
  }

  /** Bytes of one stored part, only for the owning organisation, only while access is allowed. Every read is audited (ids and counts, never names or content). */
  async content(tenantId: string, user: JwtUser, id: string, partIndex: number): Promise<{ stream: Readable; contentType: string; sizeBytes: number }> {
    this.assertEnabled();
    const r = await this.load(tenantId, id);
    if (!this.canRead(user, r)) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    if (r.status !== "COMPLETED") throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    const part = r.parts.find((p) => p.partIndex === partIndex && p.status === "STORED");
    if (!part?.storageKey || !part.mimeType || part.sizeBytes == null) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Part not found" });
    if (r.consentState === "ACCESS_REVOKED") { await this.event(tenantId, user, "read_denied", r.id, { reason: "CONSENT_REVOKED" }); throw new ForbiddenException({ code: "CONSENT_REVOKED", message: "Access to this document was revoked" }); }
    if (r.patientId) {
      const withdrawn = await this.prisma.patientConsent.findFirst({ where: { tenantId, patientId: r.patientId, purpose: "document_capture", granted: false }, select: { id: true } });
      if (withdrawn) { await this.event(tenantId, user, "read_denied", r.id, { reason: "CONSENT_WITHDRAWN" }); throw new ForbiddenException({ code: "CONSENT_WITHDRAWN", message: "The patient withdrew consent for document access" }); }
    }
    if (!keyBelongsTo(part.storageKey, tenantId)) throw new ForbiddenException({ code: "UPLOAD_KEY_FOREIGN", message: "Not this organisation's file" });
    const stream = await this.storage.getReadStream(KIND, part.storageKey);
    await this.event(tenantId, user, "read", r.id, { partIndex, role: part.role });
    return { stream, contentType: part.mimeType, sizeBytes: part.sizeBytes };
  }

  // ---- consent, lifecycle, secure delete -------------------------------------------------------------------------------------------------------------

  /** Revocation is one way and immediate: nobody (not even a manager) can read the bytes afterwards. Deleting stays possible. */
  async revokeAccess(tenantId: string, user: JwtUser, id: string) {
    this.assertEnabled();
    const r = await this.load(tenantId, id);
    if (!this.canManage(user, r)) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    if (r.status !== "COMPLETED") throw new ConflictException({ code: "UPLOAD_NOT_COMPLETE", message: "Only a finished upload has access to revoke" });
    if (r.consentState === "NOT_REQUIRED") throw new ConflictException({ code: "CONSENT_NOT_APPLICABLE", message: "This upload is not bound to a patient" });
    if (r.consentState !== "ACCESS_REVOKED") {
      await this.prisma.captureUpload.updateMany({ where: { id, tenantId, consentState: "ACCESS_ALLOWED" }, data: { consentState: "ACCESS_REVOKED", consentRevokedAt: new Date() } });
      await this.event(tenantId, user, "access_revoked", id, { mode: r.mode });
    }
    return this.view(tenantId, id);
  }

  /** Secure delete: the stored objects and chunks go first (a failure leaves the row so a retry finishes the job), then the row keeps only a tombstone with no hash, size or sidecar. */
  async remove(tenantId: string, user: JwtUser | null, id: string, opts: { reason?: "USER" | "EXPIRED" | "RETENTION" } = {}) {
    if (user) this.assertEnabled();
    const r = await this.load(tenantId, id);
    if (user && !this.canManage(user, r)) throw new NotFoundException({ code: "UPLOAD_NOT_FOUND", message: "Upload not found" });
    if (r.status === "DELETED") return { id, status: "DELETED" as const, replayed: true };
    if (user && r.status === "COMPLETED" && r.retentionClass === "LEGAL_OR_HISTORICAL" && r.retainUntil && r.retainUntil.getTime() > Date.now()) {
      throw new ConflictException({ code: "RETENTION_ACTIVE", message: "This document is under a retention period", retainUntil: r.retainUntil });
    }
    for (const p of r.parts) {
      if (p.storageKey && keyBelongsTo(p.storageKey, tenantId)) await this.storage.deleteObject(KIND, p.storageKey);
      for (let c = 0; c < p.chunkCount; c++) await this.storage.deleteObject(KIND, this.chunkKey(tenantId, r.id, p.partIndex, c));
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.captureUploadChunk.deleteMany({ where: { tenantId, partId: { in: r.parts.map((p) => p.id) } } });
      await tx.captureUploadPart.updateMany({ where: { tenantId, uploadId: r.id }, data: { status: "DELETED", storageKey: null, sha256: null, mimeType: null, sizeBytes: null, pageCount: null, width: null, height: null, declaredSha256: "0".repeat(64) } });
      await tx.captureUpload.updateMany({ where: { id: r.id, tenantId }, data: { status: "DELETED", deletedAt: new Date(), sidecar: Prisma.DbNull, expiresAt: null } });
    });
    await this.event(tenantId, user, "deleted", r.id, { mode: r.mode, reason: opts.reason ?? "USER", wasStatus: r.status });
    return { id, status: "DELETED" as const, replayed: false };
  }

  /** Lifecycle sweep (called by the scheduler and by tests): abandoned OPEN uploads, and completed captures whose retention date has passed. Bounded per run. */
  async sweep(now = new Date(), batch = 50) {
    let expired = 0;
    let retained = 0;
    // tenant-scope: system lifecycle sweep across every organisation; each row is then handled only with its own tenantId
    const open = await this.prisma.captureUpload.findMany({ where: { status: { in: ["OPEN", "FINALISING"] }, expiresAt: { lt: now } }, select: { id: true, tenantId: true }, take: batch });
    for (const u of open) { await this.remove(u.tenantId, null, u.id, { reason: "EXPIRED" }); expired++; }
    // tenant-scope: system lifecycle sweep across every organisation; each row is then handled only with its own tenantId
    const due = await this.prisma.captureUpload.findMany({ where: { status: "COMPLETED", retainUntil: { lt: now } }, select: { id: true, tenantId: true }, take: batch });
    for (const u of due) { await this.remove(u.tenantId, null, u.id, { reason: "RETENTION" }); retained++; }
    return { expired, retained };
  }
}

function documentModeOrThrow(mode: unknown): DocumentCaptureMode {
  if (isOriginalFidelityMode(mode)) throw reject(422, "CAPTURE_MODE_REQUIRES_ORIGINAL_ROUTE", "This mode stores the original byte-identical on its own route, never through document capture", { mode, originalRoute: ORIGINAL_ROUTE_FOR[mode] });
  if (!isDocumentCaptureMode(mode)) throw reject(422, "CAPTURE_MODE_UNKNOWN", "Unknown capture mode");
  return mode;
}

async function readAll(s: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of s) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}
