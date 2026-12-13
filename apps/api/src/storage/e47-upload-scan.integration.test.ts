import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { providers } from "@kiorly/engines";
import { ClinicProviderHost } from "../provider-host/provider-host.service";
import { createPrismaClient } from "../prisma/create-prisma-client";
import type { PrismaService } from "../prisma/prisma.service";
import { ScanningUploadBlobStorage } from "./scanning-upload-blob.storage";
import type { UploadBlobStorage } from "./upload-blob.storage";

/** E47 upload malware scan on real Postgres with the shared provider host. FIXTURE_TESTED only: the simulated fixture scanner, never a real one. */
const prisma = createPrismaClient();
const host = new ClinicProviderHost(prisma as unknown as PrismaService);
const org = `e47-${Date.now()}`;
const stored: string[] = [];
const inner: UploadBlobStorage = { put: async (_k, key) => { stored.push(key); }, assertExists: async () => undefined, getReadStream: async () => { throw new Error("n/a"); }, deleteObject: async () => undefined };
let on = false;
const storage = new ScanningUploadBlobStorage(inner, host, () => on);
const code = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return (e as { response?: { code?: string } }).response?.code ?? "ERR"; } };

describe("E47 upload malware scanning", () => {
  before(async () => { await prisma.$connect(); process.env.PROVIDER_MALWARE_ENABLED = "true"; });
  after(async () => { delete process.env.PROVIDER_MALWARE_ENABLED; await prisma.$disconnect(); });

  it("flag OFF: pure pass-through (even the EICAR test file is stored as before) and no provider audit row", async () => {
    on = false;
    await storage.put("patients", `${org}/p/off-eicar.txt`, Buffer.from(providers.malware.EICAR), "text/plain");
    assert.deepEqual(stored, [`${org}/p/off-eicar.txt`]);
    assert.equal(Number((await prisma.$queryRawUnsafe<{ n: bigint }[]>("select count(*) n from provider_audit where org_id = $1", org))[0].n), 0);
  });

  it("flag ON: a clean file is stored, the EICAR test file is refused 422 and never reaches storage, both are audited", async () => {
    on = true; stored.length = 0;
    const clean = await code(storage.put("patients", `${org}/p/clean.pdf`, Buffer.from("hello clean document"), "application/pdf"));
    const bad = await code(storage.put("patients", `${org}/p/eicar.txt`, Buffer.from(providers.malware.EICAR), "text/plain"));
    assert.equal(bad, "UPLOAD_QUARANTINED");
    assert.ok(!stored.includes(`${org}/p/eicar.txt`), "infected file must not be stored");
    assert.equal(clean, null);
    assert.ok(stored.includes(`${org}/p/clean.pdf`), "the fixture scanner reports CLEAN for an ordinary file");
    const rows = await prisma.$queryRawUnsafe<{ provenance: string; operation: string }[]>("select provenance, operation from provider_audit where org_id = $1", org);
    assert.ok(rows.length >= 2);
    assert.ok(rows.every((r) => r.provenance === "SIMULATED"), "fixture results are stamped SIMULATED");
  });

  it("flag ON: a scanner failure fails closed", async () => {
    on = true;
    const broken = new ScanningUploadBlobStorage(inner, { host: { call: async () => { throw new Error("scanner down"); } } } as unknown as ClinicProviderHost, () => true);
    stored.length = 0;
    assert.equal(await code(broken.put("patients", `${org}/p/x.pdf`, Buffer.from("x"), "application/pdf")), "UPLOAD_QUARANTINED");
    assert.deepEqual(stored, []);
  });
});
