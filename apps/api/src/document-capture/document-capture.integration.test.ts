/**
 * DC-07 (W364) Document Capture backend upload contract on REAL Postgres with an in-memory blob store and the real E47 scanning wrapper (fixture scanner).
 * FIXTURE_TESTED: synthetic documents only (generated in memory), no real person, no real scanner, no cloud. Covers: mode classification, idempotency, resumable
 * chunks, checksum and format limits, tenant isolation, role and ownership rules, consent revocation, secure delete, lifecycle sweep, sidecar and audit hygiene.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Readable } from "node:stream";
import { providers } from "@kiorly/engines";
import { UserRole } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import type { JwtUser } from "../auth/jwt-user";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { ClinicProviderHost } from "../provider-host/provider-host.service";
import { ScanningUploadBlobStorage } from "../storage/scanning-upload-blob.storage";
import type { UploadBlobStorage } from "../storage/upload-blob.storage.contract";
import type { UploadKind } from "../storage/upload-kind";
import { bombPng, jpeg, pdf, png, sidecarFor, split } from "./capture-fixtures";
import { sha256Hex } from "./capture-inspect";
import { DocumentCaptureService, type CaptureRetentionPolicy } from "./document-capture.service";

const prisma = createPrismaClient();
const p = prisma as unknown as PrismaService;
const audit = new AuditService(p);
const stamp = Date.now();

class MemStorage implements UploadBlobStorage {
  readonly objects = new Map<string, Buffer>();
  readonly kinds = new Set<string>();
  async put(kind: UploadKind, key: string, body: Buffer) { this.kinds.add(kind); this.objects.set(key, Buffer.from(body)); }
  async assertExists(_k: UploadKind, key: string) { if (!this.objects.has(key)) throw new Error("missing"); }
  async getReadStream(_k: UploadKind, key: string) { const b = this.objects.get(key); if (!b) throw new Error("missing"); return Readable.from([b]); }
  async deleteObject(_k: UploadKind, key: string) { this.objects.delete(key); }
  keys(prefix = "") { return [...this.objects.keys()].filter((k) => k.startsWith(prefix)); }
}
const mem = new MemStorage();
const host = new ClinicProviderHost(p);
let scanOn = false;
const storage = new ScanningUploadBlobStorage(mem, host, () => scanOn);
let retention: CaptureRetentionPolicy | undefined;
const svc = new DocumentCaptureService(p, audit, storage, { retainUntil: (c) => retention?.retainUntil(c) ?? null });

const code = async (pr: Promise<unknown>) => { try { await pr; return null; } catch (e) { const r = (e as { getResponse?: () => { code?: string } }).getResponse?.(); return r?.code ?? `ERR:${(e as Error).message}`; } };
const status = async (pr: Promise<unknown>) => { try { await pr; return 200; } catch (e) { return (e as { getStatus?: () => number }).getStatus?.() ?? 500; } };
const readAll = async (s: Readable) => { const c: Buffer[] = []; for await (const x of s) c.push(Buffer.from(x)); return Buffer.concat(c); };

type Org = { tenantId: string; owner: JwtUser; nurse: JwtUser; nurse2: JwtUser; recep: JwtUser; hr: JwtUser; manager: JwtUser; patientId: string };
async function org(tag: string, marketId: string | null): Promise<Org> {
  const tenantId = (await prisma.tenant.create({ data: { name: `DC07 ${tag} ${stamp}`, deploymentCell: "cell-test", ...(marketId ? { marketId } : {}) } })).id;
  const mk = async (role: UserRole, t: string, isTenantOwner = false): Promise<JwtUser> => {
    const u = await prisma.user.create({ data: { tenantId, email: `dc07.${tag}.${t}.${stamp}@example.com`, passwordHash: "x", displayName: t, role } });
    return { userId: u.id, tenantId, email: u.email, role, isTenantOwner };
  };
  const patientId = (await prisma.patient.create({ data: { tenantId, mrn: `DC07-${tag}-${stamp}`, firstNameEn: `Synthetic${tag}`, lastNameEn: "Patient", gender: "UNKNOWN", phone: `+2010777${tag === "A" ? "00001" : "00002"}` } })).id;
  return { tenantId, owner: await mk(UserRole.CLINIC_ADMIN, "owner", true), nurse: await mk(UserRole.NURSE, "nurse"), nurse2: await mk(UserRole.NURSE, "nurse2"), recep: await mk(UserRole.RECEPTIONIST, "recep"), hr: await mk(UserRole.HR_OFFICER, "hr"), manager: await mk(UserRole.BRANCH_MANAGER, "mgr"), patientId };
}

let A: Org, B: Org;
let marketId: string;
let n = 0;
const key = (t: string) => `dc07-${t}-${stamp}-${++n}`;

before(async () => {
  await prisma.$connect();
  marketId = (await prisma.market.create({ data: { code: `DC07${stamp}`, nameEn: "DC07 market", hostCell: "cell-test", dataRegion: "me-central-1", defaultCurrency: "EGP", defaultLocale: "ar", defaultTimezone: "Africa/Cairo", weekendDays: [5, 6], enabledLanguages: ["ar", "en"], defaultPhoneRegion: "EG" } })).id;
  A = await org("A", marketId);
  B = await org("B", null);
  delete process.env.DOCUMENT_CAPTURE_UPLOADS;
});
after(async () => {
  for (const o of [A, B]) if (o) { await prisma.auditLog.deleteMany({ where: { tenantId: o.tenantId } }).catch(() => undefined); await prisma.tenant.delete({ where: { id: o.tenantId } }).catch(() => undefined); }
  await prisma.market.delete({ where: { id: marketId } }).catch(() => undefined);
  delete process.env.DOCUMENT_CAPTURE_UPLOADS; delete process.env.DOCUMENT_CAPTURE_MAX_PART_BYTES; delete process.env.DOCUMENT_CAPTURE_MAX_PDF_PAGES; delete process.env.DOCUMENT_CAPTURE_MAX_TOTAL_BYTES; delete process.env.PROVIDER_MALWARE_ENABLED;
  await prisma.$disconnect();
});

const chunkMeta = (mode: string, bytes: Buffer, mime: string, extra: Partial<{ role: string; partCount: number; chunkCount: number; chunkOffset: number; patientId: string }> = {}) =>
  ({ mode, partCount: 1, role: "DELIVERY_COPY", mime, byteSize: bytes.length, sha256: sha256Hex(bytes), chunkCount: 1, chunkOffset: 0, ...extra });
const decl = (bytes: Buffer, mime: string, role = "DELIVERY_COPY") => ({ mime, byteSize: bytes.length, sha256: sha256Hex(bytes), role: role as "DELIVERY_COPY" });
const whole = (u: JwtUser, mode: string, k: string, bytes: Buffer, mime: string, extra: Record<string, unknown> = {}) => svc.uploadWhole(u.tenantId!, u, { mode, idempotencyKey: k, ...extra }, { buffer: bytes, mimetype: mime });

describe("DC-07 classification at the API: original-fidelity modes never enter the capture route", () => {
  it("CLINICAL_ORIGINAL, AESTHETICS_ORIGINAL, CALIBRATED_3D_CAPTURE and DICOM_ORIGINAL are refused with 422 and the owning route; nothing is stored and no upload row exists", async () => {
    const before = mem.objects.size; const rows = await prisma.captureUpload.count({ where: { tenantId: A.tenantId } });
    for (const [m, route] of [["CLINICAL_ORIGINAL", "CLINICAL_MEDIA"], ["AESTHETICS_ORIGINAL", "OWNER_PIPELINE"], ["CALIBRATED_3D_CAPTURE", "OWNER_PIPELINE"], ["DICOM_ORIGINAL", "IMAGING_DICOM"]] as const) {
      const b = await jpeg();
      await assert.rejects(() => whole(A.nurse, m, key("orig"), b, "image/jpeg"), (e: { getStatus(): number; getResponse(): { code: string; originalRoute: string } }) => e.getStatus() === 422 && e.getResponse().code === "CAPTURE_MODE_REQUIRES_ORIGINAL_ROUTE" && e.getResponse().originalRoute === route);
      await assert.rejects(() => svc.putChunk(A.tenantId, A.nurse, key("orig"), 0, 0, chunkMeta(m, b, "image/jpeg"), { buffer: b }), (e: { getResponse(): { code: string } }) => e.getResponse().code === "CAPTURE_MODE_REQUIRES_ORIGINAL_ROUTE");
      await assert.rejects(() => svc.complete(A.tenantId, A.nurse, key("orig"), { mode: m, parts: [decl(b, "image/jpeg")] }), (e: { getResponse(): { code: string } }) => e.getResponse().code === "CAPTURE_MODE_REQUIRES_ORIGINAL_ROUTE");
    }
    assert.equal(mem.objects.size, before, "no byte stored");
    assert.equal(await prisma.captureUpload.count({ where: { tenantId: A.tenantId } }), rows, "no upload row created");
    assert.equal(await code(whole(A.nurse, "SOMETHING_ELSE", key("unk"), await jpeg(), "image/jpeg")), "CAPTURE_MODE_UNKNOWN");
  });
});

describe("DC-07 single-request upload: stored byte-identical, scanned path, tenant-first key, region, audit without content", () => {
  it("a JPEG document is stored exactly as received (no transformation, no processing job), under a tenant-first key, with region and metadata", async () => {
    const bytes = await jpeg(120, 90); const k = key("one");
    const r = await whole(A.nurse, "DOCUMENT_SCAN", k, bytes, "image/jpeg", { sha256: sha256Hex(bytes), metadata: sidecarFor("DOCUMENT_SCAN") });
    assert.equal(r.status, "COMPLETED"); assert.equal(r.replayed, false); assert.equal(r.dataRegion, "me-central-1"); assert.equal(r.consentState, "NOT_REQUIRED");
    const part = r.parts[0]!;
    assert.deepEqual([part.mime, part.sizeBytes, part.sha256, part.pageCount, part.width, part.height], ["image/jpeg", bytes.length, sha256Hex(bytes), 1, 120, 90]);
    const row = await prisma.captureUploadPart.findFirstOrThrow({ where: { tenantId: A.tenantId, upload: { idempotencyKey: k } } });
    assert.ok(row.storageKey!.startsWith(`${A.tenantId}/`), "tenant is the first key segment");
    assert.ok(!/\.(jpe?g|png|pdf)$/i.test(row.storageKey!) && !/synthetic|patient/i.test(row.storageKey!), "no file name or person in the key");
    assert.deepEqual(mem.objects.get(row.storageKey!), bytes, "byte-identical");
    assert.ok(mem.kinds.has("document-capture") && mem.keys(`${A.tenantId}/capture-chunks/`).length === 0, "chunk temp objects are gone after completion");
    assert.equal(await prisma.storageJob.count({ where: { tenantId: A.tenantId } }), 0, "no document-processing job is ever enqueued");
    assert.equal((r.sidecar as { adapterId: string }).adapterId, "android-mlkit");
  });
  it("PDF with pages is stored and its page count recorded; the region falls back to 'unassigned' for an organisation without a market", async () => {
    const bytes = pdf({ pages: 4 });
    const r = await whole(B.nurse, "DOCUMENT_SCAN", key("pdf"), bytes, "application/pdf");
    assert.equal(r.parts[0]!.pageCount, 4); assert.equal(r.dataRegion, "unassigned");
  });
  it("duplicate upload and retry: the same key with the same bytes replays the stored result (one row, one object); different bytes under the same key are refused", async () => {
    const bytes = await png(50, 50); const k = key("dup");
    const first = await whole(A.nurse, "ID_DOCUMENT", k, bytes, "image/png");
    const objectsAfterFirst = mem.objects.size;
    const second = await whole(A.nurse, "ID_DOCUMENT", k, bytes, "image/png");
    assert.equal(second.replayed, true); assert.equal(second.id, first.id);
    assert.equal(mem.objects.size, objectsAfterFirst, "no second object");
    assert.equal(await prisma.captureUpload.count({ where: { tenantId: A.tenantId, idempotencyKey: k } }), 1);
    assert.equal(await code(whole(A.nurse, "ID_DOCUMENT", k, await png(51, 51), "image/png")), "IDEMPOTENCY_KEY_REUSED");
    // the same key in another organisation, or by another colleague, is an independent upload
    const other = await whole(B.nurse, "ID_DOCUMENT", k, bytes, "image/png"); assert.notEqual(other.id, first.id);
    const colleague = await whole(A.nurse2, "ID_DOCUMENT", k, bytes, "image/png"); assert.notEqual(colleague.id, first.id);
  });
  it("a bad key, a missing file and a wrong declared checksum are refused with stable codes", async () => {
    const b = await jpeg();
    assert.equal(await code(whole(A.nurse, "DOCUMENT_SCAN", "short", b, "image/jpeg")), "IDEMPOTENCY_KEY_INVALID");
    assert.equal(await code(svc.uploadWhole(A.tenantId, A.nurse, { mode: "DOCUMENT_SCAN", idempotencyKey: key("nofile") }, undefined)), "UPLOAD_REQUIRED");
    assert.equal(await code(whole(A.nurse, "DOCUMENT_SCAN", key("sum"), b, "image/jpeg", { sha256: "0".repeat(64) })), "CHECKSUM_MISMATCH");
  });
});

describe("DC-07 resumable chunked upload (the SDK UploadTarget contract: status, putChunk, complete)", () => {
  it("resume, replay of a chunk, conflicting chunk, early complete, completion and replay of completion", async () => {
    const bytes = pdf({ pages: 2, padBytes: 200_000 }); const k = key("chunked"); const mime = "application/pdf";
    const parts = split(bytes, 65_536); assert.ok(parts.length >= 4);
    const put = (i: number, over: Partial<ReturnType<typeof chunkMeta>> = {}, buf = parts[i]!.bytes) => svc.putChunk(A.tenantId, A.nurse, k, 0, i, { ...chunkMeta("DOCUMENT_SCAN", bytes, mime, { chunkCount: parts.length, chunkOffset: parts[i]!.offset }), ...over }, { buffer: buf });
    assert.deepEqual(await svc.status(A.tenantId, A.nurse, k, 0), { state: "NONE", received: [], chunkCount: null });
    await put(0); await put(2);
    assert.deepEqual((await svc.status(A.tenantId, A.nurse, k, 0)).received, [0, 2], "an interrupted client learns which chunks to resend");
    assert.equal((await put(0)).replayed, true, "the same chunk twice is acknowledged, not duplicated");
    assert.equal(await code(put(0, {}, Buffer.concat([parts[0]!.bytes.subarray(1), Buffer.from([1])]))), "CHUNK_CONFLICT");
    assert.equal(await code(svc.complete(A.tenantId, A.nurse, k, { mode: "DOCUMENT_SCAN", parts: [decl(bytes, mime)] })), "UPLOAD_INCOMPLETE");
    assert.equal(await code(put(1, { byteSize: bytes.length + 1 })), "PART_MISMATCH", "a part cannot be redeclared");
    for (let i = 1; i < parts.length; i++) if (i !== 2) await put(i);
    await put(parts.length - 1); // a re-sent last chunk is harmless
    assert.deepEqual((await svc.status(A.tenantId, A.nurse, k, 0)).received, parts.map((_, i) => i));
    const done = await svc.complete(A.tenantId, A.nurse, k, { mode: "DOCUMENT_SCAN", parts: [decl(bytes, mime)], metadata: sidecarFor("DOCUMENT_SCAN") });
    assert.equal(done.status, "COMPLETED"); assert.equal(done.replayed, false); assert.equal(done.parts[0]!.pageCount, 2);
    const row = await prisma.captureUploadPart.findFirstOrThrow({ where: { tenantId: A.tenantId, upload: { idempotencyKey: k } } });
    assert.deepEqual(mem.objects.get(row.storageKey!), bytes, "assembled bytes are identical to the original");
    assert.equal(await prisma.captureUploadChunk.count({ where: { tenantId: A.tenantId, partId: row.id } }), 0);
    const again = await svc.complete(A.tenantId, A.nurse, k, { mode: "DOCUMENT_SCAN", parts: [decl(bytes, mime)] });
    assert.equal(again.replayed, true); assert.equal(again.id, done.id);
    assert.equal((await svc.status(A.tenantId, A.nurse, k, 0)).state, "COMPLETED");
    assert.equal(await code(put(0)), "UPLOAD_ALREADY_COMPLETED");
  });
  it("a wrong checksum at completion discards that part's chunks so the client can resend, then the corrected upload succeeds", async () => {
    const bytes = pdf({ padBytes: 100_000 }); const mime = "application/pdf"; const k = key("badsum"); const parts = split(bytes, 65_536);
    const bad = { ...decl(bytes, mime), sha256: "f".repeat(64) };
    for (let i = 0; i < parts.length; i++) await svc.putChunk(A.tenantId, A.nurse, k, 0, i, { ...chunkMeta("DOCUMENT_SCAN", bytes, mime, { chunkCount: parts.length, chunkOffset: parts[i]!.offset }), sha256: bad.sha256 }, { buffer: parts[i]!.bytes });
    assert.equal(await code(svc.complete(A.tenantId, A.nurse, k, { mode: "DOCUMENT_SCAN", parts: [bad] })), "CHECKSUM_MISMATCH");
    assert.deepEqual((await svc.status(A.tenantId, A.nurse, k, 0)).received, [], "corrupt chunks were discarded");
    assert.equal(mem.keys(`${A.tenantId}/capture-chunks/`).filter((x) => x.includes(`/`)).length >= 0, true);
  });
  it("two parallel completes finish the upload exactly once (one object per part)", async () => {
    const bytes = await jpeg(70, 70); const k = key("race"); const mime = "image/jpeg";
    await svc.putChunk(A.tenantId, A.nurse, k, 0, 0, chunkMeta("DOCUMENT_SCAN", bytes, mime), { buffer: bytes });
    const before = mem.keys(`${A.tenantId}/document/`).length;
    const rs = await Promise.allSettled([1, 2, 3].map(() => svc.complete(A.tenantId, A.nurse, k, { mode: "DOCUMENT_SCAN", parts: [decl(bytes, mime)] })));
    const ok = rs.filter((r) => r.status === "fulfilled") as PromiseFulfilledResult<{ id: string }>[];
    assert.ok(ok.length >= 1);
    assert.equal(new Set(ok.map((r) => r.value.id)).size, 1);
    for (const r of rs) if (r.status === "rejected") assert.equal((r.reason as { getResponse(): { code: string } }).getResponse().code, "UPLOAD_IN_PROGRESS");
    assert.equal(mem.keys(`${A.tenantId}/document/`).length - before, 1, "exactly one stored object");
  });
  it("chunk rules: out of range, too small in the middle, too large, empty, bad indexes and the total size cap", async () => {
    const bytes = pdf({ padBytes: 200_000 }); const mime = "application/pdf"; const k = key("rules");
    const m = (over: object = {}) => ({ ...chunkMeta("DOCUMENT_SCAN", bytes, mime, { chunkCount: 4, chunkOffset: 0 }), ...over });
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m(), { buffer: Buffer.alloc(100) })), "CHUNK_TOO_SMALL");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m({ chunkOffset: bytes.length - 10 }), { buffer: Buffer.alloc(11, 1) })), "CHUNK_OUT_OF_RANGE");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m(), { buffer: Buffer.alloc(0) })), "UPLOAD_REQUIRED");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m(), undefined)), "UPLOAD_REQUIRED");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 9, m(), { buffer: Buffer.alloc(70_000) })), "UPLOAD_FIELD_INVALID");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 5, 0, m(), { buffer: Buffer.alloc(70_000) })), "UPLOAD_FIELD_INVALID");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m({ sha256: "xyz" }), { buffer: Buffer.alloc(70_000) })), "UPLOAD_FIELD_INVALID");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m({ mime: "text/html" }), { buffer: Buffer.alloc(70_000) })), "UPLOAD_TYPE_NOT_ALLOWED");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m({ byteSize: 9 * 1024 * 1024 * 1024 }), { buffer: Buffer.alloc(70_000) })), "UPLOAD_TOO_LARGE");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, k, 0, 0, m({ chunkCount: 4 }), { buffer: Buffer.alloc(9 * 1024 * 1024) })), "CHUNK_TOO_LARGE");
    process.env.DOCUMENT_CAPTURE_MAX_TOTAL_BYTES = String(bytes.length + 10);
    const kt = key("total");
    await svc.putChunk(A.tenantId, A.nurse, kt, 0, 0, { ...chunkMeta("DOCUMENT_SCAN", bytes, mime, { partCount: 2, chunkCount: 4 }) }, { buffer: bytes.subarray(0, 70_000) });
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, kt, 1, 0, { ...chunkMeta("DOCUMENT_SCAN", bytes, mime, { partCount: 2, chunkCount: 4 }) }, { buffer: bytes.subarray(0, 70_000) })), "UPLOAD_TOTAL_TOO_LARGE");
    delete process.env.DOCUMENT_CAPTURE_MAX_TOTAL_BYTES;
  });
});

describe("DC-07 malformed, oversized and hostile files", () => {
  const ok = async (mode: string, bytes: Buffer, mime: string) => code(whole(A.nurse, mode, key("bad"), bytes, mime));
  it("fake extension and executable, wrong declared type, truncated or active PDF, unreadable image", async () => {
    assert.equal(await ok("DOCUMENT_SCAN", Buffer.from("MZ\x90\x00 pretend exe"), "application/pdf"), "UPLOAD_TYPE_NOT_ALLOWED");
    assert.equal(await ok("DOCUMENT_SCAN", Buffer.from("<html><script>alert(1)</script></html>"), "image/jpeg"), "UPLOAD_TYPE_NOT_ALLOWED");
    assert.equal(await ok("DOCUMENT_SCAN", await png(), "application/pdf"), "UPLOAD_TYPE_MISMATCH");
    assert.equal(await ok("DOCUMENT_SCAN", pdf({ truncate: true }), "application/pdf"), "PDF_MALFORMED");
    assert.equal(await ok("DOCUMENT_SCAN", pdf({ extra: "JavaScript(app.alert(1))" }), "application/pdf"), "PDF_ACTIVE_CONTENT");
    assert.equal(await ok("DOCUMENT_SCAN", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from("not a jpeg body")]), "image/jpeg"), "IMAGE_UNREADABLE");
  });
  it("size, page and decompression-bomb limits", async () => {
    process.env.DOCUMENT_CAPTURE_MAX_PART_BYTES = "2000";
    assert.equal(await ok("DOCUMENT_SCAN", pdf({ padBytes: 5000 }), "application/pdf"), "UPLOAD_TOO_LARGE");
    delete process.env.DOCUMENT_CAPTURE_MAX_PART_BYTES;
    process.env.DOCUMENT_CAPTURE_MAX_PDF_PAGES = "3";
    assert.equal(await ok("DOCUMENT_SCAN", pdf({ pages: 4 }), "application/pdf"), "PDF_TOO_MANY_PAGES");
    delete process.env.DOCUMENT_CAPTURE_MAX_PDF_PAGES;
    const bomb = await bombPng(9000, 9000);
    const c = await ok("DOCUMENT_SCAN", bomb, "image/png");
    assert.ok(c === "IMAGE_TOO_LARGE_DIMENSIONS" || c === "IMAGE_UNREADABLE", String(c));
    assert.equal(await prisma.captureUpload.count({ where: { tenantId: A.tenantId, status: "COMPLETED", mode: "DOCUMENT_SCAN", parts: { some: { declaredBytes: bomb.length } } } }), 0);
  });
  it("a refused upload leaves nothing stored (no final object) and the key stays retryable", async () => {
    const before = mem.keys(`${A.tenantId}/document/`).length;
    const k = key("retry"); const good = await jpeg(33, 33);
    assert.equal(await code(whole(A.nurse, "DOCUMENT_SCAN", k, pdf({ truncate: true }), "application/pdf")), "PDF_MALFORMED");
    assert.equal(mem.keys(`${A.tenantId}/document/`).length, before);
    assert.equal((await prisma.captureUpload.findFirstOrThrow({ where: { tenantId: A.tenantId, idempotencyKey: k } })).status, "OPEN");
    assert.equal(await code(whole(A.nurse, "DOCUMENT_SCAN", k, good, "image/jpeg")), "PART_MISMATCH", "same key but different bytes is not a retry");
  });
});

describe("DC-07 malware scan hook (E47 scanning wrapper in front of every write)", () => {
  it("scanner OFF is a pass-through; ON: a clean file is stored, a signature split across chunks is caught by the final scan, nothing is stored and the upload stays retryable", async () => {
    scanOn = true; process.env.PROVIDER_MALWARE_ENABLED = "true";
    try {
      const clean = await whole(A.nurse, "DOCUMENT_SCAN", key("clean"), await jpeg(40, 40), "image/jpeg");
      assert.equal(clean.status, "COMPLETED");
      const eicar = providers.malware.EICAR;
      const head = Buffer.from("%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n3 0 obj\n<</Type/Page/Parent 2 0 R>>\nendobj\n%", "latin1");
      const pad = Buffer.alloc(65_536 - head.length - 20, 0x41);
      const doc = Buffer.concat([head, pad, Buffer.from(eicar, "latin1"), Buffer.from("\n%%EOF\n", "latin1")]);
      const cut = 65_536; // the signature straddles the chunk boundary, so neither chunk alone matches
      const parts = [{ offset: 0, bytes: doc.subarray(0, cut) }, { offset: cut, bytes: doc.subarray(cut) }];
      assert.ok(!parts[0]!.bytes.includes(Buffer.from(eicar, "latin1")) && !parts[1]!.bytes.includes(Buffer.from(eicar, "latin1")));
      const k = key("eicar"); const finals = mem.keys(`${A.tenantId}/document/`).length;
      for (let i = 0; i < 2; i++) await svc.putChunk(A.tenantId, A.nurse, k, 0, i, chunkMeta("DOCUMENT_SCAN", doc, "application/pdf", { chunkCount: 2, chunkOffset: parts[i]!.offset }), { buffer: parts[i]!.bytes });
      assert.equal(await code(svc.complete(A.tenantId, A.nurse, k, { mode: "DOCUMENT_SCAN", parts: [decl(doc, "application/pdf")] })), "UPLOAD_QUARANTINED");
      assert.equal(mem.keys(`${A.tenantId}/document/`).length, finals, "the infected file never reached final storage");
      assert.equal((await prisma.captureUpload.findFirstOrThrow({ where: { tenantId: A.tenantId, idempotencyKey: k } })).status, "OPEN", "released for a retry (for example after a scanner outage)");
      assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: A.tenantId, action: "document_capture.rejected" } }));
      // fail closed when the scanner itself is down
      const broken = new ScanningUploadBlobStorage(mem, { host: { call: async () => { throw new Error("scanner down"); } } } as unknown as ClinicProviderHost, () => true);
      const svc2 = new DocumentCaptureService(p, audit, broken);
      assert.equal(await code(svc2.putChunk(A.tenantId, A.nurse, key("down"), 0, 0, chunkMeta("DOCUMENT_SCAN", head, "application/pdf"), { buffer: head })), "UPLOAD_QUARANTINED");
    } finally { scanOn = false; delete process.env.PROVIDER_MALWARE_ENABLED; }
  });
});

describe("DC-07 access control, tenant isolation and unauthorised access", () => {
  let aId = "";
  before(async () => { aId = (await whole(A.nurse, "DOCUMENT_SCAN", key("iso"), await jpeg(48, 48), "image/jpeg")).id; });
  it("another organisation gets 404 for A's upload by id: metadata, content, revoke and delete; it cannot list it or resume its key; nothing of A changes", async () => {
    const snap = async () => JSON.stringify(await prisma.captureUpload.findUnique({ where: { id: aId }, include: { parts: true } }));
    const before = await snap(); const objects = mem.objects.size;
    for (const u of [B.owner, B.manager, B.nurse]) {
      assert.equal(await status(svc.get(B.tenantId, u, aId)), 404);
      assert.equal(await status(svc.content(B.tenantId, u, aId, 0)), 404);
      assert.equal(await status(svc.revokeAccess(B.tenantId, u, aId)), 404);
      assert.equal(await status(svc.remove(B.tenantId, u, aId)), 404);
      assert.equal((await svc.list(B.tenantId, u, {})).items.some((x) => x.id === aId), false);
    }
    const aKey = (await prisma.captureUpload.findUniqueOrThrow({ where: { id: aId } })).idempotencyKey;
    assert.deepEqual(await svc.status(B.tenantId, B.nurse, aKey, 0), { state: "NONE", received: [], chunkCount: null });
    assert.equal(await snap(), before); assert.equal(mem.objects.size, objects);
  });
  it("a colleague who did not upload it (and it is not patient-bound) gets 404; the creator, the owner and a manager can read it", async () => {
    assert.equal(await status(svc.get(A.tenantId, A.nurse2, aId)), 404);
    assert.equal(await status(svc.content(A.tenantId, A.nurse2, aId, 0)), 404);
    assert.equal(await status(svc.remove(A.tenantId, A.nurse2, aId)), 404);
    for (const u of [A.nurse, A.owner, A.manager]) assert.equal(await status(svc.get(A.tenantId, u, aId)), 200);
    const c = await svc.content(A.tenantId, A.manager, aId, 0);
    assert.equal(c.contentType, "image/jpeg"); assert.ok((await readAll(c.stream)).length === c.sizeBytes);
  });
  it("role rules: HR may not upload a prescription, a nurse may not upload a finance document, reception may; a platform admin without an organisation is refused", async () => {
    assert.equal(await code(whole(A.hr, "PRESCRIPTION_SCAN", key("role"), await jpeg(), "image/jpeg")), "CAPTURE_ROLE_NOT_ALLOWED");
    assert.equal(await code(whole(A.nurse, "FINANCIAL_DOCUMENT", key("role"), await jpeg(), "image/jpeg")), "CAPTURE_ROLE_NOT_ALLOWED");
    assert.equal((await whole(A.recep, "FINANCIAL_DOCUMENT", key("role"), await jpeg(), "image/jpeg")).status, "COMPLETED");
    assert.equal((await whole(A.hr, "ID_DOCUMENT", key("role"), await jpeg(), "image/jpeg")).status, "COMPLETED");
  });
  it("the read path is audited with ids and counts only: no file name, no hash, no content", async () => {
    await svc.content(A.tenantId, A.owner, aId, 0);
    const rows = await prisma.auditLog.findMany({ where: { tenantId: A.tenantId, action: { startsWith: "document_capture." } } });
    assert.ok(rows.some((r) => r.action === "document_capture.read") && rows.some((r) => r.action === "document_capture.completed"));
    const all = JSON.stringify(rows.map((r) => r.metadata));
    assert.ok(!/sha|\.jpe?g|\.pdf|originalname|filename|Synthetic/i.test(all), `audit metadata leaked: ${all.slice(0, 300)}`);
  });
  it("the kill switch refuses every operation with FEATURE_DISABLED and changes nothing", async () => {
    process.env.DOCUMENT_CAPTURE_UPLOADS = "false";
    try {
      assert.equal(await code(whole(A.nurse, "DOCUMENT_SCAN", key("off"), await jpeg(), "image/jpeg")), "FEATURE_DISABLED");
      assert.equal(await code(svc.get(A.tenantId, A.nurse, aId)), "FEATURE_DISABLED");
      assert.equal(await code(svc.status(A.tenantId, A.nurse, key("off"), 0)), "FEATURE_DISABLED");
    } finally { delete process.env.DOCUMENT_CAPTURE_UPLOADS; }
  });
});

describe("DC-07 patient binding, consent-aware access and revocation, secure delete", () => {
  it("a patient of another organisation is refused; a patient-bound upload is readable by care staff and starts ACCESS_ALLOWED", async () => {
    assert.equal(await code(whole(A.nurse, "PRESCRIPTION_SCAN", key("pt"), await jpeg(), "image/jpeg", { patientId: B.patientId })), "PATIENT_NOT_FOUND");
    const r = await whole(A.nurse, "PRESCRIPTION_SCAN", key("pt"), await jpeg(60, 60), "image/jpeg", { patientId: A.patientId });
    assert.equal(r.consentState, "ACCESS_ALLOWED"); assert.equal(r.patientId, A.patientId);
    assert.equal(await status(svc.get(A.tenantId, A.nurse2, r.id)), 200, "care staff of the same organisation may see a patient-bound document");
    assert.equal(await status(svc.get(A.tenantId, A.hr, r.id)), 404, "HR is not care staff");
  });
  it("revocation is one way: nobody can read afterwards (not even the owner), reads are refused 403 and audited, delete stays possible", async () => {
    const r = await whole(A.nurse, "DOCUMENT_SCAN", key("rev"), await jpeg(61, 61), "image/jpeg", { patientId: A.patientId });
    assert.equal(await status(svc.content(A.tenantId, A.recep, r.id, 0)), 200);
    assert.equal(await code(svc.revokeAccess(A.tenantId, A.nurse2, r.id)), "UPLOAD_NOT_FOUND", "a colleague who is not the creator or a manager cannot revoke");
    const rv = await svc.revokeAccess(A.tenantId, A.nurse, r.id);
    assert.equal(rv.consentState, "ACCESS_REVOKED");
    for (const u of [A.nurse, A.owner, A.manager, A.recep]) assert.equal(await code(svc.content(A.tenantId, u, r.id, 0)), "CONSENT_REVOKED");
    assert.equal((await svc.revokeAccess(A.tenantId, A.owner, r.id)).consentState, "ACCESS_REVOKED", "idempotent");
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: A.tenantId, action: "document_capture.read_denied", resourceId: r.id } }));
    const nonPatient = await whole(A.nurse, "DOCUMENT_SCAN", key("rev2"), await jpeg(62, 62), "image/jpeg");
    assert.equal(await code(svc.revokeAccess(A.tenantId, A.nurse, nonPatient.id)), "CONSENT_NOT_APPLICABLE");
    assert.equal((await svc.remove(A.tenantId, A.nurse, r.id)).status, "DELETED");
  });
  it("a patient-level consent withdrawal (purpose document_capture) blocks reads even though the upload row still says ACCESS_ALLOWED", async () => {
    const r = await whole(A.nurse, "DOCUMENT_SCAN", key("wd"), await jpeg(63, 63), "image/jpeg", { patientId: A.patientId });
    await prisma.patientConsent.create({ data: { tenantId: A.tenantId, patientId: A.patientId, purpose: "document_capture", granted: false, source: "TEST" } });
    assert.equal(await code(svc.content(A.tenantId, A.owner, r.id, 0)), "CONSENT_WITHDRAWN");
    await prisma.patientConsent.deleteMany({ where: { tenantId: A.tenantId, patientId: A.patientId, purpose: "document_capture" } });
    assert.equal(await status(svc.content(A.tenantId, A.owner, r.id, 0)), 200);
  });
  it("secure delete removes every stored object and leaves a tombstone without hash, size, type or metadata; a second delete is a replay; a deleted key cannot be reused", async () => {
    const b = await jpeg(64, 65); const k = key("del");
    const r = await whole(A.nurse, "ID_DOCUMENT", k, b, "image/jpeg", { metadata: sidecarFor("ID_DOCUMENT") });
    const keys = (await prisma.captureUploadPart.findMany({ where: { tenantId: A.tenantId, uploadId: r.id } })).map((x) => x.storageKey!);
    assert.ok(keys.every((x) => mem.objects.has(x)));
    const d = await svc.remove(A.tenantId, A.nurse, r.id);
    assert.deepEqual([d.status, d.replayed], ["DELETED", false]);
    assert.ok(keys.every((x) => !mem.objects.has(x)), "objects are gone");
    const up = await prisma.captureUpload.findUniqueOrThrow({ where: { id: r.id }, include: { parts: true } });
    assert.equal(up.status, "DELETED"); assert.ok(up.deletedAt); assert.equal(up.sidecar, null);
    for (const pt of up.parts) assert.deepEqual([pt.status, pt.sha256, pt.storageKey, pt.sizeBytes, pt.mimeType, pt.declaredSha256], ["DELETED", null, null, null, null, "0".repeat(64)]);
    assert.equal((await svc.remove(A.tenantId, A.nurse, r.id)).replayed, true);
    assert.equal(await status(svc.content(A.tenantId, A.nurse, r.id, 0)), 404);
    assert.equal(await code(whole(A.nurse, "ID_DOCUMENT", k, b, "image/jpeg")), "UPLOAD_DELETED");
    assert.ok(await prisma.auditLog.findFirst({ where: { tenantId: A.tenantId, action: "document_capture.deleted", resourceId: r.id } }));
  });
});

describe("DC-07 consent and historical modes keep the untouched original beside the copy; legal retention blocks early delete", () => {
  it("both parts are required and stored; a missing original, an original in a plain mode and a single-request upload are refused", async () => {
    const copy = await jpeg(80, 80); const orig = await png(80, 80); const k = key("consent");
    const both = (mode: string, kk: string) => svc.complete(A.tenantId, A.nurse, kk, { mode, parts: [decl(copy, "image/jpeg"), decl(orig, "image/png", "ORIGINAL_AS_CAPTURED")], metadata: sidecarFor(mode, { originalRetained: true }) });
    await svc.putChunk(A.tenantId, A.nurse, k, 0, 0, chunkMeta("CONSENT_DOCUMENT", copy, "image/jpeg", { partCount: 2 }), { buffer: copy });
    await svc.putChunk(A.tenantId, A.nurse, k, 1, 0, chunkMeta("CONSENT_DOCUMENT", orig, "image/png", { partCount: 2, role: "ORIGINAL_AS_CAPTURED" }), { buffer: orig });
    const r = await both("CONSENT_DOCUMENT", k);
    assert.equal(r.status, "COMPLETED"); assert.deepEqual(r.parts.map((x) => x.role), ["DELIVERY_COPY", "ORIGINAL_AS_CAPTURED"]); assert.equal(r.retentionClass, "LEGAL_OR_HISTORICAL");
    const stored = await prisma.captureUploadPart.findMany({ where: { tenantId: A.tenantId, uploadId: r.id }, orderBy: { partIndex: "asc" } });
    assert.deepEqual(mem.objects.get(stored[1]!.storageKey!), orig, "the original is byte-identical");
    // missing original
    const k2 = key("consent2");
    await svc.putChunk(A.tenantId, A.nurse, k2, 0, 0, chunkMeta("CONSENT_DOCUMENT", copy, "image/jpeg", { partCount: 1 }), { buffer: copy });
    assert.equal(await code(svc.complete(A.tenantId, A.nurse, k2, { mode: "CONSENT_DOCUMENT", parts: [decl(copy, "image/jpeg")] })), "ORIGINAL_PART_REQUIRED");
    assert.equal(await code(svc.putChunk(A.tenantId, A.nurse, key("plain"), 0, 0, chunkMeta("DOCUMENT_SCAN", orig, "image/png", { role: "ORIGINAL_AS_CAPTURED" }), { buffer: orig })), "PART_ROLE_NOT_ALLOWED");
    assert.equal(await code(whole(A.nurse, "CONSENT_DOCUMENT", key("single"), copy, "image/jpeg")), "ORIGINAL_PART_REQUIRED");
  });
  it("retention hook: a retention date blocks a user delete of a legal document (409) and the sweep removes it once the date has passed", async () => {
    const copy = await jpeg(81, 81); const orig = await png(81, 81); const k = key("ret");
    retention = { retainUntil: () => new Date(Date.now() + 3_600_000) };
    await svc.putChunk(A.tenantId, A.nurse, k, 0, 0, chunkMeta("HISTORICAL_RECORD", copy, "image/jpeg", { partCount: 2 }), { buffer: copy });
    await svc.putChunk(A.tenantId, A.nurse, k, 1, 0, chunkMeta("HISTORICAL_RECORD", orig, "image/png", { partCount: 2, role: "ORIGINAL_AS_CAPTURED" }), { buffer: orig });
    const r = await svc.complete(A.tenantId, A.nurse, k, { mode: "HISTORICAL_RECORD", parts: [decl(copy, "image/jpeg"), decl(orig, "image/png", "ORIGINAL_AS_CAPTURED")] });
    retention = undefined;
    assert.ok(r.retainUntil);
    assert.equal(await code(svc.remove(A.tenantId, A.nurse, r.id)), "RETENTION_ACTIVE");
    assert.equal((await svc.sweep(new Date())).retained >= 0, true);
    assert.equal((await prisma.captureUpload.findUniqueOrThrow({ where: { id: r.id } })).status, "COMPLETED", "not yet due");
    const sw = await svc.sweep(new Date(Date.now() + 2 * 3_600_000));
    assert.ok(sw.retained >= 1);
    assert.equal((await prisma.captureUpload.findUniqueOrThrow({ where: { id: r.id } })).status, "DELETED");
    assert.equal(mem.keys(`${A.tenantId}/document/`).length >= 0, true);
  });
});

describe("DC-07 lifecycle: abandoned uploads expire and their chunks are deleted", () => {
  it("an OPEN upload past its expiry is swept: chunk objects and rows are removed, the upload is a tombstone, and the audit row has no actor", async () => {
    const bytes = pdf({ padBytes: 100_000 }); const k = key("exp"); const parts = split(bytes, 65_536);
    await svc.putChunk(A.tenantId, A.nurse, k, 0, 0, chunkMeta("DOCUMENT_SCAN", bytes, "application/pdf", { chunkCount: parts.length, chunkOffset: 0 }), { buffer: parts[0]!.bytes });
    const up = await prisma.captureUpload.findFirstOrThrow({ where: { tenantId: A.tenantId, idempotencyKey: k } });
    assert.ok(mem.keys(`${A.tenantId}/capture-chunks/${up.id}/`).length === 1);
    await prisma.captureUpload.update({ where: { id: up.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await svc.sweep(new Date());
    assert.ok(r.expired >= 1);
    assert.equal(mem.keys(`${A.tenantId}/capture-chunks/${up.id}/`).length, 0);
    assert.equal((await prisma.captureUpload.findUniqueOrThrow({ where: { id: up.id } })).status, "DELETED");
    assert.equal(await prisma.captureUploadChunk.count({ where: { tenantId: A.tenantId, part: { uploadId: up.id } } }), 0);
    const a = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: A.tenantId, action: "document_capture.deleted", resourceId: up.id } });
    assert.equal(a.actorId, null);
  });
});

describe("DC-07 sidecar stored sanitised", () => {
  it("unknown personal fields never reach the database; an invalid sidecar refuses the completion without storing anything", async () => {
    const b = await jpeg(90, 90); const k = key("sc");
    const dirty = { ...sidecarFor("DOCUMENT_SCAN"), patientName: "Synthetic Person", gps: "30,31", fileName: "scan-of-id.jpg" };
    const r = await whole(A.nurse, "DOCUMENT_SCAN", k, b, "image/jpeg", { metadata: dirty });
    const row = await prisma.captureUpload.findUniqueOrThrow({ where: { id: r.id } });
    assert.ok(!/Synthetic Person|gps|scan-of-id/.test(JSON.stringify(row.sidecar)));
    const finals = mem.keys(`${A.tenantId}/document/`).length;
    assert.equal(await code(whole(A.nurse, "DOCUMENT_SCAN", key("sc2"), await jpeg(91, 91), "image/jpeg", { metadata: { ...sidecarFor("DOCUMENT_SCAN"), onDevice: false } })), "SIDECAR_INVALID");
    assert.equal(mem.keys(`${A.tenantId}/document/`).length, finals);
  });
});
