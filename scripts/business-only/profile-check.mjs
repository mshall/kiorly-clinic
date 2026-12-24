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
    const svcs = doc.services ?? {};
    for (const [name, def] of Object.entries(svcs)) {
      if (idSet.has(name.toLowerCase())) add("marketplace-service-id", rel, name);
      if (!ids.has(name)) add("service-not-in-profile", rel, name);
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
