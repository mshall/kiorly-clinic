/* G01 security-privacy lane. Guards for three testing prohibitions in the closure scope (synthetic, loopback, no real customer access):
   - testing only through normal application interfaces and integration tests,
   - no offensive testing,
   - no real customer access.
   They scan the tests, scripts, tools and workflows in this repo. A new violation fails every code PR. The two shrink-only allowlists below name the test files that
   already start their own loopback server (child_process, node:net); they may only get shorter. Evidence: FIXTURE_TESTED (static scan plus negative controls). */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { isRealCustomerHost, restrictedImports, scanOffensiveTooling, scanRealCustomerAccess } from "./g01-security-guards";

const root = join(__dirname, "..", "..", "..", "..");
const SELF = /apps\/api\/src\/common\/g01-security-guards(\.node\.test)?\.ts$/;

function walk(dir: string, keep: (p: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".git", "dist", "dist-isolation", "coverage", "playwright-report"].includes(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, keep));
    else if (st.size < 2_000_000 && keep(p)) out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(root, p);
const CODE = /\.(ts|tsx|mjs|js|sh|ya?ml)$/;
const TEST_LIKE = /(\.test\.|\.spec\.|\/e2e\/|test-kit|\/tests?\/)/;
const all = [
  ...walk(join(root, "apps"), (p) => CODE.test(p)),
  ...walk(join(root, "packages"), (p) => CODE.test(p)),
  ...walk(join(root, "scripts"), (p) => CODE.test(p)),
  ...walk(join(root, "tools"), (p) => CODE.test(p)),
  ...walk(join(root, "launch-gates"), (p) => CODE.test(p)),
  ...walk(join(root, ".github"), (p) => CODE.test(p)),
].filter((p) => !SELF.test(rel(p)));

/** Test files that already start their own loopback server or build step. Shrink-only: removing a line is fine, adding one needs a reviewed reason. */
const CHILD_PROCESS_ALLOW = new Set([
  "apps/api/src/audit/e48-audit-integrity.integration.test.ts",
  "apps/api/src/auth/password-hasher-exit.node.test.ts",
  "apps/api/src/contracts-pin.node.test.ts",
  "apps/api/src/e03-tenant-isolation.integration.test.ts",
  "apps/api/src/e03b-body-id-sweep.integration.test.ts",
  "apps/api/src/feature-flags/launch-state.node.test.ts",
  "apps/api/src/platform/docker-entrypoint-boot-health.node.test.ts",
  "apps/api/src/platform/qa07-load-device-perf.node.test.ts",
  "apps/api/src/platform/sc08-backup-restore.node.test.ts",
  "apps/web/e2e/mfa-forced-enrollment.spec.ts",
  "apps/web/e2e/sub01-plan-billing.spec.ts",
]);
const RAW_NETWORK_ALLOW = new Set([
  "apps/api/src/billing-platform/payment-gateways/vendor-psp.gateways.node.test.ts",
  "apps/api/src/e03-tenant-isolation.integration.test.ts",
  "apps/api/src/e03b-body-id-sweep.integration.test.ts",
  "apps/api/src/home-visits/maps/amazon-route-maps.adapter.node.test.ts",
  "apps/api/src/messaging/providers/providers-real-mode.node.test.ts",
  "apps/api/src/onboarding/workflow/provider-application-contract.node.test.ts",
  "apps/api/src/patient-identity/upload-guard.node.test.ts",
  "apps/api/src/platform/docker-entrypoint-boot-health.node.test.ts",
]);

describe("no offensive testing", () => {
  it("the scan covers the real file set", () => assert.ok(all.length > 1500, `only ${all.length} files scanned`));

  it("no test, script, tool or workflow names an offensive security tool", () => {
    const v = all.flatMap((f) => scanOffensiveTooling(rel(f), readFileSync(f, "utf8")));
    assert.deepEqual(v, []);
  });

  it("the scanner flags offensive tools and ignores the defensive scanners the repo does use", () => {
    assert.equal(scanOffensiveTooling("x.sh", "docker run --rm sqlmap -u http://127.0.0.1").length, 1);
    assert.equal(scanOffensiveTooling("x.yml", "run: nmap -sS 10.0.0.0/24").length, 1);
    assert.equal(scanOffensiveTooling("x.yml", "uses: gitleaks/gitleaks-action\nrun: semgrep --config auto\nrun: npm audit --omit=dev").length, 0);
  });
});

describe("tests reach the app only through its normal interfaces", () => {
  it("only the allowlisted test files import child_process, and only those import raw network modules", () => {
    const cp: string[] = [];
    const net: string[] = [];
    // Scope: tests that drive the application (apps, packages). Tool and script CLI tests run their own tool under test and are not app tests.
    for (const f of all.filter((p) => TEST_LIKE.test(rel(p)) && /^(apps|packages)\//.test(rel(p)) && !/\.(sh|ya?ml)$/.test(p))) {
      const kinds = restrictedImports(readFileSync(f, "utf8"));
      if (kinds.includes("child-process")) cp.push(rel(f));
      if (kinds.includes("raw-network")) net.push(rel(f));
    }
    assert.deepEqual(cp.filter((f) => !CHILD_PROCESS_ALLOW.has(f)), [], "new test file imports child_process");
    assert.deepEqual(net.filter((f) => !RAW_NETWORK_ALLOW.has(f)), [], "new test file imports a raw network module");
  });

  it("the allowlists cannot go stale: every entry still exists and still imports what it is allowed to import", () => {
    for (const f of CHILD_PROCESS_ALLOW) assert.ok(existsSync(join(root, f)) && restrictedImports(readFileSync(join(root, f), "utf8")).includes("child-process"), `${f}: drop it from the allowlist`);
    for (const f of RAW_NETWORK_ALLOW) assert.ok(existsSync(join(root, f)) && restrictedImports(readFileSync(join(root, f), "utf8")).includes("raw-network"), `${f}: drop it from the allowlist`);
  });

  it("the import detector sees both module styles and ignores plain http usage", () => {
    assert.deepEqual(restrictedImports('import { createServer } from "node:net";'), ["raw-network"]);
    assert.deepEqual(restrictedImports("const cp = require('child_process');"), ["child-process"]);
    assert.deepEqual(restrictedImports('import http from "node:http"; import { fetch } from "undici";'), []);
  });
});

describe("no real customer access from tests, scripts or tools", () => {
  it("no request line targets a real customer host", () => {
    const v = all.filter((p) => !/\.github\/workflows\/(deploy|release)/.test(rel(p))).flatMap((f) => scanRealCustomerAccess(rel(f), readFileSync(f, "utf8")));
    assert.deepEqual(v, []);
  });

  it("host classification: production and raw cloud hosts are real, test, staging, demo and loopback hosts are not", () => {
    for (const h of ["www.kiorly.com", "clinic.kiorly.com", "kiorly.com", "d92iz83i79c05.cloudfront.net", "abc.us-east-1.awsapprunner.com", "x1.execute-api.eu-central-1.amazonaws.com"]) assert.equal(isRealCustomerHost(h), true, h);
    for (const h of ["clinics.test.kiorly.com", "www.staging.kiorly.com", "dental.demo.kiorly.com", "127.0.0.1", "localhost", "example.com", "a.test"]) assert.equal(isRealCustomerHost(h), false, h);
  });

  it("negative control: a request to a production host is caught, a string-only mention and a test host are not", () => {
    assert.equal(scanRealCustomerAccess("t.ts", 'await fetch("https://clinic.kiorly.com/api/v1/patients");').length, 1);
    assert.equal(scanRealCustomerAccess("s.sh", "curl -fsS https://d123.cloudfront.net/health").length, 1);
    assert.equal(scanRealCustomerAccess("t.ts", 'assert.equal(homeUrl("https://www.kiorly.com"), x);').length, 0);
    assert.equal(scanRealCustomerAccess("t.ts", 'await fetch("https://clinics.test.kiorly.com/api/v1/health/ready");').length, 0);
  });
});
