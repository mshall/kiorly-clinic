/* G01 regional-portability lane, two prohibition guards (synthetic data, no cloud access, no Huawei, no production):
   1. Protected records never move to another deployment cell (cross-market failover) without a recorded, scoped, unexpired authorization.
   2. Repo tooling never creates live resources for a cell that is not deployed (plan-only regional cells), in particular no Huawei apply path.
   Evidence: FIXTURE_TESTED. It proves the guard and the absence of a failover or non-AWS apply path in this repo; it does not claim any live failover drill. */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { evaluateCellFailover, scanForCellReassignment, type CellFailoverAuthorization } from "./cell-failover-guard";
import { loadDataCellsRegistry } from "./data-cells";

const root = join(__dirname, "..", "..", "..", "..");
const reg = loadDataCellsRegistry();
const NOW = new Date("2026-12-26T10:00:00Z");
const auth = (over: Partial<CellFailoverAuthorization> = {}): CellFailoverAuthorization => ({
  decisionId: "SYNTH-DECISION-1", approvedBy: "synthetic-approver", legalBasisRef: "SYNTH-LEGAL-REF-1",
  fromCell: "frankfurt", toCell: "uae", approvedAtUtc: "2026-12-26T09:00:00Z", expiresAtUtc: "2026-12-26T21:00:00Z", ...over,
});
const req = (over: object = {}) => ({ fromCell: "frankfurt", toCell: "uae", recordClass: "PROTECTED" as const, now: NOW, ...over });

describe("protected records never fail over across cells without authorization", () => {
  it("every ordered pair of distinct registry cells is denied for protected records with no authorization", () => {
    const cells = Object.keys(reg.cells);
    assert.ok(cells.length >= 3);
    for (const a of cells) for (const b of cells) {
      if (a === b) continue;
      const r = evaluateCellFailover({ fromCell: a, toCell: b, recordClass: "PROTECTED", now: NOW }, reg);
      assert.equal(r.allowed, false, `${a} -> ${b}`);
      assert.match(r.reason, /authoriz/i);
    }
  });

  it("the Egypt production cell never fails over to the in-country cell or to another market cell by default", () => {
    const home = reg.egyptProduction.hostCell;
    for (const to of Object.keys(reg.cells).filter((c) => c !== home)) assert.equal(evaluateCellFailover({ fromCell: home, toCell: to, recordClass: "PROTECTED", now: NOW }, reg).allowed, false, to);
  });

  it("a valid, scoped, unexpired authorization allows exactly that pair", () => {
    assert.equal(evaluateCellFailover(req({ authorization: auth() }), reg).allowed, true);
  });

  it("an authorization for another pair, in the wrong direction, expired, not yet valid, or missing fields is refused", () => {
    const bad: Array<[string, Partial<CellFailoverAuthorization>]> = [
      ["other target cell", { toCell: "cairo" }],
      ["reverse direction", { fromCell: "uae", toCell: "frankfurt" }],
      ["expired", { expiresAtUtc: "2026-12-26T09:59:59Z" }],
      ["not yet valid", { approvedAtUtc: "2026-12-26T10:00:01Z", expiresAtUtc: "2026-12-26T21:00:00Z" }],
      ["no approver", { approvedBy: "" }],
      ["no decision id", { decisionId: " " }],
      ["no legal basis", { legalBasisRef: "" }],
      ["unparseable expiry", { expiresAtUtc: "tomorrow" }],
      ["expiry before approval", { approvedAtUtc: "2026-12-26T09:00:00Z", expiresAtUtc: "2026-12-26T08:00:00Z" }],
    ];
    for (const [label, over] of bad) assert.equal(evaluateCellFailover(req({ authorization: auth(over) }), reg).allowed, false, label);
  });

  it("unknown cells are denied, a no-op (same cell) is not a failover, and non-protected assets are not blocked by this guard", () => {
    assert.equal(evaluateCellFailover(req({ toCell: "nowhere" }), reg).allowed, false);
    assert.equal(evaluateCellFailover(req({ fromCell: "nowhere" }), reg).allowed, false);
    assert.equal(evaluateCellFailover(req({ toCell: "frankfurt" }), reg).allowed, true);
    assert.equal(evaluateCellFailover(req({ recordClass: "NON_PROTECTED" }), reg).allowed, true);
  });

  it("negative control: a naive guard that only checks the cell ids would allow the failover (this suite would catch it)", () => {
    const naive = (r: ReturnType<typeof req>) => r.fromCell !== r.toCell;
    assert.equal(naive(req()), true);
    assert.equal(evaluateCellFailover(req(), reg).allowed, false);
  });

  it("registry shape: every data store of a cell lives in that cell's own region, and no failover or replica target is declared", () => {
    for (const [id, cell] of Object.entries(reg.cells)) {
      const region = cell.region ?? cell.awsRegion;
      for (const [name, s] of Object.entries(cell.dataStores)) assert.equal(s.region, region, `${id}.${name} must stay in ${region}`);
    }
    assert.doesNotMatch(readFileSync(join(root, "platform", "data-cells.json"), "utf8"), /failover|replicaRegion|replicateTo|drRegion|standbyCell/i);
  });

  it("no application code re-assigns a tenant's deployment cell after creation (the only runtime failover path)", () => {
    const hits: string[] = [];
    for (const f of walk(join(root, "apps", "api", "src"), (p) => p.endsWith(".ts") && !/\.(node|integration)\.test\.ts$|\/(th|hv)-test-kit\.ts$/.test(p))) {
      const src = readFileSync(f, "utf8");
      for (const h of scanForCellReassignment(src)) hits.push(`${relative(root, f)}: ${h}`);
    }
    assert.deepEqual(hits, []);
  });

  it("the re-assignment scanner flags tenant updates that touch the cell and ignores creates", () => {
    assert.equal(scanForCellReassignment("await prisma.tenant.update({ where: { id }, data: { deploymentCell: 'uae' } });").length, 1);
    assert.equal(scanForCellReassignment("await tx.tenant.updateMany({ data: { name: 'x', deploymentCell } })").length, 1);
    assert.equal(scanForCellReassignment("await prisma.tenant.create({ data: { deploymentCell: 'frankfurt' } });").length, 0);
    assert.equal(scanForCellReassignment("await prisma.tenant.update({ where: { id }, data: { name: 'x' } });").length, 0);
  });
});

/** Mutating infrastructure verbs and non-AWS cloud CLIs that must not appear for plan-only cells. */
const NON_AWS_CLI = /\b(hcloud|huaweicloud|obsutil|coreutils-huawei)\b/i;
const HUAWEI_ROOT = /(prod-huawei-split|kiorly-cell-cairo)/;
const MUTATING_IAC = /\b(tofu|terraform)\s+(apply|import|destroy)\b/;

export function scanPlanOnlyViolations(file: string, text: string): string[] {
  const out: string[] = [];
  if (NON_AWS_CLI.test(text)) out.push(`${file}: non-AWS cloud CLI`);
  if (MUTATING_IAC.test(text) && HUAWEI_ROOT.test(text)) out.push(`${file}: mutating IaC command next to a Huawei or Cairo cell root`);
  return out;
}

describe("regional tooling never creates live resources for plan-only cells", () => {
  const nonAws = Object.entries(reg.cells).filter(([, c]) => (c.provider ?? "aws") !== "aws");

  it("the registry keeps every non-AWS cell prepared-not-deployed with a plan-only IaC note", () => {
    assert.ok(nonAws.length >= 1);
    for (const [id, c] of nonAws) {
      assert.equal(c.status, "prepared-not-deployed", id);
      assert.match(String((c as { iac?: string }).iac ?? ""), /plan-only/i, `${id} iac must be declared plan-only`);
    }
  });

  it("no workflow or non-test script uses a non-AWS cloud CLI or applies IaC against a Huawei or Cairo root", () => {
    const files = [
      ...walk(join(root, ".github", "workflows"), (p) => /\.ya?ml$/.test(p)),
      ...walk(join(root, "scripts"), (p) => /\.(sh|mjs|js|ts)$/.test(p) && !/\.test\.(mjs|js|ts)$|\/test\//.test(p)),
    ];
    assert.ok(files.length > 20, "scan must cover the real workflow and script set");
    const v = files.flatMap((f) => scanPlanOnlyViolations(relative(root, f), readFileSync(f, "utf8")));
    assert.deepEqual(v, []);
  });

  it("the scanner rejects a synthetic Huawei apply and a non-AWS CLI call", () => {
    assert.equal(scanPlanOnlyViolations("w.yml", "run: cd infra/tofu/envs/prod-huawei-split && tofu apply -auto-approve").length, 1);
    assert.equal(scanPlanOnlyViolations("s.sh", "obsutil mb obs://synthetic").length, 1);
    assert.equal(scanPlanOnlyViolations("w.yml", "run: tofu plan -chdir=envs/prod-huawei-split").length, 0);
  });

  it("deploy entry points refuse a non-AWS cell before doing anything", () => {
    assert.match(readFileSync(join(root, "scripts", "deploy-aws.sh"), "utf8"), /\(c\.provider\|\|'aws'\)!=='aws'/);
    assert.match(readFileSync(join(root, "infra", "src", "data-cells.ts"), "utf8"), /the CDK stack is AWS only/);
    for (const [id] of nonAws) assert.throws(() => resolveForCdk(id), /hosted on|AWS only/);
  });
});

// The CDK resolver lives in infra (separate workspace); load it lazily so this file stays a unit test.
function resolveForCdk(cell: string) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require(join(root, "infra", "src", "data-cells.ts")) as { resolveCellDeployConfig: (c: string) => unknown };
  return m.resolveCellDeployConfig(cell);
}

function walk(dir: string, keep: (p: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, keep));
    else if (keep(p)) out.push(p);
  }
  return out;
}
