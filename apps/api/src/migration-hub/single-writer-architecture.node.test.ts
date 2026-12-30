/**
 * Q-332 architecture guard (Hub `_docs/HANDOVER_MH_PARENT.md`, "Guards to add"): when `migration.hub.delegate` is ON,
 * Clinic never calls `mhMigrationJob.create` (or any other Mh* job-domain write) from the delegated create path.
 *
 * Covers the 16 Clinic `Mh*` write sites inventoried in
 * `_docs/service-separation/phase2-p4-g08-clinic-single-writer-gap-2026-12-22.md` §2:
 *  - the inventory is pinned: a new Prisma `Mh*` write anywhere under `src/` fails this test until reviewed here;
 *  - sites #1-#3 (createJob) sit after the delegate branch, which returns first and writes no job-domain row;
 *  - the delegate path (`createJobViaHub`) writes no `.prisma.mh*` row at all: it calls the Hub idempotently and
 *    stores only the Hub job id through the injected ref store; the sole Clinic writes are the ref-store
 *    `mhHubJobRef.create/update` (durable mapping) and the ADR-025 audit helper;
 *  - the durable `PrismaHubJobRefStore` lives OUTSIDE `hub-client/` (which stays Prisma-free) and is the ONLY file
 *    besides `migration-hub.service.ts` allowed to write an Mh* table, and only `mhHubJobRef` — never a job-domain model;
 *  - the Nest module wires `PrismaHubJobRefStore` for `MIGRATION_HUB_JOB_REF_STORE` (the null placeholder is gone), and
 *    the legacy write sites #4-#16 stay pinned for the following rows.
 * The runtime proof is `migration-hub-delegate.node.test.ts`, `migration-hub-delegate-prisma-store.node.test.ts` and
 * `hub-client/hub-job-client.node.test.ts`.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

const SRC = join(__dirname, "..");
const SERVICE = join(__dirname, "migration-hub.service.ts");
const PRISMA_REF_STORE = join(__dirname, "hub-job-ref.prisma-store.ts");
const MODULE = join(__dirname, "migration-hub.module.ts");
const WRITE_RE = /\.prisma\.(mh[A-Z]\w*)\.(create|update|upsert|delete|createMany|updateMany|deleteMany)\(/g;

/** The 16 legacy sites (G08 gap list §2), by model.op → count. */
const LEGACY_SITES: Record<string, number> = {
  "mhMigrationJob.create": 1,
  "mhMigrationJob.update": 7,
  "mhStageEvent.create": 2,
  "mhJobLink.create": 2,
  "mhAuthorization.create": 1,
  "mhReconciliationReport.create": 1,
  "mhReconciliationReport.update": 1,
  "mhAuditEvent.create": 1,
};

/** The only Mh* writes allowed outside the service: the durable ref store's mapping operations. */
const PRISMA_REF_SITES: Record<string, number> = {
  "mhHubJobRef.create": 1,
  "mhHubJobRef.update": 2,
  // IR finding 4: the bounded stale-PENDING reaper marks orphaned PENDING refs REJECTED (updateMany; status PENDING guard; no other model).
  "mhHubJobRef.updateMany": 1,
};

/** Legacy write-bearing method → the sites it holds (gap list rows). */
const SITE_METHODS: Record<string, string[]> = {
  createJob: ["mhMigrationJob.create", "mhStageEvent.create", "mhJobLink.create"],
  transitionStage: ["mhMigrationJob.update", "mhStageEvent.create"],
  attestAuthorization: ["mhAuthorization.create", "mhMigrationJob.update"],
  linkImportJob: ["mhJobLink.create", "mhMigrationJob.update"],
  reconciliationReport: ["mhReconciliationReport.create", "mhMigrationJob.update"],
  verifyReconciliation: ["mhReconciliationReport.update", "mhMigrationJob.update"],
  recordValidationEvidence: ["mhMigrationJob.update"],
  recordProviderAcceptance: ["mhMigrationJob.update"],
  audit: ["mhAuditEvent.create"],
};

const JOB_DOMAIN = ["mhMigrationJob", "mhStageEvent", "mhJobLink", "mhAuthorization", "mhReconciliationReport"];

function listTs(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) {
      if (n !== "node_modules") listTs(f, out);
    } else if (n.endsWith(".ts") && !n.endsWith(".d.ts") && !/\.(node|integration)\.test\.ts$/.test(n) && !n.endsWith(".spec.ts")) {
      out.push(f);
    }
  }
  return out;
}

/** Body of a class method `name(` (async or not, private or not), brace-matched. */
function methodBody(src: string, name: string): string {
  const re = new RegExp(`\\n  (?:private |public )?(?:async )?${name}\\(`);
  const m = re.exec(src);
  assert.ok(m, `method ${name} not found`);
  // The parameter list may contain object-type braces, which all close before the first `)` after the parameter list.
  let i = src.indexOf("{", src.indexOf(")", m.index + m[0].length));
  let depth = 0;
  const start = i;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error(`unbalanced ${name}`);
}

function sitesIn(text: string): string[] {
  return [...text.matchAll(WRITE_RE)].map((m) => `${m[1]}.${m[2]}`);
}

/** Any Mh* Prisma write in arbitrary TS text (used for the off-service scan). */
function anyMhWrites(text: string): string[] {
  return [...text.matchAll(/\.(mh[A-Z]\w*)\.(create|update|upsert|delete|createMany|updateMany|deleteMany)\(/g)].map(
    (m) => `${m[1]}.${m[2]}`,
  );
}

/** Drop comments so a doc comment mentioning a module or URL does not trip the guards below. */
function codeOnly(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("Q-332 single-writer architecture: migration.hub.delegate ON ⇒ no Clinic mhMigrationJob.create", () => {
  const service = readFileSync(SERVICE, "utf8");

  it("the 16 legacy Mh* write sites are pinned (a new Prisma Mh* write fails this test until reviewed)", () => {
    const counts: Record<string, number> = {};
    for (const s of sitesIn(service)) counts[s] = (counts[s] ?? 0) + 1;
    assert.deepEqual(counts, LEGACY_SITES);
    assert.equal(
      Object.values(counts).reduce((a, b) => a + b, 0),
      16,
    );
  });

  it("only the Prisma ref-store file writes MhHubJobRef; no other file outside the service writes any Mh* table", () => {
    const offenders: string[] = [];
    for (const f of listTs(SRC)) {
      if (f === SERVICE || f === PRISMA_REF_STORE) continue;
      const sites = anyMhWrites(readFileSync(f, "utf8"));
      if (sites.length) offenders.push(`${relative(SRC, f)}: ${sites.join(", ")}`);
    }
    assert.deepEqual(offenders, [], "only the service and the dedicated Prisma ref store may write Mh* tables");

    assert.ok(existsSync(PRISMA_REF_STORE), "hub-job-ref.prisma-store.ts exists outside hub-client/");
    const refText = readFileSync(PRISMA_REF_STORE, "utf8");
    const refSites = anyMhWrites(refText);
    const counts: Record<string, number> = {};
    for (const s of refSites) counts[s] = (counts[s] ?? 0) + 1;
    assert.deepEqual(counts, PRISMA_REF_SITES, "the Prisma ref store performs only the approved mhHubJobRef writes");
    for (const s of refSites) {
      const model = s.split(".")[0]!;
      assert.equal(model, "mhHubJobRef");
      assert.ok(!JOB_DOMAIN.includes(model), `the Prisma ref store must never write job-domain model ${model}`);
    }
    assert.doesNotMatch(codeOnly(refText), /\$executeRaw|\$queryRaw|\$executeRawUnsafe|\$queryRawUnsafe/, "no raw SQL writes");
    assert.doesNotMatch(codeOnly(refText), /https?:\/\//i, "no hardcoded URL");
    assert.doesNotMatch(codeOnly(refText), /fixture-token|Bearer\s+[A-Za-z0-9._-]{8,}/, "no credential");
  });

  it("every legacy site lives in its inventoried method", () => {
    for (const [method, expected] of Object.entries(SITE_METHODS)) {
      const found = sitesIn(methodBody(service, method));
      assert.deepEqual([...new Set(found)].sort(), [...new Set(expected)].sort(), method);
    }
  });

  it("createJob: the delegate branch returns before site #1 (mhMigrationJob.create)", () => {
    const body = methodBody(service, "createJob");
    const delegateCheck = body.indexOf("this.delegateOn(");
    const delegateReturn = body.indexOf("return this.createJobViaHub(");
    const firstJobWrite = body.indexOf("this.prisma.mhMigrationJob.create(");
    assert.ok(delegateCheck > -1, "createJob consults migration.hub.delegate");
    assert.ok(delegateReturn > delegateCheck, "createJob returns the Hub path when delegate is ON");
    assert.ok(firstJobWrite > delegateReturn, "site #1 is reachable only after the delegate branch");
  });

  it("the delegate path writes no Prisma Mh* row, uses the idempotent Hub create, and stores only the Hub id", () => {
    const viaHub = methodBody(service, "createJobViaHub");
    assert.deepEqual(sitesIn(viaHub), [], "createJobViaHub must contain no .prisma.mh*.create/update/... write");
    for (const s of sitesIn(viaHub)) {
      assert.ok(!JOB_DOMAIN.includes(s.split(".")[0]!), `delegate path must not write ${s}`);
    }
    assert.match(viaHub, /createHubJobIdempotent\(/, "the delegate path uses the create-once Hub call (re-read by key on timeout)");
    assert.match(viaHub, /clinicJobId/, "the Clinic job id is the stable idempotency key");
    assert.match(viaHub, /hubJobRefs|refStore/, "the delegate path stores the Hub job id through the ref store seam");
    assert.match(viaHub, /MIGRATION_HUB_NOT_CONFIGURED/, "flag ON without Hub config fails closed");
    assert.match(viaHub, /MIGRATION_HUB_JOB_REF_STORE_NOT_CONFIGURED/, "flag ON without a link store fails closed");
    assert.doesNotMatch(
      viaHub,
      /this\.(?:transitionStage|attestAuthorization|linkImportJob|reconciliationReport|verifyReconciliation|recordValidationEvidence|recordProviderAcceptance)\(/,
      "the delegate create path must not call the other write-bearing legacy methods",
    );
  });

  it("the Hub client and the Prisma-free ref-store seam (hub-client/) never touch Prisma; the Prisma store lives outside it", () => {
    const dir = join(__dirname, "hub-client");
    const files = listTs(dir);
    assert.ok(files.length >= 2, "hub-client module and ref-store seam exist");
    assert.ok(
      files.every((f) => !f.includes("prisma-store")),
      "the Prisma implementation is outside hub-client/ so hub-client/ stays Prisma-free",
    );
    for (const f of files) {
      const code = codeOnly(readFileSync(f, "utf8"));
      const rel = relative(SRC, f);
      assert.doesNotMatch(code, /PrismaService|@prisma\/client|\.prisma\./, `${rel} must not touch Prisma`);
      assert.doesNotMatch(code, /https?:\/\//i, `${rel} must not hardcode a Hub URL (config comes from env)`);
      assert.doesNotMatch(code, /fixture-token|Bearer\s+[A-Za-z0-9._-]{8,}/, `${rel} must not carry a credential`);
    }
  });

  it("the Nest module wires the durable PrismaHubJobRefStore (null placeholder gone) and keeps the Hub client env-driven", () => {
    const mod = codeOnly(readFileSync(MODULE, "utf8"));
    assert.match(mod, /import \{ PrismaHubJobRefStore \} from "\.\/hub-job-ref\.prisma-store";/);
    assert.match(mod, /import \{ PrismaService \} from "\.\.\/prisma\/prisma\.service";/);
    assert.match(mod, /createMigrationHubJobClientFromEnv/, "the Hub client provider stays env-driven");
    assert.match(mod, /provide:\s*MIGRATION_HUB_JOB_REF_STORE/, "the ref-store token is still provided");
    assert.match(mod, /new PrismaHubJobRefStore\(prisma\)/, "the factory returns the durable Prisma store");
    assert.match(mod, /inject:\s*\[PrismaService\]/, "PrismaService is injected into the ref-store factory");
    assert.doesNotMatch(mod, /useValue:\s*null/, "the null ref-store placeholder must be gone");
    const prismaModule = readFileSync(join(__dirname, "..", "prisma", "prisma.module.ts"), "utf8");
    assert.match(prismaModule, /@Global\(\)/, "PrismaModule is @Global(), so PrismaService is injectable without importing it");
  });

  it("the flag key is a module constant (catalogue entry pending the coordinator's flag-default answer)", () => {
    const constants = readFileSync(join(__dirname, "migration-hub.constants.ts"), "utf8");
    assert.match(constants, /export const MIGRATION_HUB_DELEGATE_FLAG\s*=\s*"migration\.hub\.delegate"\s*as const;/);
    assert.match(service, /MIGRATION_HUB_DELEGATE_FLAG/, "the service consults the module constant");
    assert.doesNotMatch(codeOnly(service), /"migration\.hub\.delegate"/, "the service must not inline the flag key");
  });
});
