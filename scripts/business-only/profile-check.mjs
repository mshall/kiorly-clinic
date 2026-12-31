#!/usr/bin/env node
/**
 * Business-only profile static check (founder directive V20.2 s09, W163).
 *
 * Fails (exit 1) when the Business-only profile, its env file, its compose file, its deploy manifest or its package list references a
 * Marketplace host, database, database role, queue, service id, image, package, or a Marketplace env key. Pure static analysis: no network, no Docker.
 *
 *   node scripts/business-only/profile-check.mjs [--root <dir>]      (default: repo root; reads <root>/infra/business-only/profile.json)
 *   node scripts/business-only/profile-check.mjs --root scripts/business-only/fixtures/negative/marketplace-host   (must exit 1)
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, "../..");

function loadYaml(text) {
  const yaml = require("js-yaml");
  return yaml.load(text);
}

const QUEUEISH = /QUEUE|TOPIC|SQS|SNS|STREAM|OUTBOX/i;
const rx = (list) => list.map((p) => new RegExp(p, "i"));

/** Hostnames in a string: URLs, host:port, bare dotted names. */
export function hostsIn(value) {
  const out = new Set();
  const s = String(value);
  for (const m of s.matchAll(/[a-z][a-z0-9+.-]*:\/\/(?:[^/@\s]*@)?([^/:?#\s,]+)/gi)) out.add(m[1].toLowerCase());
  for (const m of s.matchAll(/(?:^|[\s,=@])([a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+)(?::\d+)?(?=[\s,/]|$)/gi)) out.add(m[1].toLowerCase());
  for (const m of s.matchAll(/(?:^|[\s,=@])([a-z0-9][a-z0-9-]*):\d{2,5}(?=[\s,/]|$)/gi)) out.add(m[1].toLowerCase());
  return [...out];
}

/** Database names in a connection URL path or a database variable. */
export function dbNamesIn(key, value) {
  const out = new Set();
  const s = String(value);
  for (const m of s.matchAll(/postgres(?:ql)?:\/\/[^/\s]*\/([A-Za-z0-9_.-]+)/g)) out.add(m[1].toLowerCase());
  for (const m of s.matchAll(/postgres(?:ql)?:\/\/([A-Za-z0-9_.-]+)(?::[^@\s]*)?@/g)) out.add(`role:${m[1].toLowerCase()}`);
  if (/^(POSTGRES_DB|PGDATABASE|DB_NAME|DATABASE_NAME)$/.test(key)) out.add(s.trim().toLowerCase());
  return [...out];
}

/**
 * Every variable name referenced by Compose interpolation in a string: braced `${VAR...}`, unbraced `$VAR`, and nested
 * defaults (`${A:-${B}}`, `${A:-$B}`). `$$` is Compose's escaped literal dollar. Names only; values are never retained.
 */
function varRefsIn(value) {
  const out = new Set();
  const s = String(value ?? "");
  // Q-1051 L-d: `${VAR:?message}` is a literal error message, not interpolation; only the variable name is a reference.
  // Defaults/alternatives (`:-`, `:+`) stay interpolated, nested defaults included.
  const scan = (str) => {
    for (let i = 0; i < str.length; i++) {
      if (str[i] !== "$") continue;
      if (str[i + 1] === "$") { i++; continue; }
      if (str[i + 1] === "{") {
        let depth = 1, j = i + 2;
        for (; j < str.length; j++) {
          if (str[j] === "$" && str[j + 1] === "$") { j++; continue; }
          if (str[j] === "$" && str[j + 1] === "{") { depth++; j++; continue; }
          if (str[j] === "}") { depth--; if (depth === 0) break; }
        }
        if (j >= str.length) break;
        const inner = str.slice(i + 2, j);
        const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(inner);
        if (m) {
          out.add(m[0]);
          const rest = inner.slice(m[0].length);
          if (!rest.startsWith(":?")) scan(rest);
        }
        i = j;
        continue;
      }
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(str.slice(i + 1));
      if (m) { out.add(m[0]); i += m[0].length; }
    }
  };
  scan(s);
  return [...out];
}

const PASSWORD_NAME = /PASS(?:WORD|WD)|(?:^|_)PW(?:$|_)/i;
const QUERY_PASSWORD_KEY = /^(?:password|pgpassword|passwd|pass|pwd)$/i;

/** Index of the first `:` at interpolation depth 0, or -1. */
function topLevelColon(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "$" && s[i + 1] === "{") { depth++; i++; continue; }
    if (s[i] === "}" && depth > 0) { depth--; continue; }
    if (s[i] === ":" && depth === 0) return i;
  }
  return -1;
}

/** Split on `sep` at interpolation depth 0 (a `${...:?msg}` or `${...:-a&b}` never splits). */
function splitTopLevel(s, sep) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "$" && s[i + 1] === "{") { depth++; i++; continue; }
    if (s[i] === "}" && depth > 0) { depth--; continue; }
    if (s[i] === sep && depth === 0) { out.push(s.slice(from, i)); from = i + 1; }
  }
  out.push(s.slice(from));
  return out;
}

/**
 * Every password expression carried by a database connection value (AH-C2 F1/F2, fail closed). Finds each `://` anywhere in the value, so a
 * URL wrapped in an outer `${X:-...}` / `${X:+...}` default, a `postgresql+driver://` or `jdbc:postgresql://` scheme and a scheme taken from
 * a variable are all parsed. Scanning is interpolation-depth aware: a `?` or `:` inside `${VAR:?message}` never ends the userinfo or starts the
 * query. Also reads key=value DSNs (`password=...`). `urlLike` reports that a database-looking URL was seen, so the caller can refuse a
 * password variable it could not place. Names only; the returned expressions are hashed or reduced to variable names by the caller.
 */
export function dbPasswordUses(value) {
  const s = String(value ?? "");
  const uses = [];
  let urlLike = false;
  for (const m of s.matchAll(/:\/\//g)) {
    let j = m.index;
    while (j > 0 && /[A-Za-z0-9+.\-_:${}]/.test(s[j - 1])) j--;
    const scheme = s.slice(j, m.index);
    if (!/postgres/i.test(scheme) && !scheme.includes("$")) continue;
    urlLike = true;
    const rest = s.slice(m.index + 3);
    let depth = 0, at = -1, authEnd = -1, q = -1, end = rest.length;
    for (let i = 0; i < rest.length; i++) {
      const c = rest[i];
      if (c === "$" && rest[i + 1] === "{") { depth++; i++; continue; }
      if (c === "}") { if (depth > 0) { depth--; continue; } end = i; break; }
      if (depth !== 0) continue;
      if (c === "#") { end = i; break; }
      if ((c === "/" || c === "?") && authEnd < 0) authEnd = i;
      if (c === "?" && q < 0) q = i;
      if (c === "@" && authEnd < 0 && at < 0) at = i;
    }
    let role = null;
    if (at >= 0) {
      const userinfo = rest.slice(0, at);
      const colon = topLevelColon(userinfo);
      role = (colon >= 0 ? userinfo.slice(0, colon) : userinfo) || null;
      if (colon >= 1 && userinfo.slice(colon + 1)) uses.push({ role, expr: userinfo.slice(colon + 1) });
    }
    if (q >= 0) {
      for (const param of splitTopLevel(rest.slice(q + 1, end), "&")) {
        const eq = param.indexOf("=");
        if (eq > 0 && QUERY_PASSWORD_KEY.test(param.slice(0, eq)) && param.slice(eq + 1)) uses.push({ role, expr: param.slice(eq + 1) });
      }
    }
  }
  for (const m of s.matchAll(/(?:^|[\s;])(?:password|pgpassword|passwd|pwd)\s*=\s*/gi)) {
    const rest = s.slice(m.index + m[0].length);
    const quote = /^['"]/.test(rest) ? rest[0] : "";
    const body = quote ? rest.slice(1) : rest;
    let depth = 0, end = body.length;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (c === "$" && body[i + 1] === "{") { depth++; i++; continue; }
      if (c === "}") { if (depth > 0) { depth--; continue; } end = i; break; }
      if (depth === 0 && (quote ? c === quote : /[\s;]/.test(c))) { end = i; break; }
    }
    const expr = body.slice(0, end);
    const user = /(?:^|[\s;])user(?:name)?\s*=\s*['"]?([^\s;'"]+)/i.exec(s);
    if (expr) uses.push({ role: user ? user[1] : null, expr });
  }
  return { uses, urlLike };
}

function walkStrings(node, visit, pathKey = "") {
  if (node == null) return;
  if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") return visit(pathKey, String(node));
  if (Array.isArray(node)) return node.forEach((x, i) => walkStrings(x, visit, pathKey || String(i)));
  for (const [k, v] of Object.entries(node)) {
    visit(`${k}`, undefined, true);
    walkStrings(v, visit, k);
  }
}

export function checkProfile(root = REPO_ROOT, profileRel = "infra/business-only/profile.json") {
  const findings = [];
  const add = (rule, file, detail) => findings.push({ rule, file, detail });
  const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
  const exists = (rel) => fs.existsSync(path.join(root, rel));

  // AH-C2 C2 F1/F2 + Q-1051: one Postgres password per role. Track every password use in the compose files and refuse a variable (or literal)
  // shared by the postgres superuser and an app role, or across app roles/services/files. Scans compose `environment` only.
  // Covered: POSTGRES(QL)_PASSWORD; user:password@ URLs with ${VAR:?...}, unbraced $VAR and nested defaults; URL query passwords
  // (password/pgpassword/pass); PGPASSWORD and other *PASSWORD/*PASSWD keys (on the postgres service they are superuser-side, so a
  // postgres PGPASSWORD using the superuser variable is not a false positive); literal reuse (SHA-256, never echoed); reuse across files.
  // Not covered (documented in _docs/runbooks/BUSINESS_ONLY_PROFILE.md): literals inside default values (${VAR:-literal}), env files,
  // command/entrypoint arguments, healthcheck commands, and non-compose delivery (host env rendering / secret store). Q-1051: fail closed
  // on YAML merge keys (`<<`), `extends` and non-scalar env values; the superuser variable is refused under any key or URL scheme outside
  // the postgres service; a postgres service may receive a known app-role variable for role provisioning; ALLOW_* flags, boolean-like
  // literals and `${VAR:?message}` text do not count as password uses. Names only; no password value is printed.
  const PASSWORD_KEY = /(?:^|_)(?:PG)?PASS(?:WORD|WD)$/i;
  // Q-1051 L-d / R2 (Q-1056 L1, L2): `ALLOW_*_PASSWORD`-style flags are booleans, not passwords; a boolean-like literal is skipped only for
  // a non-superuser app-side key (a boolean-like literal used by the superuser or in a URL is still a password).
  const FLAG_VALUE = /^(?:true|false|yes|no|on|off|1|0|enabled|disabled)$/i;
  // Q-1051 R2 (Q-1056 M1): the postgres role-provisioning exemption covers ONLY app-role provisioning keys; never POSTGRES*/PG* keys.
  const ROLE_PROVISIONING_KEY = /^(?:CLINIC_APP|PROVIDER_APP)_[A-Z0-9_]*PASS(?:WORD|WD)$/i;
  // ALLOW_*_PASSWORD flags are not passwords (Q-1051 R2 L1); they are not superuser slots either.
  const ALLOW_FLAG_KEY = /(?:^|_)ALLOW_[A-Z0-9_]*PASS(?:WORD|WD)$/i;
  const passwordUses = new Map(); // variable -> { variable, uses }
  const literalUses = new Map(); // sha256(expr) -> { uses }
  const composePassEnv = []; // every compose service environment, for the multi-pass password scan below
  const sameUse = (a, b) => a.file === b.file && a.service === b.service && a.key === b.key && (a.variable ?? "") === (b.variable ?? "") && a.kind === b.kind && (a.role ?? "") === (b.role ?? "");
  const recordPassword = (use) => {
    if (use.variable) {
      if (!passwordUses.has(use.variable)) passwordUses.set(use.variable, { variable: use.variable, uses: [] });
      const g = passwordUses.get(use.variable);
      if (!g.uses.some((u) => sameUse(u, use))) g.uses.push(use);
    } else if (use.expr) {
      const key = createHash("sha256").update(use.expr).digest("hex");
      if (!literalUses.has(key)) literalUses.set(key, { uses: [] });
      const g = literalUses.get(key);
      if (!g.uses.some((u) => sameUse(u, use))) g.uses.push(use);
    }
  };
  const describePasswordUse = (u, withFile) => `${withFile ? `${u.file}: ` : ""}${u.service}.${u.key}${u.role ? ` (${u.role})` : ""}`;
  const notePasswordValue = (file, service, key, value, base) => {
    const refs = varRefsIn(value);
    if (refs.length) for (const variable of refs) recordPassword({ file, service, key, ...base, variable, expr: value });
    else if (value.trim() && !(FLAG_VALUE.test(value.trim()) && base.kind === "app-side")) recordPassword({ file, service, key, ...base, variable: null, expr: value.trim() });
  };
  // Q-1051 (reviewer 314 on PR 1122): the compose password scan runs in passes over every compose environment:
  // 1) URL password positions (app roles) and fail-closed unparsed password variables.
  // 2) PASSWORD_KEY uses: superuser on the postgres service or on POSTGRES(QL)_PASSWORD; app-side elsewhere. ALLOW_*_PASSWORD flags and
  //    boolean-like literal values are not passwords (L-d); a postgres service that receives a known app-role variable for role provisioning
  //    is not superuser/app sharing (L-c). `${VAR:?message}` text is not interpolated (varRefsIn; L-d).
  // 3) F-2: any reference to the variable (or literal) used for POSTGRES(QL)_PASSWORD outside the postgres service is refused, whatever the
  //    key name or URL scheme (for example DB_PASS, DB_SECRET, DB_PASSWORD_FILE, redis://:${B}@).
  const scanComposePasswords = (entries) => {
    const roleVars = new Set();
    const supVars = new Set();
    const supLiteralHashes = new Set();
    const superuserServices = new Set();
    const pending = [];
    for (const { rel, name, envObj, isPostgres } of entries) {
      for (const [key, raw] of Object.entries(envObj)) {
        const value = String(raw ?? "");
        const { uses: urlParts, urlLike } = dbPasswordUses(value);
        for (const u of urlParts) {
          notePasswordValue(rel, name, key, u.expr, { kind: "app-role", role: u.role });
          for (const variable of varRefsIn(u.expr)) roleVars.add(variable);
        }
        if (urlLike) {
          // Fail closed: a password-named variable inside a database URL that no parsed password position accounts for cannot be attributed to a role.
          const placed = new Set(urlParts.flatMap((u) => varRefsIn(u.expr)));
          for (const variable of varRefsIn(value)) if (PASSWORD_NAME.test(variable) && !placed.has(variable)) add("db-password-unparsed", rel, `${name}.${key}: ${variable} appears in a database URL where its role cannot be determined`);
        }
        // Q-1051 R3 (Q-1059 M1/L1): a superuser slot is POSTGRES(QL)_PASSWORD on any service, or any non-provisioning *PASSWORD key on
        // the real database service (profile id `postgres`, e.g. POSTGRESQL_POSTGRES_PASSWORD). Its variables/literals are the superuser set.
        const superSlot = /^POSTGRES(?:QL)?_PASSWORD$/.test(key) || (name === "postgres" && PASSWORD_KEY.test(key) && !ROLE_PROVISIONING_KEY.test(key) && !ALLOW_FLAG_KEY.test(key));
        if (superSlot) {
          superuserServices.add(name);
          const refs = varRefsIn(value);
          for (const variable of refs) supVars.add(variable);
          if (!refs.length && value.trim()) supLiteralHashes.add(createHash("sha256").update(value.trim()).digest("hex"));
        }
        if (PASSWORD_KEY.test(key)) pending.push({ rel, name, key, value, isPostgres, urlParts });
      }
    }
    for (const { rel, name, key, value, isPostgres, urlParts } of pending) {
      if (urlParts.length) continue;
      if (/^POSTGRES(?:QL)?_PASSWORD$/.test(key)) { notePasswordValue(rel, name, key, value, { kind: "superuser", role: null }); continue; }
      const refs = varRefsIn(value);
      if (isPostgres) {
        // L-c (Q-1051 R2 M1): a postgres service receives an app-role variable to provision that role (for example an init script), but the
        // exemption is only for app-role provisioning KEY names; POSTGRES*/POSTGRESQL*/PG* keys and every other key stay superuser-side.
        if (ROLE_PROVISIONING_KEY.test(key) && refs.length && refs.every((v) => roleVars.has(v))) continue;
        notePasswordValue(rel, name, key, value, { kind: "superuser", role: null });
      } else {
        notePasswordValue(rel, name, key, value, { kind: "app-side", role: null });
      }
    }
    for (const { rel, name, envObj } of entries) {
      // Q-1051 R3 (Q-1059 M1): only the real database service (the profile id `postgres`) is exempt from this pass; every other service is
      // scanned, even one that declares POSTGRES_PASSWORD or has a postgres-like image.
      if (name === "postgres") continue;
      for (const [key, raw] of Object.entries(envObj)) {
        const value = String(raw ?? "");
        const refs = varRefsIn(value);
        // passthrough by name (`VAR:` in a map or `- VAR` in a list): the host value is injected, so the name is the reference. Q-1051 R3
        // (Q-1059 L3): an app-role variable passed through by name is tracked too (an app-side use; shared when another service uses it).
        if (!refs.length && value.trim() === "" && (supVars.has(key) || roleVars.has(key))) refs.push(key);
        for (const variable of refs) if (supVars.has(variable) || roleVars.has(variable)) recordPassword({ file: rel, service: name, key, kind: "app-side", role: null, variable, expr: value });
        // a literal superuser password, alone or as the password part of any URL (userinfo including ':' or '/', or a ?password= query)
        const literals = [];
        for (const m of value.matchAll(/[A-Za-z][A-Za-z0-9+.-]*:\/\/([^@\s]*)@/g)) { const cred = m[1]; if (cred.includes(":")) literals.push(cred.slice(cred.indexOf(":") + 1)); }
        for (const m of value.matchAll(/[?&](?:password|passwd|pass|pgpassword|pwd)=([^&\s"'`]+)/gi)) literals.push(m[1]);
        if (!refs.length && value.trim()) literals.push(value.trim());
        for (const lit of literals) if (supLiteralHashes.has(createHash("sha256").update(lit).digest("hex"))) recordPassword({ file: rel, service: name, key, kind: "app-side", role: null, variable: null, expr: lit });
      }
    }
  };
  const isSharedUse = (uses) => {
    const sup = uses.filter((u) => u.kind === "superuser");
    const url = uses.filter((u) => u.kind === "app-role");
    const side = uses.filter((u) => u.kind === "app-side");
    if (sup.length && (url.length || side.length)) return true;
    if (new Set(url.map((u) => `${u.service}:${u.role ?? ""}`)).size > 1) return true;
    if (url.length && side.some((u) => !url.some((v) => v.service === u.service))) return true;
    if (new Set(side.map((u) => u.service)).size > 1) return true;
    return false;
  };
  const emitPasswordFindings = () => {
    for (const g of passwordUses.values()) {
      if (!isSharedUse(g.uses)) continue;
      const withFile = new Set(g.uses.map((u) => u.file)).size > 1;
      const sup = g.uses.some((u) => u.kind === "superuser");
      const other = g.uses.some((u) => u.kind !== "superuser");
      const prefix = sup && other ? `${g.variable} is used for the postgres superuser and an app role` : `${g.variable} is shared across app roles/services`;
      add("shared-db-password", g.uses[0].file, `${prefix}: ${g.uses.map((u) => describePasswordUse(u, withFile)).join(", ")}`);
    }
    for (const g of literalUses.values()) {
      if (!isSharedUse(g.uses)) continue;
      const withFile = new Set(g.uses.map((u) => u.file)).size > 1;
      add("shared-db-password", g.uses[0].file, `one literal password is shared across password roles: ${g.uses.map((u) => describePasswordUse(u, withFile)).join(", ")}`);
    }
  };

  if (!exists(profileRel)) return [{ rule: "profile-missing", file: profileRel, detail: "profile definition not found" }];
  const profile = JSON.parse(read(profileRel));
  const f = profile.forbidden;
  const hostRx = rx(f.hostPatterns), queueRx = rx(f.queuePatterns), pkgRx = rx(f.packagePatterns), imgRx = rx(f.imageNamePatterns);
  const dbSet = new Set(f.databases.map((x) => x.toLowerCase())), roleSet = new Set(f.databaseRoles.map((x) => x.toLowerCase()));
  const idSet = new Set(f.serviceIds.map((x) => x.toLowerCase())), keySet = new Set(f.envKeys);

  const checkValue = (file, key, value) => {
    for (const h of hostsIn(value)) if (hostRx.some((r) => r.test(h))) add("marketplace-host", file, `${key}: ${h}`);
    for (const d of dbNamesIn(key, value)) {
      if (d.startsWith("role:") ? roleSet.has(d.slice(5)) : dbSet.has(d)) add(d.startsWith("role:") ? "marketplace-db-role" : "marketplace-database", file, `${key}: ${d.replace("role:", "")}`);
    }
    if (queueRx.some((r) => r.test(value)) && !hostsIn(value).length && (QUEUEISH.test(key) || /sqs|sns|queue|topic/i.test(value))) add("marketplace-queue", file, `${key}: ${value}`);
    if (idSet.has(String(value).trim().toLowerCase())) add("marketplace-service-id", file, `${key}: ${value}`);
  };
  const checkKey = (file, key) => {
    if (keySet.has(key)) add("marketplace-env-key", file, key);
    if (QUEUEISH.test(key) && queueRx.some((r) => r.test(key))) add("marketplace-queue", file, key);
  };

  // 1. profile definition itself
  const ids = new Set(profile.services.map((s) => s.id));
  for (const s of profile.services) {
    if (idSet.has(s.id.toLowerCase())) add("marketplace-service-id", profileRel, s.id);
    for (const d of s.databases ?? []) if (dbSet.has(d.toLowerCase())) add("marketplace-database", profileRel, `${s.id}: ${d}`);
    for (const p of s.peers ?? []) {
      if (!ids.has(p)) add("peer-not-in-profile", profileRel, `${s.id} -> ${p}`);
      if (idSet.has(p.toLowerCase())) add("marketplace-service-id", profileRel, `${s.id} -> ${p}`);
    }
    for (const pk of s.packages ?? []) if (pkgRx.some((r) => r.test(pk))) add("marketplace-package", profileRel, `${s.id}: ${pk}`);
    if (s.embeddedIn && !ids.has(s.embeddedIn)) add("peer-not-in-profile", profileRel, `${s.id} embeddedIn ${s.embeddedIn}`);
  }
  for (const need of ["clinic-api", "passport", "identity", "pay", "provider-services", "provider-sites", "postgres"]) {
    if (!ids.has(need)) add("minimum-service-missing", profileRel, need);
  }
  if (profile.deploymentProfileEnv?.KIORLY_DEPLOYMENT_PROFILE !== "business-only") add("profile-env-missing", profileRel, "deploymentProfileEnv.KIORLY_DEPLOYMENT_PROFILE must be business-only");

  // 2. env files (KEY=value, comments skipped)
  for (const rel of profile.scan.envFiles ?? []) {
    if (!exists(rel)) { add("scan-file-missing", rel, "env file not found"); continue; }
    const keys = {};
    for (const line of read(rel).split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i < 1) continue;
      const k = t.slice(0, i), v = t.slice(i + 1).replace(/^["']|["']$/g, "");
      keys[k] = v;
      checkKey(rel, k);
      checkValue(rel, k, v);
    }
    if (keys.KIORLY_DEPLOYMENT_PROFILE !== "business-only") add("profile-env-missing", rel, "KIORLY_DEPLOYMENT_PROFILE=business-only is not set");
  }

  // 3. compose files
  for (const rel of profile.scan.composeFiles ?? []) {
    if (!exists(rel)) { add("scan-file-missing", rel, "compose file not found"); continue; }
    const doc = loadYaml(read(rel));
    // Q-1051 F-1: a YAML merge key (`<<`) hides the merged environment from the gate; js-yaml keeps it as a literal `<<` key while Compose
    // merges it. Fail closed on any `<<` key and on `extends` (the gate does not resolve an inherited service definition).
    const mergePaths = [];
    const findMergeKeys = (node, trail) => {
      if (node == null || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach((x, i) => findMergeKeys(x, `${trail}[${i}]`)); return; }
      if (Object.prototype.hasOwnProperty.call(node, "<<")) mergePaths.push(trail || "(root)");
      for (const [k, v] of Object.entries(node)) findMergeKeys(v, trail ? `${trail}.${k}` : k);
    };
    findMergeKeys(doc, "");
    for (const p of mergePaths) add("yaml-merge-key", rel, `${p}: YAML merge key (<<) hides values from the gate; write the keys explicitly`);
    if (Object.prototype.hasOwnProperty.call(doc, "include")) add("compose-include", rel, "top-level include: the gate does not follow included compose files");
    const svcs = doc.services ?? {};
    for (const [name, def] of Object.entries(svcs)) {
      if (idSet.has(name.toLowerCase())) add("marketplace-service-id", rel, name);
      if (!ids.has(name)) add("service-not-in-profile", rel, name);
      if (Object.prototype.hasOwnProperty.call(def, "extends")) add("compose-extends", rel, `${name}: service extends another definition; the gate does not resolve extends`);
      const image = String(def.image ?? "");
      if (image) {
        const repoName = image.replace(/:[^/]*$/, "").replace(/\$\{[^}]*\}\//, "");
        if (imgRx.some((r) => r.test(repoName + ":")) || imgRx.some((r) => r.test(repoName))) add("marketplace-image", rel, `${name}: ${image}`);
      }
      const dep = Array.isArray(def.depends_on) ? def.depends_on : Object.keys(def.depends_on ?? {});
      for (const d of dep) {
        if (idSet.has(d.toLowerCase())) add("marketplace-service-id", rel, `${name} depends_on ${d}`);
        else if (!ids.has(d)) add("service-not-in-profile", rel, `${name} depends_on ${d}`);
      }
      const nets = def.networks && !Array.isArray(def.networks) ? Object.values(def.networks) : [];
      for (const n of nets) for (const a of n?.aliases ?? []) if (idSet.has(String(a).toLowerCase()) || hostRx.some((r) => r.test(a))) add("marketplace-alias", rel, `${name}: ${a}`);
      const envObj = Array.isArray(def.environment) ? Object.fromEntries(def.environment.map((e) => String(e).split(/=(.*)/s).slice(0, 2))) : (def.environment ?? {});
      for (const [k, v] of Object.entries(envObj)) if (v !== null && typeof v === "object") add("env-non-scalar", rel, `${name}.${k}: environment value is not a scalar; the gate cannot read it`);
      const isPostgres = /^postgres(?:ql)?$/i.test(name) || /postgres(?:ql)?(:|@|$)/i.test(String(def.image ?? ""));
      composePassEnv.push({ rel, name, envObj, isPostgres });
      for (const [k, v] of Object.entries(envObj)) { checkKey(rel, k); checkValue(rel, `${name}.${k}`, v ?? ""); }
      for (const k of ["extra_hosts", "command", "entrypoint"]) if (def[k] != null) walkStrings(def[k], (kk, v) => v != null && checkValue(rel, `${name}.${k}`, v));
      if (def.container_name && idSet.has(String(def.container_name).toLowerCase())) add("marketplace-service-id", rel, `${name}: container_name`);
    }
    for (const id of ids) {
      const s = profile.services.find((x) => x.id === id);
      if (!svcs[id] && !s.embeddedIn) add("profile-service-not-in-compose", rel, id);
    }
    if (doc.networks) for (const [n, nd] of Object.entries(doc.networks)) if (nd && nd.internal !== true) add("network-not-internal", rel, n);
  }
  scanComposePasswords(composePassEnv);
  emitPasswordFindings();

  // 4. deploy manifests (infra/config/*.json: env + secrets)
  for (const rel of profile.scan.deployManifests ?? []) {
    if (!exists(rel)) { add("scan-file-missing", rel, "deploy manifest not found"); continue; }
    const m = JSON.parse(read(rel));
    if (m.profile !== "business-only") add("profile-env-missing", rel, 'manifest "profile" must be "business-only"');
    for (const [k, v] of Object.entries(m.env ?? {})) { checkKey(rel, k); checkValue(rel, k, v); }
    for (const [k, ref] of Object.entries(m.secrets ?? {})) { checkKey(rel, k); checkValue(rel, `${k}.secretName`, ref?.secretName ?? ""); checkValue(rel, `${k}.key`, ref?.key ?? ""); }
    for (const [k, v] of Object.entries(m._unresolved_hosts ?? {})) checkValue(rel, `_unresolved_hosts.${k}`, v);
  }

  // 5. package manifests
  for (const rel of profile.scan.packageJson ?? []) {
    if (!exists(rel)) { add("scan-file-missing", rel, "package.json not found"); continue; }
    const pj = JSON.parse(read(rel));
    for (const sect of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      for (const [name, ver] of Object.entries(pj[sect] ?? {})) {
        if (pkgRx.some((r) => r.test(name))) add("marketplace-package", rel, `${sect}: ${name}`);
        if (pkgRx.some((r) => r.test(String(ver)))) add("marketplace-package", rel, `${sect}: ${name}@${ver}`);
      }
    }
  }
  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--root");
  const root = i > 0 ? path.resolve(process.argv[i + 1]) : REPO_ROOT;
  const findings = checkProfile(root);
  if (!findings.length) { console.log(`business-only profile check: OK (${root})`); process.exit(0); }
  for (const x of findings) console.error(`FAIL [${x.rule}] ${x.file}: ${x.detail}`);
  console.error(`business-only profile check: ${findings.length} finding(s)`);
  process.exit(1);
}
