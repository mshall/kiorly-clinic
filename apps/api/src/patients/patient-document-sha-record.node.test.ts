import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { sha256Hex } from "../free-forever/free-forever.service";
import { PatientsService } from "./patients.service";

function nodeSha256(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

describe("S02 patient-document SHA-256 recording (static wiring)", () => {
  const src = readFileSync(join(__dirname, "patients.service.ts"), "utf8");
  const start = src.indexOf("async attachDocument(");
  const end = src.indexOf("async getDocumentMeta(", start);
  const attachSrc = start >= 0 && end > start ? src.slice(start, end) : "";

  it("imports sha256Hex through the public free-forever service surface", () => {
    assert.match(src, /import \{ sha256Hex \} from "\.\.\/free-forever\/free-forever\.service";/);
  });

  it("computes sha256Hex(file.buffer) inside the attachDocument transaction, before the insert", () => {
    assert.ok(attachSrc.length > 0, "attachDocument method found");
    const txIndex = attachSrc.indexOf("$transaction(");
    const hashIndex = attachSrc.indexOf("const sha256 = sha256Hex(file.buffer);");
    const createIndex = attachSrc.indexOf("tx.patientDocument.create(");
    assert.ok(txIndex >= 0 && hashIndex >= 0 && createIndex >= 0, "wiring present");
    assert.ok(txIndex < hashIndex, "hash computed inside the transaction callback");
    assert.ok(hashIndex < createIndex, "hash computed before patientDocument.create");
  });

  it("persists sha256 in the patientDocument.create data", () => {
    const createSrc = attachSrc.slice(attachSrc.indexOf("tx.patientDocument.create("));
    assert.match(createSrc, /data:\s*\{[\s\S]*?\bsha256,\s*\n/);
  });

  it("only records the hash: no dedupe decision, refusal or changed post-insert behaviour", () => {
    assert.doesNotMatch(src, /findDuplicateDocument/);
    assert.doesNotMatch(src, /dedupeDecision/);
    // the only hash usages in attachDocument are the local computation and the create-data field
    const hashLines = attachSrc
      .split("\n")
      .filter((line) => /sha256/i.test(line))
      .map((line) => line.trim());
    assert.deepEqual(hashLines, ["const sha256 = sha256Hex(file.buffer);", "sha256,"]);
    // processing still enqueued after the successful insert
    assert.match(attachSrc, /void this\.documentProcessing\.enqueueProcessDocument\(tenantId, "PatientDocument", row\.id\);/);
  });
});

type CreateArgs = { data: Record<string, unknown> };

function makeService() {
  const created: Record<string, unknown>[] = [];
  const tx = {
    patientDocument: {
      create: async ({ data }: CreateArgs) => {
        created.push(data);
        return { ...data, createdAt: new Date("2026-01-01T00:00:00.000Z") };
      },
    },
    tenant: { update: async () => ({}) },
  };
  const prisma = {
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const uploads = { put: async () => undefined, deleteObject: async () => undefined };
  const documentProcessing = { enqueueProcessDocument: () => undefined };
  const svc = new PatientsService(prisma as never, uploads as never, {} as never, documentProcessing as never);
  // Bypass the unrelated patient authorization/DB lookup; this test targets the create payload only.
  (svc as unknown as { getById: () => Promise<unknown> }).getById = async () => ({});
  return { svc, created };
}

const user = { userId: "u1", tenantId: "t1", role: "ADMIN" } as never;

describe("S02 patient-document SHA-256 recording (attachDocument payload)", () => {
  it("records the SHA-256 of the uploaded bytes on the created document", async () => {
    const { svc, created } = makeService();
    const bytes = Buffer.from("%PDF-1.7\npatient document bytes\n", "utf8");
    await svc.attachDocument("t1", "p1", user, "Lab report", {
      buffer: bytes,
      originalname: "lab.pdf",
      mimetype: "application/pdf",
      size: bytes.length,
    });
    assert.equal(created.length, 1);
    assert.equal(created[0].sha256, nodeSha256(bytes));
    assert.equal(created[0].sha256, sha256Hex(bytes));
    assert.match(String(created[0].sha256), /^[0-9a-f]{64}$/);
    // existing fields untouched
    assert.equal(created[0].sizeBytes, bytes.length);
    assert.equal(created[0].originalSizeBytes, bytes.length);
    assert.equal(created[0].processingStatus, "NONE");
  });

  it("hashes raw bytes (binary-safe), not the file name or description", async () => {
    const { svc, created } = makeService();
    const binary = Buffer.from([0x00, 0xff, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x80]);
    await svc.attachDocument("t1", "p1", user, "Photo", {
      buffer: binary,
      originalname: "scan.png",
      mimetype: "image/png",
      size: binary.length,
    });
    await svc.attachDocument("t1", "p1", user, "Different description", {
      buffer: Buffer.concat([binary]),
      originalname: "renamed.png",
      mimetype: "image/png",
      size: binary.length,
    });
    assert.equal(created.length, 2);
    assert.equal(created[0].sha256, nodeSha256(binary));
    assert.equal(created[1].sha256, nodeSha256(binary), "same bytes hash the same regardless of metadata");
  });

  it("still accepts duplicate bytes (recording only, no dedupe refusal yet)", async () => {
    const { svc, created } = makeService();
    const bytes = Buffer.from("same content uploaded twice", "utf8");
    for (let i = 0; i < 2; i += 1) {
      await svc.attachDocument("t1", "p1", user, `Copy ${i}`, {
        buffer: bytes,
        originalname: `copy-${i}.pdf`,
        mimetype: "application/pdf",
        size: bytes.length,
      });
    }
    assert.equal(created.length, 2, "both uploads create documents; nothing is refused or skipped");
    assert.equal(created[0].sha256, created[1].sha256);
  });
});

describe("S02 sha256Hex sanity vectors", () => {
  it("matches the standard SHA-256 of known inputs", () => {
    assert.equal(sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(sha256Hex(Buffer.from("abc", "utf8")), nodeSha256("abc"));
    assert.equal(sha256Hex(Buffer.from([0, 1, 2, 255])), nodeSha256(Buffer.from([0, 1, 2, 255])));
  });
});
