// AH-C2 C2 plan F1/F2 (coordinator QUEUE 20261231T1453Z item 2): one Postgres password per role in the business-only profile.
// Pure static checks: names only, no network, no Docker, no real value read or written.
//   node --test scripts/business-only/per-role-db-passwords.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { checkProfile, dbPasswordUses, REPO_ROOT } from "./profile-check.mjs";
import { loadConfig } from "../separation/foreign-secret-audit.mjs";

const require = createRequire(import.meta.url);
const yaml = require("js-yaml");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = REPO_ROOT;
const COMPOSE = "infra/business-only/docker-compose.business-only.yml";
const ENV_EXAMPLE = "infra/business-only/env.business-only.example";
const FIXTURE_SHARED = path.join(HERE, "fixtures/negative/shared-db-password");
const FILES = [COMPOSE, ENV_EXAMPLE, "infra/business-only/profile.json", "infra/config/kx-test.business-only.json", "apps/api/package.json"];
const DB_URL_PASSWORD = /postgres(?:ql)?:\/\/([^:@/\s]+):(\$\{[^}]*\}|[^@\s]+)@/i;
const VAR_EXPR = /^\$\{([A-Za-z_][A-Za-z0-9_]*)/;
const REQUIRED_VAR = /^\$\{[A-Za-z_][A-Za-z0-9_]*:\?/;
const PASSWORD_VAR_KEY = /PASSWORD|PASSWD/i;

/** Name references only: never returns values. */
function varRefs(value) {
  const out = new Set();
  for (const m of String(value ?? "").matchAll(/\$\{([A-Za-z_][A-Za-z0-9_]*)[^}]*\}|\$([A-Za-z_][A-Za-z0-9_]*)/g)) out.add(m[1] ?? m[2]);
  return [...out];
}

function composeAssignments() {
  const doc = yaml.load(fs.readFileSync(path.join(REPO, COMPOSE), "utf8"));
  const out = { superuser: [], roles: [] };
  for (const [service, def] of Object.entries(doc.services ?? {})) {
    const env = Array.isArray(def.environment) ? Object.fromEntries(def.environment.map((e) => String(e).split(/=(.*)/s).slice(0, 2))) : (def.environment ?? {});
    for (const [k, raw] of Object.entries(env)) {
      const v = String(raw ?? "");
      if (/^POSTGRES(?:QL)?_PASSWORD$/.test(k)) for (const name of varRefs(v)) out.superuser.push({ service, key: k, name, expr: v });
      const m = DB_URL_PASSWORD.exec(v);
      if (m) {
        const vm = VAR_EXPR.exec(m[2]);
        out.roles.push({ service, key: k, role: m[1], expr: m[2], name: vm ? vm[1] : null });
      }
    }
  }
  return out;
}

function envExampleKeys() {
  const out = {};
  for (const line of fs.readFileSync(path.join(REPO, ENV_EXAMPLE), "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i > 0) out[t.slice(0, i)] = t.slice(i + 1);
  }
  return out;
}

function tree(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bo-per-role-"));
  for (const rel of FILES) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, mutate(rel, fs.readFileSync(path.join(REPO, rel), "utf8")));
  }
  return dir;
}

/** Two minimal compose files under one profile: the superuser is in file A, the app role is in file B. */
function twoComposeTree() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bo-per-role-two-"));
  for (const rel of FILES) {
    const p = path.join(dir, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, fs.readFileSync(path.join(REPO, rel), "utf8"));
  }
  const profilePath = path.join(dir, "infra/business-only/profile.json");
  const prof = JSON.parse(fs.readFileSync(profilePath, "utf8"));
  const a = "infra/business-only/compose-a.yml";
  const b = "infra/business-only/compose-b.yml";
  prof.scan.composeFiles = [a, b];
  fs.writeFileSync(profilePath, JSON.stringify(prof, null, 2));
  const composeA = `services:\n  postgres:\n    image: postgres:18-alpine\n    environment:\n      POSTGRES_PASSWORD: \${BUSINESS_PG_PASSWORD:?set a private password}\n  clinic-api:\n    image: x/clinic-api:1\n  clinic-web:\n    image: x/clinic-web:1\n  passport:\n    image: x/passport:1\n  identity:\n    image: x/identity:1\n  provider-services:\n    image: x/provider-services:1\n  provider-sites:\n    image: x/provider-sites:1\n  edge:\n    image: x/edge:1\n`;
  const composeB = `services:\n  postgres:\n    image: postgres:18-alpine\n  clinic-api:\n    image: x/clinic-api:1\n    environment:\n      DATABASE_URL: postgresql://clinic_app:\${BUSINESS_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic\n  clinic-web:\n    image: x/clinic-web:1\n  passport:\n    image: x/passport:1\n  identity:\n    image: x/identity:1\n  provider-services:\n    image: x/provider-services:1\n  provider-sites:\n    image: x/provider-sites:1\n  edge:\n    image: x/edge:1\n`;
  fs.writeFileSync(path.join(dir, a), composeA);
  fs.writeFileSync(path.join(dir, b), composeB);
  return dir;
}

const rules = (findings) => new Set(findings.map((f) => f.rule));

describe("Business-only profile: one Postgres password per role (C2 F1/F2)", () => {
  it("the compose uses a superuser variable only for POSTGRES_PASSWORD and a distinct required variable for each app-role DATABASE_URL", () => {
    const { superuser, roles } = composeAssignments();
    assert.equal(superuser.length, 1, "one postgres superuser password variable");
    assert.equal(superuser[0].service, "postgres");
    assert.equal(superuser[0].key, "POSTGRES_PASSWORD");
    assert.match(superuser[0].expr, REQUIRED_VAR, "POSTGRES_PASSWORD keeps the required-value syntax");
    const byRole = Object.fromEntries(roles.map((r) => [r.role, r]));
    assert.ok(byRole.clinic_app, "clinic_app DATABASE_URL is declared");
    assert.ok(byRole.provider_app, "provider_app DATABASE_URL is declared");
    assert.equal(byRole.clinic_app.service, "clinic-api");
    assert.equal(byRole.provider_app.service, "provider-services");
    for (const r of roles) {
      assert.ok(r.name, `${r.role} password must be a variable reference, not a literal`);
      assert.match(r.expr, REQUIRED_VAR, `${r.role} password keeps required-value syntax`);
    }
    const superVar = superuser[0].name;
    const clinicVar = byRole.clinic_app.name;
    const providerVar = byRole.provider_app.name;
    assert.notEqual(clinicVar, superVar, "clinic_app must not reuse the superuser password variable");
    assert.notEqual(providerVar, superVar, "provider_app must not reuse the superuser password variable");
    assert.notEqual(clinicVar, providerVar, "the two app roles must not share one password variable");
    assert.equal(new Set([superVar, clinicVar, providerVar]).size, 3, "three roles, three password variables");
  });

  it("no role's password variable appears outside its own role's entry in the compose", () => {
    const text = fs.readFileSync(path.join(REPO, COMPOSE), "utf8");
    const { superuser, roles } = composeAssignments();
    for (const name of [superuser[0].name, ...roles.map((r) => r.name)]) {
      assert.equal(text.split("${" + name).length - 1, 1, `${name} is referenced exactly once`);
    }
    assert.ok(!roles.some((r) => r.name === superuser[0].name), "no app-role URL references the superuser password variable");
  });

  it("env.business-only.example sets no Postgres password; all three variables are documented as shell or git-ignored .env inputs", () => {
    const text = fs.readFileSync(path.join(REPO, ENV_EXAMPLE), "utf8");
    const env = envExampleKeys();
    assert.equal(Object.keys(env).filter((k) => PASSWORD_VAR_KEY.test(k)).length, 0, "no Postgres password entry belongs in the Clinic API env file");
    for (const name of ["BUSINESS_PG_PASSWORD", "CLINIC_APP_PG_PASSWORD", "PROVIDER_APP_PG_PASSWORD"]) {
      assert.ok(new RegExp(`\\b${name}\\b`).test(text), `${name} is documented in the example comments`);
    }
    assert.match(text, /shell/i, "the note names the invoking shell as the source");
    assert.match(text, /\.env\b/i, "the note names a git-ignored .env as the source");
  });

  it("profile-check accepts the real per-role compose and env example", () => {
    assert.deepEqual(checkProfile(REPO), []);
  });

  it("NEGATIVE FIXTURE: profile-check refuses one shared password across the superuser and the app roles", () => {
    const expect = JSON.parse(fs.readFileSync(path.join(FIXTURE_SHARED, "expect.json"), "utf8"));
    const findings = checkProfile(FIXTURE_SHARED);
    const got = rules(findings);
    for (const r of expect.rules) assert.ok(got.has(r), `fixture must trigger ${r}; got ${[...got].join(",") || "nothing"}`);
    const shared = findings.filter((f) => f.rule === "shared-db-password");
    assert.ok(shared.some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), "finding names the shared variable");
    // Names only: no finding may echo a connection URL or a password value.
    for (const f of findings) assert.ok(!/postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@/.test(f.detail), "no credential value in a finding");
  });

  it("NEGATIVE: reusing the superuser password variable in one app-role URL is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("${CLINIC_APP_PG_PASSWORD:?set-a-private-password}", "${BUSINESS_PG_PASSWORD:?set-a-private-password}") : t));
    const got = checkProfile(dir);
    assert.ok([...rules(got)].includes("shared-db-password"), `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)));
  });

  it("NEGATIVE: one password variable shared by both app roles is refused even when the superuser variable is separate", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("${PROVIDER_APP_PG_PASSWORD:?set-a-private-password}", "${CLINIC_APP_PG_PASSWORD:?set-a-private-password}") : t));
    const got = checkProfile(dir);
    assert.ok([...rules(got)].includes("shared-db-password"), `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /CLINIC_APP_PG_PASSWORD/.test(f.detail)));
  });

  it("NEGATIVE: one literal password reused by both app roles is refused without echoing the value", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace(/\$\{(?:CLINIC|PROVIDER)_APP_PG_PASSWORD:\?[^}]*\}/g, "shared-literal-value") : t));
    const got = checkProfile(dir);
    assert.ok([...rules(got)].includes("shared-db-password"), `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    for (const f of got) assert.ok(!/shared-literal-value/.test(f.detail), "literal password value must never be echoed");
  });

  it("NEGATIVE (M1): the unbraced $VAR spelling of the superuser password in an app URL is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("${CLINIC_APP_PG_PASSWORD:?set-a-private-password}", "$BUSINESS_PG_PASSWORD") : t));
    const got = checkProfile(dir);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password for $BUSINESS_PG_PASSWORD; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("NEGATIVE (M1): a nested default falling back to the superuser password is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("${CLINIC_APP_PG_PASSWORD:?set-a-private-password}", "${CLINIC_APP_PG_PASSWORD:-${BUSINESS_PG_PASSWORD}}") : t));
    const got = checkProfile(dir);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password for the nested default; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("NEGATIVE (M1): a nested default with an unbraced inner superuser variable is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("${CLINIC_APP_PG_PASSWORD:?set-a-private-password}", "${CLINIC_APP_PG_PASSWORD:-$BUSINESS_PG_PASSWORD}") : t));
    const got = checkProfile(dir);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password for the unbraced nested default; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L2: a PGPASSWORD on the postgres service using the superuser variable is not reported as superuser/app sharing", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n      PGPASSWORD: ${BUSINESS_PG_PASSWORD}\n") : t));
    const got = checkProfile(dir);
    assert.equal([...rules(got)].includes("shared-db-password"), false, `unexpected shared-db-password: ${got.filter((f) => f.rule === "shared-db-password").map((f) => f.detail).join("; ")}`);
  });

  it("L1: another *PASSWORD key on an app service reusing the superuser variable is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      DB_PASSWORD: ${BUSINESS_PG_PASSWORD}\n") : t));
    const got = checkProfile(dir);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password for DB_PASSWORD; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L1: a literal PGPASSWORD repeated across the superuser and an app service is refused without echoing the value", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: shared-literal-value\n")
        .replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      PGPASSWORD: shared-literal-value\n")
      : t));
    const got = checkProfile(dir);
    assert.ok([...rules(got)].includes("shared-db-password"), `expected shared-db-password for the literal PGPASSWORD; got ${[...rules(got)].join(",") || "nothing"}`);
    for (const f of got) assert.ok(!/shared-literal-value/.test(f.detail), "literal password value must never be echoed");
  });

  it("L1: a password as a URL query parameter reusing the superuser variable is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("postgresql://clinic_app:${CLINIC_APP_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic", "postgresql://clinic_app@postgres:5432/kiorly_clinic?password=${BUSINESS_PG_PASSWORD:?set-a-private-password}") : t));
    const got = checkProfile(dir);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password for the query-parameter password; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L1: a password variable reused across two compose files is refused", () => {
    const got = checkProfile(twoComposeTree());
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password across files; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  // A14 review follow-up: L-a (URL not parsed when wrapped, driver/jdbc scheme, variable scheme, key=value DSN) and L-b (first "?" inside ${VAR:?msg}).
  const CLINIC_URL = "postgresql://clinic_app:${CLINIC_APP_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic";
  const swapClinicUrl = (replacement) => tree((rel, t) => (rel.endsWith(".yml") ? t.replace(CLINIC_URL, () => replacement) : t));
  const refusesSuperuserReuse = (replacement, label) => {
    const got = checkProfile(swapClinicUrl(replacement));
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `${label}: expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    for (const f of got) assert.ok(!/postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@/.test(f.detail), "no credential value in a finding");
  };

  it("NEGATIVE (L-a): the superuser variable inside an outer :- default wrapping the URL is refused", () => {
    refusesSuperuserReuse("${CLINIC_DATABASE_URL:-postgresql://clinic_app:${BUSINESS_PG_PASSWORD}@postgres:5432/kiorly_clinic}", "outer :- default");
  });
  it("NEGATIVE (L-a): the superuser variable inside an outer :+ alternative wrapping the URL is refused", () => {
    refusesSuperuserReuse("${CLINIC_DATABASE_URL:+postgresql://clinic_app:${BUSINESS_PG_PASSWORD}@postgres:5432/kiorly_clinic}", "outer :+ alternative");
  });
  it("NEGATIVE (L-a): a +driver scheme (postgresql+asyncpg://) with the superuser variable is refused", () => {
    refusesSuperuserReuse("postgresql+asyncpg://clinic_app:${BUSINESS_PG_PASSWORD}@postgres:5432/kiorly_clinic", "+driver scheme");
  });
  it("NEGATIVE (L-a): a jdbc:postgresql:// scheme with the superuser variable is refused", () => {
    refusesSuperuserReuse("jdbc:postgresql://clinic_app:${BUSINESS_PG_PASSWORD}@postgres:5432/kiorly_clinic", "jdbc scheme");
  });
  it("NEGATIVE (L-a): a scheme taken from a variable with the superuser variable is refused", () => {
    refusesSuperuserReuse("${CLINIC_DB_SCHEME}://clinic_app:${BUSINESS_PG_PASSWORD}@postgres:5432/kiorly_clinic", "variable scheme");
  });
  it("NEGATIVE (L-a): a key=value DSN carrying the superuser variable as password is refused", () => {
    refusesSuperuserReuse("host=postgres port=5432 dbname=kiorly_clinic user=clinic_app password=${BUSINESS_PG_PASSWORD}", "key=value DSN");
  });
  it("NEGATIVE (L-a): a quoted key=value DSN password is refused", () => {
    refusesSuperuserReuse("host=postgres user=clinic_app password='${BUSINESS_PG_PASSWORD}' dbname=kiorly_clinic", "quoted DSN");
  });
  it("NEGATIVE (L-a): a quoted DSN password that holds a space and the superuser variable after it is refused", () => {
    refusesSuperuserReuse("host=postgres user=clinic_app password='${CLINIC_APP_PG_PASSWORD:?set-a-private-password} ${BUSINESS_PG_PASSWORD}' dbname=kiorly_clinic", "quoted DSN with space");
  });
  it("NEGATIVE (L-b): a ?password= query parameter after a ${VAR:?message} in the userinfo is not hidden by that first question mark", () => {
    refusesSuperuserReuse("postgresql://clinic_app:${CLINIC_APP_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic?password=${BUSINESS_PG_PASSWORD}", "query after userinfo ?");
  });
  it("NEGATIVE (fail closed): a database URL whose password variable cannot be parsed is reported, not passed", () => {
    const got = checkProfile(swapClinicUrl("postgresql://${CLINIC_DB_USER_PASSWORD}@postgres:5432/kiorly_clinic"));
    assert.ok(got.some((f) => f.rule === "db-password-unparsed" && /CLINIC_DB_USER_PASSWORD/.test(f.detail)), `expected db-password-unparsed; got ${[...rules(got)].join(",") || "nothing"}`);
  });
  it("POSITIVE: wrapped/driver/DSN forms with their own per-role variable stay accepted", () => {
    for (const url of [
      "${CLINIC_DATABASE_URL:-postgresql://clinic_app:${CLINIC_APP_PG_PASSWORD}@postgres:5432/kiorly_clinic}",
      "postgresql+asyncpg://clinic_app:${CLINIC_APP_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic",
      "host=postgres user=clinic_app password=${CLINIC_APP_PG_PASSWORD:?set-a-private-password} dbname=kiorly_clinic",
      "postgresql://clinic_app:${CLINIC_APP_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic?sslmode=disable",
    ]) {
      const got = checkProfile(swapClinicUrl(url));
      assert.equal(got.some((f) => f.rule === "shared-db-password" || f.rule === "db-password-unparsed"), false, `unexpected finding for ${url.slice(0, 40)}: ${got.map((f) => f.rule).join(",")}`);
    }
  });

  it("audit owner map: the new app-role password variables are owned by their own service, the superuser stays infra, and none is allowlisted as shared", () => {
    const cfg = loadConfig();
    assert.equal(cfg.secretOwners.BUSINESS_PG_PASSWORD, "infra");
    assert.equal(cfg.secretOwners.CLINIC_APP_PG_PASSWORD, "clinic");
    assert.equal(cfg.secretOwners.PROVIDER_APP_PG_PASSWORD, "provider");
    for (const name of ["BUSINESS_PG_PASSWORD", "CLINIC_APP_PG_PASSWORD", "PROVIDER_APP_PG_PASSWORD"]) {
      assert.equal(cfg.sharedSecrets.some((s) => s.name === name), false, `${name} must not be a shared-allowlisted secret`);
    }
  });
});

// A15 (test-only): closes six surviving-mutant gaps reported by independent reviewer 314 for PR 1122. Synthetic names and literals only.
describe("Business-only profile: surviving-mutant gaps (A15)", () => {
  const CLINIC_PW = "${CLINIC_APP_PG_PASSWORD:?set-a-private-password}";
  const PROVIDER_PW = "${PROVIDER_APP_PG_PASSWORD:?set-a-private-password}";
  const swapPasswords = (clinic, provider) => tree((rel, t) => (rel.endsWith(".yml") ? t.replace(CLINIC_PW, () => clinic).replace(PROVIDER_PW, () => provider) : t));
  const shared = (got) => got.filter((f) => f.rule === "shared-db-password");

  it("M1 `$$` is Compose's escaped dollar: two different literals that both contain `$$ZZ` are not a shared variable ZZ", () => {
    const got = checkProfile(swapPasswords("lit-a$$ZZ", "lit-b$$ZZ"));
    assert.equal(shared(got).length, 0, `unexpected: ${shared(got).map((f) => f.detail).join("; ")}`);
    assert.equal(got.some((f) => f.rule === "db-password-unparsed"), false);
  });

  it("M1 the same literal with `$$` in both roles is reported as one shared literal, never as a variable named after the escaped text", () => {
    const got = checkProfile(swapPasswords("same$$ZZ", "same$$ZZ"));
    assert.equal(shared(got).length, 1);
    assert.match(shared(got)[0].detail, /^one literal password is shared across password roles:/);
    assert.ok(!/ZZ/.test(shared(got)[0].detail), "the escaped text is not a variable name");
  });

  it("M1 a `$$` before a real reference does not hide it (`$$` then `${VAR}` is a literal dollar followed by a variable)", () => {
    const got = checkProfile(swapPasswords("$$${BUSINESS_PG_PASSWORD}", PROVIDER_PW));
    assert.ok(shared(got).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("M2 topLevelColon is interpolation-depth aware: a `:-` default in the user position does not split the user from the password", () => {
    const { uses } = dbPasswordUses("postgresql://${APP_USER:-clinic_app}:${CLINIC_APP_PG_PASSWORD:?set-a-private-password}@postgres:5432/kiorly_clinic");
    assert.deepEqual(uses, [{ role: "${APP_USER:-clinic_app}", expr: "${CLINIC_APP_PG_PASSWORD:?set-a-private-password}" }]);
  });

  it("M2 a user-position default with a `:` plus the superuser variable as password is refused and the finding names the whole user expression", () => {
    const got = checkProfile(tree((rel, t) => (rel.endsWith(".yml") ? t.replace("postgresql://clinic_app:" + CLINIC_PW, () => "postgresql://${APP_USER:-clinic_app}:${BUSINESS_PG_PASSWORD}") : t)));
    const f = shared(got).find((x) => /BUSINESS_PG_PASSWORD/.test(x.detail));
    assert.ok(f, `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.ok(f.detail.includes("clinic-api.DATABASE_URL (${APP_USER:-clinic_app})"), f.detail);
  });

  it("M3 every query password key is read (password, pgpassword, passwd, pass, pwd), case-insensitively", () => {
    for (const key of ["password", "pgpassword", "passwd", "pass", "pwd", "PgPassword"]) {
      const { uses } = dbPasswordUses(`postgresql://clinic_app@postgres:5432/kiorly_clinic?sslmode=disable&${key}=\${BUSINESS_PG_PASSWORD}`);
      assert.deepEqual(uses, [{ role: "clinic_app", expr: "${BUSINESS_PG_PASSWORD}" }], key);
    }
    assert.deepEqual(dbPasswordUses("postgresql://clinic_app@postgres:5432/kiorly_clinic?sslmode=${BUSINESS_PG_PASSWORD}").uses, []);
  });

  it("M3 a ?pgpassword= query reusing the superuser variable is a shared password, not merely an unparsed one", () => {
    const got = checkProfile(tree((rel, t) => (rel.endsWith(".yml") ? t.replace("postgresql://clinic_app:" + CLINIC_PW + "@postgres:5432/kiorly_clinic", () => "postgresql://clinic_app@postgres:5432/kiorly_clinic?pgpassword=${BUSINESS_PG_PASSWORD}") : t)));
    assert.ok(shared(got).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.equal(got.some((f) => f.rule === "db-password-unparsed"), false);
  });

  it("M4 query parameters split on `&` at interpolation depth 0 only: an `&` inside a ${...} default is not a separator", () => {
    assert.deepEqual(dbPasswordUses("postgresql://u@h:5432/d?sslmode=${MODE:-a&password=zzz}").uses, []);
    assert.deepEqual(dbPasswordUses("postgresql://u@h:5432/d?password=${P:-a&b}").uses, [{ role: "u", expr: "${P:-a&b}" }]);
    assert.deepEqual(dbPasswordUses("postgresql://u@h:5432/d?sslmode=x&password=${P}").uses, [{ role: "u", expr: "${P}" }]);
  });

  it("M5 a PGPASSWORD on the postgres service is superuser-side: by name it is exempt; a postgres-image service renamed db is scanned as an app service and refused (Q-1051 R3)", () => {
    const withPg = (rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n      PGPASSWORD: ${BUSINESS_PG_PASSWORD}\n") : t);
    const composeOf = (dir) => fs.readFileSync(path.join(dir, COMPOSE), "utf8");
    assert.deepEqual(shared(checkProfile(tree(withPg))), []);
    // Q-1051 R3 (Q-1059 M1): the exemption from the superuser-reuse pass is the profile id `postgres`, not the image. A postgres-image service
    // renamed `db` is still detected by image for the superuser slot, but it is then scanned as an app service: its POSTGRES_PASSWORD/PGPASSWORD
    // uses make the variable shared and are refused (fail closed). The fixture must really rename the service (a `profiles:` line sits between name and image).
    const byImageDir = tree((rel, t) => (rel.endsWith(".yml") ? withPg(rel, t.replace(/^  postgres:\n((?:    profiles:.*\n)?)    image: postgres:18-alpine/m, "  db:\n$1    image: postgres:18-alpine")).replaceAll("postgres: { condition: service_healthy }", "db: { condition: service_healthy }") : t));
    assert.doesNotMatch(composeOf(byImageDir), /^  postgres:$/m, "the by-image fixture must not keep a service named postgres (the rename regex has to match the real compose)");
    assert.match(composeOf(byImageDir), /^  db:$/m, "the postgres service is renamed db and found only by its image");
    assert.doesNotMatch(composeOf(byImageDir), /^      postgres: \{ condition: service_healthy \}$/m, "every depends_on entry follows the rename");
    const byImage = checkProfile(byImageDir);
    const byImageShared = shared(byImage);
    assert.ok(byImageShared.length > 0, "R3: a postgres-image service renamed db is scanned as an app service and refused");
    const byImageDetail = byImageShared.map((f) => f.detail).join("; ");
    assert.match(byImageDetail, /db\.POSTGRES_PASSWORD/, `the renamed db service use must be named: ${byImageDetail}`);
    assert.match(byImageDetail, /db\.PGPASSWORD/, `the renamed db service PGPASSWORD use must be named: ${byImageDetail}`);
    // found by name when the image is not a postgres image (still kills the image-only variant of isPostgres under R3: the name postgres is exempt, a
    // non-postgres name with that image is not)
    const byNameDir = tree((rel, t) => (rel.endsWith(".yml") ? withPg(rel, t.replace("    image: postgres:18-alpine", "    image: x/custom-pg:1")) : t));
    assert.match(composeOf(byNameDir), /^  postgres:\n(?:    profiles:.*\n)?    image: x\/custom-pg:1$/m, "the by-name fixture keeps the postgres service name with a non-postgres image");
    const byName = checkProfile(byNameDir);
    assert.equal(shared(byName).length, 0, `unexpected: ${shared(byName).map((f) => f.detail).join("; ")}`);
  });

  it("M5 image half of isPostgres is pinned (reviewer-322 L1): a postgres-image service renamed db with an extra *_PASSWORD on an app-role variable is classified superuser-side", () => {
    // Under R3 the exemption is by name, so the renamed db is refused either way; only the wording distinguishes whether the image half of isPostgres
    // still classifies the renamed postgres-image service as superuser-side. Without the image half the same finding says "shared across app roles/services".
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace(/^  postgres:\n((?:    profiles:.*\n)?)    image: postgres:18-alpine/m, "  db:\n$1    image: postgres:18-alpine")
        .replaceAll("postgres: { condition: service_healthy }", "db: { condition: service_healthy }")
        .replace("      POSTGRES_PASSWORD: \${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: \${BUSINESS_PG_PASSWORD:?set a private password}\n      SIDE_PASSWORD: \${CLINIC_APP_PG_PASSWORD}\n")
      : t));
    const got = shared(checkProfile(dir));
    const detail = got.map((f) => f.detail).join("; ");
    assert.match(detail, /CLINIC_APP_PG_PASSWORD is used for the postgres superuser and an app role/, `the renamed db service must be classified superuser-side by its image: ${detail}`);
    assert.match(detail, /db\.SIDE_PASSWORD/, `the db.SIDE_PASSWORD use must be named: ${detail}`);
  });

  it("M5 the carve-out is only for the postgres service: the same PGPASSWORD on an app service is still refused", () => {
    const got = checkProfile(tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      PGPASSWORD: ${BUSINESS_PG_PASSWORD}\n") : t)));
    assert.ok(shared(got).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)));
  });

  it("M6 nested and adjacent references are all found (the scan resumes right after each name)", () => {
    const refs = (expr) => dbPasswordUses(`postgresql://u:${expr}@h/d`).uses.map((u) => u.expr);
    assert.deepEqual(refs("$A$B"), ["$A$B"]);
    const got = checkProfile(swapPasswords("$CLINIC_APP_PG_PASSWORD$BUSINESS_PG_PASSWORD", PROVIDER_PW));
    assert.ok(shared(got).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), "adjacent unbraced second reference");
    const braced = checkProfile(swapPasswords("${CLINIC_APP_PG_PASSWORD}${BUSINESS_PG_PASSWORD}", PROVIDER_PW));
    assert.ok(shared(braced).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), "adjacent braced second reference");
    const deep = checkProfile(swapPasswords("${CLINIC_APP_PG_PASSWORD:-${X:-$BUSINESS_PG_PASSWORD}}", PROVIDER_PW));
    assert.ok(shared(deep).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), "doubly nested reference");
    const after = checkProfile(swapPasswords("${CLINIC_APP_PG_PASSWORD:-${X}}$BUSINESS_PG_PASSWORD", PROVIDER_PW));
    assert.ok(shared(after).some((f) => /BUSINESS_PG_PASSWORD/.test(f.detail)), "reference after a nested default");
  });
});

// Q-1051 (reviewer 314 on PR 1122): F-1 YAML merge keys / extends / non-scalar env values fail closed; F-2 the superuser
// password variable is refused under any key and in any URL outside the postgres service; L-c/L-d fail-closed false positives.
describe("Business-only profile: gate follow-ups (Q-1051: F-1, F-2, L-c, L-d)", () => {
  const CLINIC_PW = "${CLINIC_APP_PG_PASSWORD:?set-a-private-password}";
  const shared = (got) => got.filter((f) => f.rule === "shared-db-password");
  const hasRule = (got, rule) => rules(got).has(rule);

  it("F-1: a YAML merge key (<<: *anchor) in a compose environment fails closed instead of hiding the anchored values", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("networks:\n  business:", "x-common: &common\n  PGPASSWORD: ${BUSINESS_PG_PASSWORD}\nnetworks:\n  business:")
        .replace("    environment:\n      POSTGRES_PASSWORD:", "    environment:\n      <<: *common\n      POSTGRES_PASSWORD:")
      : t));
    const got = checkProfile(dir);
    assert.ok(hasRule(got, "yaml-merge-key"), `expected yaml-merge-key; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.ok(got.some((f) => f.rule === "yaml-merge-key" && /postgres/.test(f.detail)));
  });

  it("F-1: extends is refused (fail closed) because the gate does not resolve an inherited service definition", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("  clinic-api:\n    profiles: [business-only]", "  clinic-api:\n    extends: postgres\n    profiles: [business-only]") : t));
    const got = checkProfile(dir);
    assert.ok(hasRule(got, "compose-extends"), `expected compose-extends; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.ok(got.some((f) => f.rule === "compose-extends" && /clinic-api/.test(f.detail)));
  });

  it("F-1: a non-scalar environment value fails closed instead of being stringified away", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      EXTRA: {nested: value}\n") : t));
    const got = checkProfile(dir);
    assert.ok(hasRule(got, "env-non-scalar"), `expected env-non-scalar; got ${[...rules(got)].join(",") || "nothing"}`);
    assert.ok(got.some((f) => f.rule === "env-non-scalar" && /provider-services\.EXTRA/.test(f.detail)));
  });

  it("F-2: the superuser variable under any key outside the postgres service is refused (DB_PASS, DB_PWD, DB_SECRET, DB_PASSWORD_FILE, arbitrary)", () => {
    for (const key of ["DB_PASS", "DB_PWD", "DB_SECRET", "DB_PASSWORD_FILE", "SOMETHING"]) {
      const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", `      KIORLY_DEPLOYMENT_PROFILE: business-only\n      ${key}: \${BUSINESS_PG_PASSWORD}\n`) : t));
      const got = checkProfile(dir);
      assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `${key}: expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
    }
  });

  it("F-2: the superuser variable in a non-Postgres URL (redis://) outside the postgres service is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      REDIS_URL: redis://:${BUSINESS_PG_PASSWORD}@redis:6379\n") : t));
    const got = checkProfile(dir);
    assert.ok(got.some((f) => f.rule === "shared-db-password" && /BUSINESS_PG_PASSWORD/.test(f.detail)), `expected shared-db-password for redis://; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L-c: a postgres service that receives an app-role variable for role provisioning is not reported as superuser/app sharing", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n      CLINIC_APP_PASSWORD: ${CLINIC_APP_PG_PASSWORD}\n      PROVIDER_APP_PASSWORD: ${PROVIDER_APP_PG_PASSWORD}\n") : t));
    const got = checkProfile(dir);
    assert.equal(shared(got).length, 0, `unexpected shared-db-password: ${shared(got).map((f) => f.detail).join("; ")}`);
    // the superuser slot still may not use an app-role variable
    const wrong = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: ${CLINIC_APP_PG_PASSWORD:?set a private password}\n") : t));
    assert.ok(checkProfile(wrong).some((f) => f.rule === "shared-db-password" && /CLINIC_APP_PG_PASSWORD/.test(f.detail)), "app-role variable in the superuser slot is still refused");
  });

  it("L-d: ${VAR:?message} text is not interpolated, so a variable named only inside the message is not counted as a password use", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace(CLINIC_PW, "${CLINIC_APP_PG_PASSWORD:?set same as ${BUSINESS_PG_PASSWORD}}") : t));
    const got = checkProfile(dir);
    assert.equal(shared(got).length, 0, `unexpected shared-db-password for a variable inside a :? message: ${shared(got).map((f) => f.detail).join("; ")}`);
  });

  it("L-d: an ALLOW_EMPTY_PASSWORD-style boolean flag is not a password and is not reported across services", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n      ALLOW_EMPTY_PASSWORD: 'yes'\n")
        .replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      ALLOW_EMPTY_PASSWORD: 'yes'\n")
      : t));
    const got = checkProfile(dir);
    assert.equal(shared(got).length, 0, `unexpected shared-db-password for ALLOW_EMPTY_PASSWORD: ${shared(got).map((f) => f.detail).join("; ")}`);
  });
});

// Q-1051 R2 (Q-1056 review of PR 1125 at c393dd675): M1 narrow the provisioning exemption; L1/L2 flag-key and boolean-literal
// exemptions; L3 `$${` inside a `:?` message; L4 passthrough/literal/URL/sidecar gaps; L5 top-level include.
describe("Business-only profile: Q-1051 R2 (Q-1056 M1 + L1..L5)", () => {
  const CLINIC_PW = "${CLINIC_APP_PG_PASSWORD:?set-a-private-password}";
  const shared = (got) => got.filter((f) => f.rule === "shared-db-password");
  const has = (got, re) => shared(got).some((f) => re.test(f.detail));

  it("M1: the postgres provisioning exemption never covers superuser-style keys (POSTGRES*/PG*); an app-role variable there is refused, even as the only superuser setting", () => {
    for (const key of ["POSTGRESQL_POSTGRES_PASSWORD", "POSTGRES_ROOT_PASSWORD", "POSTGRES_SUPERUSER_PASSWORD", "PG_SUPERUSER_PASSWORD", "PGPASSWORD"]) {
      const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", `      POSTGRES_PASSWORD: \${BUSINESS_PG_PASSWORD:?set a private password}\n      ${key}: \${CLINIC_APP_PG_PASSWORD}\n`) : t));
      const got = checkProfile(dir);
      assert.ok(has(got, /CLINIC_APP_PG_PASSWORD/), `${key}: expected shared-db-password for an app-role variable in a superuser-style slot; got ${[...rules(got)].join(",") || "nothing"}`);
    }
    const only = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRESQL_POSTGRES_PASSWORD: ${CLINIC_APP_PG_PASSWORD}\n") : t));
    assert.ok(has(checkProfile(only), /CLINIC_APP_PG_PASSWORD/), "only superuser setting: expected shared-db-password");
  });

  it("L1: an ALLOW_*_PASSWORD key is exempt only for a boolean-like value, not for a variable reference", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n      ALLOW_X_PASSWORD: ${CLINIC_APP_PG_PASSWORD}\n")
        .replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      ALLOW_X_PASSWORD: ${CLINIC_APP_PG_PASSWORD}\n")
      : t));
    const got = checkProfile(dir);
    assert.ok(has(got, /CLINIC_APP_PG_PASSWORD/), `ALLOW_*_PASSWORD with a variable must be refused; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L2: a boolean-like literal shared by the superuser and an app-role URL password is still refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: on\n")
        .replace(/\$\{(?:CLINIC|PROVIDER)_APP_PG_PASSWORD:\?[^}]*\}/g, "on")
      : t));
    assert.ok(shared(checkProfile(dir)).length > 0, "a boolean-like literal shared by the superuser and an app role must be refused");
  });

  it("L3: `$${` inside a ${VAR:?message} does not unbalance the reference scan (the superuser variable is still found)", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", () => "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      PGPASSWORD: ${BUSINESS_PG_PASSWORD:?use $${OTHER}\n") : t));
    const got = checkProfile(dir);
    assert.ok(has(got, /BUSINESS_PG_PASSWORD/), `expected shared-db-password; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L4: a superuser variable passed through by name (empty map value or list entry) outside the postgres service is refused", () => {
    const map = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      BUSINESS_PG_PASSWORD:\n") : t));
    assert.ok(has(checkProfile(map), /BUSINESS_PG_PASSWORD/), "map passthrough must be refused");
    const list = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n", "  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n    environment:\n      - BUSINESS_PG_PASSWORD\n") : t));
    assert.ok(has(checkProfile(list), /BUSINESS_PG_PASSWORD/), "list passthrough must be refused");
  });

  it("L4: a literal superuser password inside a non-Postgres URL (redis://) is refused and never echoed", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: top-secret-literal\n")
        .replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      REDIS_URL: redis://:top-secret-literal@redis:6379\n")
      : t));
    const got = checkProfile(dir);
    assert.ok(shared(got).length > 0, "redis literal reuse must be refused");
    for (const f of got) assert.ok(!/top-secret-literal/.test(f.detail), "literal value must never be echoed");
  });

  it("L4: a non-postgres sidecar whose image matches the postgres heuristic is still scanned for the superuser variable", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n", "  clinic-web:\n    profiles: [business-only]\n    image: postgres:18-alpine\n    environment:\n      PGPASSWORD: ${BUSINESS_PG_PASSWORD}\n") : t));
    const got = checkProfile(dir);
    assert.ok(has(got, /BUSINESS_PG_PASSWORD/), `sidecar with a postgres-like image must be scanned; got ${[...rules(got)].join(",") || "nothing"}`);
  });

  it("L5: a top-level compose include is refused (fail closed) because the gate does not follow included files", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("services:\n", "include:\n  - other-compose.yml\nservices:\n") : t));
    const got = checkProfile(dir);
    assert.ok(rules(got).has("compose-include"), `expected compose-include; got ${[...rules(got)].join(",") || "nothing"}`);
  });
});

// Q-1051 R3 (Q-1059 review of PR 1125 at 7847afddd): M1 exempt only the real database service; L1 superuser set via
// POSTGRESQL_POSTGRES_PASSWORD; L2 literal superuser password in a non-Postgres URL query/userinfo; L3 app-role passthrough.
describe("Business-only profile: Q-1051 R3 (Q-1059 M1 + L1..L3)", () => {
  const shared = (got) => got.filter((f) => f.rule === "shared-db-password");
  const has = (got, re) => shared(got).some((f) => re.test(f.detail));

  it("M1: an app service that declares POSTGRES_PASSWORD / POSTGRESQL_PASSWORD is not exempt from the superuser-reuse pass", () => {
    for (const key of ["POSTGRES_PASSWORD", "POSTGRESQL_PASSWORD"]) {
      const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", `      KIORLY_DEPLOYMENT_PROFILE: business-only\n      ${key}: \${BUSINESS_PG_PASSWORD}\n`) : t));
      assert.ok(has(checkProfile(dir), /BUSINESS_PG_PASSWORD/), `${key} on an app service must be refused`);
    }
    const two = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD}\n      DB_SECRET: ${BUSINESS_PG_PASSWORD}\n") : t));
    assert.ok(has(checkProfile(two), /BUSINESS_PG_PASSWORD/), "POSTGRES_PASSWORD + DB_SECRET on an app service");
    const lit = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: top-secret-literal\n").replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      POSTGRES_PASSWORD: top-secret-literal\n") : t));
    const got = checkProfile(lit);
    assert.ok(shared(got).length > 0, "app POSTGRES_PASSWORD = literal superuser password");
    for (const f of got) assert.ok(!/top-secret-literal/.test(f.detail), "never echo the literal");
    const side = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n", "  clinic-web:\n    profiles: [business-only]\n    image: postgres:18-alpine\n    environment:\n      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD}\n      PGPASSWORD: ${BUSINESS_PG_PASSWORD}\n") : t));
    assert.ok(has(checkProfile(side), /BUSINESS_PG_PASSWORD/), "sidecar postgres image with POSTGRES_PASSWORD + PGPASSWORD");
  });

  it("L1: a superuser set only through POSTGRESQL_POSTGRES_PASSWORD is tracked, so an app DB_SECRET with it is refused", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml")
      ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRESQL_POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n")
        .replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", "      KIORLY_DEPLOYMENT_PROFILE: business-only\n      DB_SECRET: ${BUSINESS_PG_PASSWORD}\n")
      : t));
    assert.ok(has(checkProfile(dir), /BUSINESS_PG_PASSWORD/), "DB_SECRET with the POSTGRESQL_POSTGRES_PASSWORD variable must be refused");
  });

  it("L2: a literal superuser password in a non-Postgres URL (query parameter or userinfo with ':' or '/') is refused", () => {
    for (const url of ["redis://host:6379?password=top:secret/pw", "redis://:top:secret/pw@redis:6379"]) {
      const dir = tree((rel, t) => (rel.endsWith(".yml")
        ? t.replace("      POSTGRES_PASSWORD: ${BUSINESS_PG_PASSWORD:?set a private password}\n", "      POSTGRES_PASSWORD: top:secret/pw\n")
          .replace("      KIORLY_DEPLOYMENT_PROFILE: business-only\n", () => `      KIORLY_DEPLOYMENT_PROFILE: business-only\n      REDIS_URL: ${url}\n`)
        : t));
      const got = checkProfile(dir);
      assert.ok(shared(got).length > 0, `${url}: literal superuser reuse must be refused`);
      for (const f of got) assert.ok(!/top:secret\/pw/.test(f.detail), "never echo the literal");
    }
  });

  it("L3: an app-role variable passed through by name to another service is tracked (refused as shared)", () => {
    const dir = tree((rel, t) => (rel.endsWith(".yml") ? t.replace("  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n", "  clinic-web:\n    profiles: [business-only]\n    image: ${KX_REGISTRY:?}/clinic-web:${CLINIC_WEB_TAG:?}\n    environment:\n      - CLINIC_APP_PG_PASSWORD\n") : t));
    const got = checkProfile(dir);
    assert.ok(has(got, /CLINIC_APP_PG_PASSWORD/), `app-role variable passthrough to another service must be refused; got ${[...rules(got)].join(",") || "nothing"}`);
  });
});
