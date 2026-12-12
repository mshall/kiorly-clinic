#!/usr/bin/env node
/**
 * G-P1-01: the Clinic's copies of the contract event schemas (openapi/events) are regenerated from the VENDORED @kiorex/contracts
 * (vendor/kiorex-contracts-<v>.tgz, pinned in apps/api/package.json), byte for byte. Copied: every schema already here, every event the
 * index lists with producer kiorly-clinic, and the inbound events the Clinic consumes. Writes CONTRACTS_VERSION.
 * Usage: node scripts/sync-contract-events.mjs [--check]   (--check exits 1 when a copy differs, CI-friendly)
 */
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const api = join(here, "..");
const require = createRequire(join(api, "package.json"));
const pkgDir = dirname(require.resolve("@kiorex/contracts/package.json"));
const version = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")).version;
const srcDir = join(pkgDir, "events");
const outDir = join(api, "openapi", "events");
const index = JSON.parse(readFileSync(join(srcDir, "index.json"), "utf8"));

/** Inbound events the Clinic consumes (lab relay, eRx notices) beyond those it produces. */
export const CONSUMED = ["LabOrderStatusChanged", "LabResultReleased", "LabStructuredResultsShared", "LabCriticalEscalated", "LabReportRevoked", "LabReportCorrected", "PrescriptionClarificationRequested"];
/** Shared events the Clinic is a listed producer of (index `producers`), beyond those it owns. */
export const CO_PRODUCED = ["ProviderCredentialStatusChanged"];

const wanted = new Set(["envelope"]);
for (const f of readdirSync(outDir)) if (f.endsWith(".schema.json")) wanted.add(f.replace(/\.schema\.json$/, ""));
for (const e of index.events) if (e.producer === "kiorly-clinic") wanted.add(e.file);
for (const t of [...CONSUMED, ...CO_PRODUCED]) { const e = index.events.find((x) => x.type === t); if (e) wanted.add(e.file); }

const check = process.argv.includes("--check");
let drift = 0;
for (const name of [...wanted].sort()) {
  const from = join(srcDir, `${name}.schema.json`);
  const to = join(outDir, `${name}.schema.json`);
  if (!existsSync(from)) { console.error(`not in @kiorex/contracts ${version}: ${name}`); drift++; continue; }
  const same = existsSync(to) && readFileSync(to).equals(readFileSync(from));
  if (same) continue;
  drift++;
  if (check) console.error(`differs from @kiorex/contracts ${version}: ${name}`);
  else copyFileSync(from, to);
}
const stamp = join(outDir, "CONTRACTS_VERSION");
if (!existsSync(stamp) || readFileSync(stamp, "utf8").trim() !== version) {
  if (check) { console.error(`CONTRACTS_VERSION is not ${version}`); drift++; } else writeFileSync(stamp, `${version}\n`);
}
if (check && drift) process.exit(1);
console.log(`${check ? "checked" : "synced"} ${wanted.size} schemas against @kiorex/contracts ${version}${check ? "" : ` (${drift} updated)`}`);
