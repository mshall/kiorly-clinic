// node --test scripts/ci/db-backup-pg-client.test.mjs   (offline; W435)
// Packaging guard: the db-backup Lambda image must carry a pg_dump client at least as new as every Postgres server major in use.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const dir = new URL("../../infra/lambda/db-backup/", import.meta.url);
const versions = JSON.parse(readFileSync(new URL("pg-versions.json", dir), "utf8"));
const dockerfile = readFileSync(new URL("Dockerfile", dir), "utf8");

export function clientMajorFromDockerfile(text) {
  const arg = /^ARG\s+PG_CLIENT_MAJOR=(\d+)\s*$/m.exec(text);
  return arg ? Number(arg[1]) : null;
}
export function installsConfiguredClient(text) {
  return /dnf install -y postgresql\$\{PG_CLIENT_MAJOR\}/.test(text);
}
export function lowestViolation(clientMajor, serverMajors) {
  return Object.entries(serverMajors).find(([, major]) => clientMajor < major) ?? null;
}

describe("db-backup Lambda pg_dump client major", () => {
  it("the Dockerfile installs the client from the PG_CLIENT_MAJOR build argument, never a hard-coded major", () => {
    assert.ok(installsConfiguredClient(dockerfile), "dnf must install postgresql${PG_CLIENT_MAJOR}");
    assert.doesNotMatch(dockerfile, /dnf install[^\n]*postgresql\d+/);
  });
  it("the Dockerfile default equals pg-versions.json clientMajor", () => {
    assert.equal(clientMajorFromDockerfile(dockerfile), versions.clientMajor);
  });
  it("the client major is at least the highest server major in use", () => {
    assert.equal(lowestViolation(versions.clientMajor, versions.serverMajors), null);
    assert.ok(Object.keys(versions.serverMajors).length >= 3, "server majors must stay listed");
  });
  it("the guard itself fails for a client older than a server (16 client vs 17 or 18 server)", () => {
    assert.deepEqual(lowestViolation(16, { rds: 18 }), ["rds", 18]);
    assert.deepEqual(lowestViolation(16, { a: 16, b: 17 }), ["b", 17]);
    assert.equal(lowestViolation(18, { a: 16, b: 18 }), null);
  });
  it("the guard catches the pre-W435 Dockerfile (hard-coded postgresql16)", () => {
    const old = "RUN dnf install -y postgresql16 gzip && dnf clean all";
    assert.equal(installsConfiguredClient(old), false);
  });
});
