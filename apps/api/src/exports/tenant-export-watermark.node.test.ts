/**
 * D-55 — synthetic export artifact watermark (S22-R025 / S22-R021 residual), without a database.
 *
 * Every READY tenant export artifact produced by `TenantExportService.runJob` starts with one deterministic
 * comment line:
 *   # KORLY-EXPORT-WATERMARK tenant=<tenantId> job=<jobId> generatedAt=<ISO-8601 UTC>
 * followed by a blank line and the unchanged CSV bundle (`# patients.csv` / `# encounters.csv` /
 * `# invoices.csv` sections, byte-identical to the pre-watermark artifact). The line carries no secret.
 */
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { SubscriptionStatus } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import type { PrismaService } from "../prisma/prisma.service";
import {
  buildTenantExportArtifact,
  exportWatermark,
  TenantExportService,
  toCsv,
} from "./tenant-export.service";

type Row = Record<string, any>;

/** Same minimal Prisma double as tenant-export-integrity.node.test.ts: `where` equality/null/`in`, `orderBy id`, `cursor`/`skip`/`take`, `select`. */
function matches(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    const value = row[key];
    if (cond === null) {
      if (value !== null && value !== undefined) return false;
      continue;
    }
    if (cond && typeof cond === "object" && Array.isArray((cond as { in?: unknown[] }).in)) {
      if (!(cond as { in: unknown[] }).in.includes(value)) return false;
      continue;
    }
    if (value !== cond) return false;
  }
  return true;
}

function page(all: Row[], args: Row): Row[] {
  let rows = all
    .filter((r) => matches(r, args.where))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (args.cursor?.id) {
    const idx = rows.findIndex((r) => r.id === args.cursor.id);
    if (idx === -1) return [];
    rows = rows.slice(idx + (args.skip ?? 0));
  }
  rows = rows.slice(0, args.take);
  if (!args.select) return rows;
  const keys = Object.keys(args.select).filter((k) => args.select[k]);
  return rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]])));
}

class FakePrisma {
  patients: Row[] = [];
  encounters: Row[] = [];
  invoices: Row[] = [];
  jobs: Row[] = [];
  audits: Row[] = [];
  subscriptions = new Map<string, Row>();
  private seq = 0;

  subscription = {
    findUnique: async ({ where }: Row) => this.subscriptions.get(where.tenantId) ?? null,
  };

  auditLog = {
    create: async ({ data }: Row) => {
      this.audits.push(data);
      return data;
    },
  };

  tenantExportJob = {
    create: async ({ data }: Row) => {
      const job = { id: `job-${++this.seq}`, createdAt: new Date(), ...data };
      this.jobs.push(job);
      return job;
    },
    findUniqueOrThrow: async ({ where }: Row) => {
      const job = this.jobs.find((j) => j.id === where.id);
      if (!job) throw new Error("job not found");
      return job;
    },
    update: async ({ where, data }: Row) => {
      const job = this.jobs.find((j) => j.id === where.id);
      if (!job) throw new Error("job not found");
      Object.assign(job, data);
      return job;
    },
  };

  patient = {
    findMany: async (args: Row) => page(this.patients, args),
    findFirst: async ({ where }: Row) => this.patients.find((r) => matches(r, where)) ?? null,
  };

  encounter = {
    findMany: async (args: Row) => page(this.encounters, args),
  };

  invoice = {
    findMany: async (args: Row) => page(this.invoices, args),
  };
}

const asPrisma = (fake: FakePrisma) => fake as unknown as PrismaService;

function ownerOf(tenantId: string, userId = "user-owner"): JwtUser {
  return {
    userId,
    tenantId,
    email: "owner@example.test",
    role: "GROUP_ADMIN",
    isTenantOwner: true,
  } as unknown as JwtUser;
}

const WATERMARK_PREFIX = "# KORLY-EXPORT-WATERMARK";
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe("D-55 export artifact watermark helper", () => {
  it("exportWatermark is deterministic, single-line, and carries tenant + job + ISO generatedAt", () => {
    const input = { tenantId: "tenant-a", jobId: "job-42", generatedAt: new Date("2026-03-04T05:06:07.000Z") };
    const line = exportWatermark(input);
    assert.equal(line, `${WATERMARK_PREFIX} tenant=tenant-a job=job-42 generatedAt=2026-03-04T05:06:07.000Z`);
    assert.equal(
      exportWatermark({ tenantId: "tenant-a", jobId: "job-42", generatedAt: new Date("2026-03-04T05:06:07.000Z") }),
      line,
      "same input produces the same line",
    );
    assert.ok(!line.includes("\n") && !line.includes("\r"), "the watermark stays on one line");
    assert.ok(line.startsWith("# "), "the line is a comment, like the existing # patients.csv headers");
    assert.notEqual(exportWatermark({ ...input, tenantId: "tenant-b" }), line, "tenantId is part of the line");
    assert.notEqual(exportWatermark({ ...input, jobId: "job-43" }), line, "jobId is part of the line");
    assert.notEqual(exportWatermark({ ...input, generatedAt: new Date("2026-03-04T05:06:08.000Z") }), line, "generatedAt is part of the line");
  });

  it("flattens CR/LF in identifiers so a crafted tenant or job id can never inject a line or CSV section", () => {
    const line = exportWatermark({
      tenantId: "tenant-a\nextra=1",
      jobId: "job-42\r\n# patients.csv",
      generatedAt: new Date("2026-03-04T05:06:07.000Z"),
    });
    assert.equal(line.split("\n").length, 1);
    assert.equal(line, `${WATERMARK_PREFIX} tenant=tenant-a extra=1 job=job-42 # patients.csv generatedAt=2026-03-04T05:06:07.000Z`);
  });

  it("buildTenantExportArtifact puts the line first and leaves the CSV sections byte-identical", () => {
    const parts = ["# patients.csv\nid\np1\n", "# encounters.csv\nid\n", "# invoices.csv\nid\n"];
    const snapshot = [...parts];
    const built = buildTenantExportArtifact("# WATERMARK", parts);
    assert.equal(built, "# WATERMARK\n\n" + parts.join("\n\n"));
    assert.equal(built.slice("# WATERMARK\n\n".length), parts.join("\n\n"), "sections after the watermark are unchanged");
    assert.deepEqual(parts, snapshot, "the parts array is not mutated");
  });
});

describe("D-55 READY tenant export artifact starts with the watermark", () => {
  const tenantId = "tenant-watermark-w365";
  const at = new Date("2026-03-04T05:06:07.000Z");
  const fake = new FakePrisma();
  const svc = new TenantExportService(asPrisma(fake));
  const artifactPaths: string[] = [];
  let tenantJobId = "";

  // The artifact exactly as the pre-watermark code built it: the CSV sections for the same selected rows.
  const expectedPatients = [
    { id: "pat-001", mrn: "MRN-001", firstNameEn: "Nour", lastNameEn: "Hassan", phone: "+201000000001", createdAt: at },
    { id: "pat-002", mrn: "MRN-002", firstNameEn: "Omar", lastNameEn: "Saleh", phone: "+201000000002", createdAt: at },
  ];
  const expectedEncounters = [{ id: "enc-001", patientId: "pat-001", status: "FINALIZED", finalizedAt: at, createdAt: at }];
  const expectedInvoices = [
    {
      id: "inv-001",
      invoiceNumber: "INV-001",
      patientId: "pat-001",
      patientName: "Nour Hassan",
      currency: "EGP",
      createdAt: at.toISOString(),
    },
  ];
  const preWatermarkBundle = [
    "# patients.csv\n" + toCsv(expectedPatients as unknown as Record<string, unknown>[]),
    "# encounters.csv\n" + toCsv(expectedEncounters as unknown as Record<string, unknown>[]),
    "# invoices.csv\n" + toCsv(expectedInvoices as unknown as Record<string, unknown>[]),
  ].join("\n\n");

  it("seeds the in-memory tables", () => {
    fake.subscriptions.set(tenantId, { status: SubscriptionStatus.ACTIVE });
    for (const p of expectedPatients) fake.patients.push({ ...p, tenantId, deletedAt: null });
    for (const e of expectedEncounters) fake.encounters.push({ ...e, tenantId });
    for (const i of expectedInvoices) fake.invoices.push({ ...i, tenantId, createdAt: at });
  });

  it("READY artifact starts with one watermark line carrying tenantId + jobId + ISO generatedAt, then the unchanged CSV bundle", async () => {
    const result = await svc.requestTenantExport(tenantId, ownerOf(tenantId));
    assert.equal(result.status, "READY");
    assert.deepEqual(result.rowCounts, { patients: 2, encounters: 1, invoices: 1 });
    tenantJobId = result.id;
    const job = fake.jobs.find((j) => j.id === result.id)!;
    artifactPaths.push(job.artifactPath as string);
    const artifact = await readFile(job.artifactPath as string, "utf8");

    // (a) The very first line is the watermark, with the real tenant + job identifiers and a real timestamp.
    const lines = artifact.split("\n");
    const watermarkLine = lines[0]!;
    const prefix = `${WATERMARK_PREFIX} tenant=${tenantId} job=${result.id} generatedAt=`;
    assert.ok(watermarkLine.startsWith(prefix), `artifact must start with the watermark line, got: ${watermarkLine}`);
    const generatedAtIso = watermarkLine.slice(prefix.length);
    assert.match(generatedAtIso, ISO_UTC, "generatedAt is an ISO-8601 UTC timestamp");
    const generatedAt = new Date(generatedAtIso);
    assert.equal(generatedAt.toISOString(), generatedAtIso, "generatedAt round-trips as a valid Date");
    assert.ok(generatedAt.getTime() >= (job.createdAt as Date).getTime() - 1000, "generatedAt is not before the job was created");
    assert.ok(generatedAt.getTime() <= Date.now() + 1000, "generatedAt is not in the future");
    assert.equal(lines[1], "", "the watermark line is followed by one blank separator line");
    assert.equal(lines.filter((l) => l.startsWith(WATERMARK_PREFIX)).length, 1, "exactly one watermark line");
    assert.equal(artifact.split(WATERMARK_PREFIX).length - 1, 1, "watermark text appears only once in the artifact");

    // (b) Everything after the watermark is byte-identical to the pre-watermark bundle.
    const separator = "\n\n";
    assert.equal(artifact, `${watermarkLine}${separator}${preWatermarkBundle}`, "artifact = watermark + blank line + the exact old bundle");
    assert.equal(artifact.slice(watermarkLine.length + separator.length), preWatermarkBundle, "CSV sections are unchanged after the watermark");

    // The CSV sections still parse: same comment headers, same column headers, same rows, in the same order.
    // (Each section body already ends with a newline, so the next `# <file>.csv` header follows the `\n\n` join.)
    const sections = artifact.slice(watermarkLine.length + separator.length).split(/\n\n+(?=# )/);
    assert.equal(sections.length, 3, "still exactly three CSV sections");
    assert.ok(sections[0]!.startsWith("# patients.csv\n"));
    assert.ok(sections[1]!.startsWith("# encounters.csv\n"));
    assert.ok(sections[2]!.startsWith("# invoices.csv\n"));
    const parseSection = (section: string) =>
      section
        .replace(/^#[^\n]*\n/, "")
        .trimEnd()
        .split("\n")
        .map((l) => l.split(","));
    const patients = parseSection(sections[0]!);
    assert.deepEqual(patients[0], ["id", "mrn", "firstNameEn", "lastNameEn", "phone", "createdAt"]);
    assert.deepEqual(patients.slice(1).map((r) => r[0]), ["pat-001", "pat-002"], "patient rows still parse with the same ids");
    assert.equal(patients.length - 1, 2, "both patients are present");
    const encounters = parseSection(sections[1]!);
    assert.deepEqual(encounters[0], ["id", "patientId", "status", "finalizedAt", "createdAt"]);
    assert.deepEqual(encounters.slice(1).map((r) => r[0]), ["enc-001"]);
    const invoices = parseSection(sections[2]!);
    assert.deepEqual(invoices[0], ["id", "invoiceNumber", "patientId", "patientName", "currency", "createdAt"]);
    assert.deepEqual(invoices.slice(1).map((r) => r[0]), ["inv-001"]);
    assert.ok(!sections.some((s) => s.includes(WATERMARK_PREFIX)), "the watermark never leaks into a CSV section");
    assert.ok(!sections.some((s) => s.includes("tenant=")), "no watermark key=value text inside the sections");
    const downloadToken = (result as { downloadToken?: string }).downloadToken;
    assert.equal(typeof downloadToken, "string");
    assert.ok(!artifact.includes(downloadToken!), "the download token is never written into the artifact");
  });

  it("patient-scope export artifact is watermarked too, with the same tenant and its own job id", async () => {
    const result = await svc.requestPatientExport(tenantId, ownerOf(tenantId), "pat-001");
    assert.equal(result.status, "READY");
    assert.deepEqual(result.rowCounts, { patients: 1, encounters: 1, invoices: 1 });
    assert.notEqual(result.id, tenantJobId);
    const job = fake.jobs.find((j) => j.id === result.id)!;
    artifactPaths.push(job.artifactPath as string);
    const artifact = await readFile(job.artifactPath as string, "utf8");
    const first = artifact.split("\n")[0]!;
    assert.ok(first.startsWith(`${WATERMARK_PREFIX} tenant=${tenantId} job=${result.id} generatedAt=`));
    assert.match(first.slice(first.indexOf("generatedAt=") + "generatedAt=".length), ISO_UTC);
    assert.ok(!artifact.includes("pat-002"), "patient scope still excludes other patients");
    assert.ok(artifact.includes("# patients.csv\n") && artifact.includes("# encounters.csv\n") && artifact.includes("# invoices.csv\n"));
  });

  after(async () => {
    for (const p of artifactPaths) await rm(join(p, ".."), { recursive: true, force: true });
  });
});
