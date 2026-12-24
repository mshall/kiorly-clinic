import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { join, relative } from "node:path";
import { readAll, scanReplication, scanRlsHygiene, walk } from "./tenant-region-scans";

const sql = (s: string, file = "m.sql") => [{ file, sql: s }];

describe("AH-C6 F-11 RLS hygiene scanner (report-only)", () => {
  it("negative: ENABLE without FORCE and a policy without WITH CHECK are reported", () => {
    const f = scanRlsHygiene(sql(`alter table t1 enable row level security;
create policy p on t1 using (org_id = current_setting('app.org_id', true));`));
    assert.deepEqual(f.map((x) => x.rule).sort(), ["policy-without-with-check", "rls-enabled-without-force"]);
  });
  it("good: FORCE plus WITH CHECK is clean, across files", () => {
    const f = scanRlsHygiene([
      { file: "a.sql", sql: "alter table t1 enable row level security;\ncreate policy p on t1 using (org_id = current_setting('app.org_id', true)) with check (org_id = current_setting('app.org_id', true));" },
      { file: "b.sql", sql: 'ALTER TABLE "t1" FORCE ROW LEVEL SECURITY;' },
    ]);
    assert.deepEqual(f, []);
  });
  it("good: an rls-owner-bypass note with a reason accepts ENABLE-only; a commented-out statement is ignored", () => {
    const f = scanRlsHygiene(sql(`-- rls-owner-bypass: owner role is the only writer, see ADR
alter table t2 enable row level security;
-- alter table t3 enable row level security;`));
    assert.deepEqual(f, []);
  });
  it("positive control on the real tree: the known G-04 tables are found (report only, new hits do not fail)", () => {
    const root = join(__dirname, "../../../prisma/migrations");
    const files = walk(root, [".sql"]).map((p) => ({ file: relative(root, p), sql: readAll([p])[0].text }));
    const f = scanRlsHygiene(files);
    const subjects = f.filter((x) => x.rule === "rls-enabled-without-force").map((x) => x.subject);
    for (const t of ["fi_action", "fi_action_event"]) {
      const forcedLater = files.some((x) => new RegExp(`${t}\\s+force\\s+row`, "i").test(x.sql));
      assert.ok(forcedLater || subjects.includes(t), `scanner lost sight of ${t}`);
    }
    console.log(`[AH-C6 F-11 report] ${f.length} finding(s): ${JSON.stringify(f.map((x) => `${x.rule}:${x.subject}`))}`);
  });
});

describe("AH-C6 F-13 no-replication scanner", () => {
  it("negative: replication resources are reported with file and line", () => {
    const f = scanReplication([
      { file: "bad.tf", text: 'resource "aws_s3_bucket" "b" {\n  replication_configuration {\n  }\n}' },
      { file: "bad.ts", text: "new rds.DatabaseInstanceReadReplica(this, 'r', {});" },
    ]);
    assert.deepEqual(f.map((x) => x.file), ["bad.tf:2", "bad.ts:1"]);
  });
  it("good: clean text and commented mentions are not reported", () => {
    assert.deepEqual(scanReplication([{ file: "ok.tf", text: '# no replication_configuration here\nresource "aws_s3_bucket" "b" {}' }]), []);
  });
  it("real infra tree has zero replication resources (baseline 0, AH-C6 F8)", () => {
    const root = join(__dirname, "../../../../../infra");
    const files = readAll([...walk(join(root, "tofu"), [".tf"]), ...walk(join(root, "src"), [".ts"]).filter((p) => !p.endsWith(".test.ts"))]);
    assert.ok(files.length > 0, "infra files must be found or the scan proves nothing");
    assert.deepEqual(scanReplication(files.map((f) => ({ file: relative(root, f.file), text: f.text }))), []);
  });
});
