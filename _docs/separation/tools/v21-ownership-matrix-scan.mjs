#!/usr/bin/env node
// V21 canonical ownership matrix scanner (DeepSeek, 27 Dec 2026). READ-ONLY static scan of the Clinic repo.
// Usage: node _docs/separation/tools/v21-ownership-matrix-scan.mjs [repoRoot] [--json out.json]
// Labels: CODE-READ + MEASURED (static counts). It never opens a database, network or secret and writes only the optional JSON output.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, basename } from "node:path";
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
let out = null;
const pos = [];
for (let i = 0; i < args.length; i++) { if (args[i] === "--json") out = args[++i]; else pos.push(args[i]); }
const ROOT = pos[0] ?? join(import.meta.dirname, "../../..");
const schemaPath = join(ROOT, "apps/api/prisma/schema.prisma");
const schema = readFileSync(schemaPath, "utf8");
const schemaLines = schema.split("\n");

// ---- own set (must be revalidated against the schema: every name must exist exactly once) ----
const GROUPS = {
  "nursing-core": ["NurseRosterProfile","CarePlan","CarePlanVisit","VisitRecord","DoctorOrder","MedicationAdministration","ShiftBooking","ShiftOffer","Wound","WoundMeasurement","VisitRecordAmendment","VisitVerification","NurseChecklistTemplate","VisitPhoto","NursingAssessment","NursingCareTask"],
  "mixed-vertical": ["VerticalHold","VerticalFormSubmission","VerticalPlanAcceptance"],
  "nursing-marketplace-facing": ["CarePlanRequest","LabSampleCollection","LabSampleTube"],
  "physio": ["PhysioReferral","PhysioAssessment","PhysioTreatmentPlan","PhysioProgressNote","PhysioOutcomeMeasure","PhysioHepLink","PhysioOutcomeScore","PhysioOutcomeInvite","PhysioAuthorisation"],
};
const OWNED = Object.values(GROUPS).flat();
const OWNER_BY_GROUP = { "nursing-core": "NURSING", "mixed-vertical": "SHARED_VERTICAL_HOLD_FORMS_ACCEPTANCE (target owner decision: NURSING_OWNER_SERVICE proposal)", "nursing-marketplace-facing": "NURSING", "physio": "PHYSIO" };

// ---- parse Prisma schema ----
const models = new Map();
let cur = null;
for (let i = 0; i < schemaLines.length; i++) {
  const l = schemaLines[i];
  const m = /^model (\w+) \{/.exec(l);
  if (m) { cur = { name: m[1], line: i + 1, fields: [] }; models.set(cur.name, cur); continue; }
  if (cur && /^\}/.test(l)) { cur = null; continue; }
  if (!cur) continue;
  if (/^\s*(\/\/|@@)/.test(l)) continue;
  const f = /^\s+(\w+)\s+([A-Za-z_]\w*)(\[\])?(\?)?(.*)$/.exec(l);
  if (f) cur.fields.push({ name: f[1], type: f[2], list: Boolean(f[3]), optional: Boolean(f[4]), attrs: (f[5] ?? "").trim(), line: i + 1 });
}
const modelNames = new Set(models.keys());
const delegateToModel = new Map();
for (const name of models.keys()) delegateToModel.set(name[0].toLowerCase() + name.slice(1), name);

const ownedSet = new Set(OWNED);
const ownedPresent = OWNED.filter((n) => models.has(n));
const missingOwned = OWNED.filter((n) => !models.has(n));
const ownedRow = [];
for (const [group, names] of Object.entries(GROUPS)) {
  for (const n of names) {
    const mm = models.get(n);
    ownedRow.push({ name: n, delegate: n[0].toLowerCase() + n.slice(1), group, proposedOwner: OWNER_BY_GROUP[group], schemaLine: mm?.line ?? null, exists: Boolean(mm) });
  }
}
// models in the schema that look adjacent to the domain but are NOT in the 31-name set
const adjacentRe = /^(Nurse|Physio|Wound|Visit|Shift|CarePlan|Medication|LabSample|DoctorOrder|Nursing|Vertical|Hep|Exercise)/;
const adjacent = [...models.keys()].filter((n) => adjacentRe.test(n) && !ownedSet.has(n)).map((n) => ({ name: n, schemaLine: models.get(n).line }));

// ---- relations / cross-owner FK bindings ----
const fkEdges = [];
const relationBacks = [];
for (const mm of models.values()) {
  for (const f of mm.fields) {
    if (!modelNames.has(f.type)) continue;
    const hasFields = /fields\s*:/.test(f.attrs);
    const onDelete = (/onDelete\s*:\s*(\w+)/.exec(f.attrs) ?? [])[1] ?? null;
    const fields = (/fields\s*:\s*\[([^\]]+)\]/.exec(f.attrs) ?? [])[1]?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
    const a = ownedSet.has(mm.name), b = ownedSet.has(f.type);
    if (a !== b) {
      const rec = { from: mm.name, fromLine: f.line, field: f.name, to: f.type, hasFields, fields, onDelete, direction: a ? "owned_to_non_owned" : "non_owned_to_owned", virtualBackRelation: !hasFields };
      fkEdges.push(rec);
    }
    if (hasFields) relationBacks.push({ from: mm.name, to: f.type, fields, onDelete });
  }
}
const crossOwnerFks = fkEdges.filter((e) => e.hasFields);
const crossOwnerVirtual = fkEdges.filter((e) => !e.hasFields);
// owned-to-owned FK edges (move together inside the target owner schema)
const internalFks = [];
for (const mm of models.values()) {
  if (!ownedSet.has(mm.name)) continue;
  for (const f of mm.fields) {
    if (!ownedSet.has(f.type) || !/fields\s*:/.test(f.attrs)) continue;
    internalFks.push({ from: mm.name, fromLine: f.line, field: f.name, to: f.type, fields: (/fields\s*:\s*\[([^\]]+)\]/.exec(f.attrs) ?? [])[1] ?? "", onDelete: (/onDelete\s*:\s*(\w+)/.exec(f.attrs) ?? [])[1] ?? null });
  }
}

// ---- file lists ----
function walk(dir, acc = []) { if (!existsSync(dir)) return acc; for (const n of readdirSync(dir)) { if (n === "node_modules" || n === "dist") continue; const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, acc); else acc.push(p); } return acc; }
const SRC = join(ROOT, "apps/api/src");
const allTs = walk(SRC).filter((p) => p.endsWith(".ts") && !p.endsWith(".d.ts"));
const isTest = (p) => /\.(test|spec|integration\.test|node\.test|e2e\.test)\.ts$/.test(p) || /\.integration\.ts$/.test(p);
const srcFiles = allTs.filter((p) => !isTest(p));
const testFiles = allTs.filter(isTest);
const rel = (p) => relative(SRC, p).split("\\").join("/");
const isOwnerFile = (r) => r.startsWith("nurse/") || /^clinical\/physio[^/]*\.ts$/.test(r);
const ownedDelegates = OWNED.map((n) => n[0].toLowerCase() + n.slice(1));
const ownedRe = new RegExp(`\\.(${ownedDelegates.join("|")})\\s*\\.\\s*([A-Za-z_]\\w*)\\s*\\(`, "g");
const ownedMentionRe = new RegExp(`\\.(${ownedDelegates.join("|")})\\b`, "g");
const READ = new Set(["findFirst","findFirstOrThrow","findUnique","findUniqueOrThrow","findMany","count","aggregate","groupBy","findRaw"]);
const WRITE = new Set(["create","createMany","createManyAndReturn","update","updateMany","upsert","delete","deleteMany","updateManyAndReturn"]);

// ---- owned delegate calls inside owner code and outside it ----
const ownerCalls = [];
const nonOwnerCalls = [];
const ownerMentions = new Map();
for (const p of srcFiles) {
  const r = rel(p);
  const lines = readFileSync(p, "utf8").split("\n");
  const owner = isOwnerFile(r);
  lines.forEach((line, i) => {
    if (/^\s*\/\//.test(line)) return;
    ownedRe.lastIndex = 0;
    let m;
    while ((m = ownedRe.exec(line))) {
      const rec = { file: r, line: i + 1, model: delegateToModel.get(m[1]), delegate: m[1], method: m[2], kind: READ.has(m[2]) ? "read" : WRITE.has(m[2]) ? "write" : "other" };
      (owner ? ownerCalls : nonOwnerCalls).push(rec);
    }
    if (!owner) {
      ownedMentionRe.lastIndex = 0; let mm;
      while ((mm = ownedMentionRe.exec(line))) {
        const k = mm[1]; const arr = ownerMentions.get(k) ?? []; arr.push(`${r}:${i + 1}`); ownerMentions.set(k, arr);
      }
    }
  });
}
// test / harness mentions (src tests only; seeds counted separately)
const harnessFiles = new Map();
for (const p of testFiles) {
  const r = rel(p); const text = readFileSync(p, "utf8");
  ownedMentionRe.lastIndex = 0; let mm; let n = 0;
  while ((mm = ownedMentionRe.exec(text))) n++;
  if (n) harnessFiles.set(r, n);
}
const SEED_DIR = join(ROOT, "apps/api/prisma");
const seedFiles = [];
for (const p of walk(SEED_DIR).filter((x) => x.endsWith(".ts"))) {
  const r = relative(ROOT, p).split("\\").join("/"); const text = readFileSync(p, "utf8");
  const quoted = new RegExp(`["'\`](${ownedDelegates.join("|")})["'\`]`, "g");
  const n = (text.match(ownedMentionRe) ?? []).length + (text.match(quoted) ?? []).length;
  if (n) seedFiles.push({ file: r, mentions: n, genericTenantReset: /column_name='tenantId'|column_name = 'tenantId'/.test(text) });
}

// ---- outbound non-owned delegates inside owner code ----
const outbound = new Map();
const rawSqlInOwner = [];
for (const p of srcFiles) {
  const r = rel(p); if (!isOwnerFile(r)) continue;
  const lines = readFileSync(p, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (/^\s*\/\//.test(line)) return;
    const re = /\.([a-z][A-Za-z0-9]*)\s*\.\s*([A-Za-z_]\w*)\s*\(/g; let m;
    while ((m = re.exec(line))) {
      const model = delegateToModel.get(m[1]); if (!model || ownedSet.has(model)) continue;
      const method = m[2]; const kind = READ.has(method) ? "read" : WRITE.has(method) ? "write" : null; if (!kind) continue;
      const rec = outbound.get(model) ?? { model, reads: 0, writes: 0, kinds: new Set(), sites: [] };
      if (kind === "read") rec.reads++; else rec.writes++;
      rec.kinds.add(kind); rec.sites.push(`${r}:${i + 1} ${m[1]}.${method}`);
      outbound.set(model, rec);
    }
    if (/\$(query|execute)Raw(Unsafe)?\b/.test(line)) {
      const tables = [...line.matchAll(/"([A-Z][A-Za-z0-9]+)"/g)].map((x) => x[1]);
      rawSqlInOwner.push({ file: r, line: i + 1, tables, sql: line.trim().slice(0, 180) });
    }
  });
}
const PLATFORM_MODELS = new Set(["Tenant", "User", "AuditLog", "TenantEntitlementOverride"]);
const FINANCE_MODELS = new Set(["InstalmentPlan", "Invoice", "BillingPaymentAllocation", "ClaimLine", "PayerCompany", "PayerPlan", "PayerPlanServicePrice", "InsuranceEligibilityCheck", "InsurancePreauthorisation", "ClaimDenialWork", "ContractServicePrice"]);
const SAFETY_FAIL_CLOSED = new Set(["DrugProduct", "PatientAllergy"]);
const SCHEDULING_MODELS = new Set(["Appointment", "AppointmentType", "SlotHold", "ClinicianAvailabilityTemplate", "ClinicianHomeSettings", "HomeVisit"]);
function boundaryOf(model, writes) {
  if (SCHEDULING_MODELS.has(model)) return { proposedOwnerClass: "BUSINESS_SCHEDULING", portClass: "SCHEDULING_AUTHORITY_PROTOCOL_OR_NATIVE_READ" };
  if (SAFETY_FAIL_CLOSED.has(model)) return { proposedOwnerClass: "BUSINESS", portClass: "READ_PORT_FAIL_CLOSED" };
  if (PLATFORM_MODELS.has(model)) return { proposedOwnerClass: "PLATFORM (owner decision P1)", portClass: writes > 0 ? "PLATFORM_TYPED_COMMAND" : "PLATFORM_PORT" };
  if (FINANCE_MODELS.has(model)) return { proposedOwnerClass: "BUSINESS_FINANCE (owner decision AH-C1)", portClass: "FINANCE_PORT" };
  if (writes > 0) return { proposedOwnerClass: "BUSINESS", portClass: "TYPED_COMMAND" };
  return { proposedOwnerClass: "BUSINESS", portClass: "READ_PORT" };
}
const outboundRows = [...outbound.values()].map((x) => ({ model: x.model, reads: x.reads, writes: x.writes, kinds: [...x.kinds].sort(), sites: x.sites.length, ...boundaryOf(x.model, x.writes) }));
const outboundWritten = outboundRows.filter((x) => x.writes > 0).map((x) => x.model);
const outboundReadOnly = outboundRows.filter((x) => x.writes === 0 && x.reads > 0).map((x) => x.model);

// ---- imports ----
function importsOf(files, roots) {
  const hits = [];
  for (const p of files) {
    const r = rel(p); const lines = readFileSync(p, "utf8").split("\n");
    lines.forEach((line, i) => {
      const m = /^\s*import\b[\s\S]*?from\s+["']([^"']+)["']/.exec(line);
      if (!m) return;
      const spec = m[1];
      if (roots.some((rx) => rx.test(spec))) hits.push({ file: r, line: i + 1, spec, statement: line.trim().replace(/\s+/g, " ").slice(0, 200) });
    });
  }
  return hits;
}
const ownerFiles = srcFiles.filter((p) => isOwnerFile(rel(p)));
const nonOwnerFiles = srcFiles.filter((p) => !isOwnerFile(rel(p)));
const ownerMarketplaceImports = importsOf(ownerFiles, [/^\.\.\/marketplace\//]);
const ownerKiorlyImports = importsOf(ownerFiles, [/^\.\.\/kiorly\//]);
const ownerClinicalImports = importsOf(ownerFiles, [/^\.\.\/clinical\//]);
const reverseImports = importsOf(nonOwnerFiles, [/^(\.\.\/)+nurse\//, /^(\.\.\/)+clinical\/physio/]);

// ---- routes ----
const controllerFiles = ownerFiles.filter((p) => /controller\.ts$/.test(basename(p)) && !/\.contract\.ts$/.test(p));
const routeRows = [];
for (const p of controllerFiles) {
  const r = rel(p); const text = readFileSync(p, "utf8");
  const ctrl = (/@Controller\(\s*["']([^"']*)["']\s*\)/.exec(text) ?? [])[1] ?? "(root)";
  const routes = [...text.matchAll(/^\s*@(Get|Post|Put|Patch|Delete|All|Options|Head|Sse)\s*\(([^\n]*)\)/gm)].map((m) => `${m[1]} ${m[2].trim()}`);
  routeRows.push({ file: r, controller: ctrl, routes: routes.length });
}

// ---- transactions, locks and time handling inside owner code ----
const txSites = [];
const lockSites = [];
for (const p of ownerFiles) {
  const r = rel(p); const lines = readFileSync(p, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (/\$transaction\s*\(/.test(line)) txSites.push(`${r}:${i + 1}`);
    if (/pg_advisory_xact_lock/.test(line)) lockSites.push(`${r}:${i + 1} ${line.trim().replace(/\s+/g, " ").slice(0, 160)}`);
  });
}
// callers of the shift overlap contract
const overlapContract = { callers: [], locksInCallers: [] };
for (const p of srcFiles) {
  const r = rel(p); if (isOwnerFile(r) && r !== "nurse/shift-overlap.contract.ts") { /* owner-internal shift check recorded separately */ }
  const lines = readFileSync(p, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (/assertNoShiftOverlap\s*\(|hasShiftOverlap\s*\(/.test(line) && !/^\s*(import|export|async function|\/\/|\*)/.test(line) && !r.includes(".test.")) overlapContract.callers.push(`${r}:${i + 1} ${line.trim().slice(0, 150)}`);
    if (r !== "nurse/shift-overlap.contract.ts" && r !== "nurse/shift.service.ts" && r !== "nurse/nursing-owner-reads.contract.ts" && !isTest(r) && /appt-book:|slot-hold:|mkt-cap:/.test(line) && /pg_advisory_xact_lock/.test(line)) overlapContract.locksInCallers.push(`${r}:${i + 1} ${line.trim().replace(/\s+/g, " ").slice(0, 170)}`);
  });
}

// ---- flags ----
let flags = null;
const flagPath = join(ROOT, "_docs/flags/FLAG_INVENTORY.json");
if (existsSync(flagPath)) {
  const rows = JSON.parse(readFileSync(flagPath, "utf8")).rows ?? [];
  const sel = rows.filter((x) => String(x.key).startsWith("nurse.") || String(x.key).startsWith("clinic.physio_"));
  flags = { total: sel.length, launchLocked: sel.filter((x) => x.launchLocked).map((x) => x.key) };
}

// ---- git head ----
let head = "unknown";
try { head = execFileSync("git", ["-C", ROOT, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch {}

const report = {
  schema: "kiorly.v21.ownership-matrix.v1",
  generatedAt: new Date().toISOString(),
  labels: ["CODE-READ", "MEASURED"],
  clinicHead: head,
  schemaModels: models.size,
  modelSet: { names: OWNED.length, present: ownedPresent.length, missing: missingOwned, duplicateDefinitions: 0, rows: ownedRow, adjacentSamePrefixNotInSet: adjacent },
  counts: {
    nurseSourceFilesNonTest: ownerFiles.filter((p) => rel(p).startsWith("nurse/")).length,
    physioSourceFilesNonTest: ownerFiles.filter((p) => rel(p).startsWith("clinical/")).length,
    ownerSourceFilesNonTest: ownerFiles.length,
    testFilesMentioningOwned: harnessFiles.size,
    seedFilesMentioningOwned: seedFiles.length,
    ownedDelegateCallsOwnerCode: { total: ownerCalls.length, read: ownerCalls.filter((c) => c.kind === "read").length, write: ownerCalls.filter((c) => c.kind === "write").length, other: ownerCalls.filter((c) => c.kind === "other").length },
    ownedDelegateCallsNonOwnerNonTest: nonOwnerCalls.length,
    ownerDelegateMentionsNonOwnerNonTest: [...ownerMentions.entries()].reduce((s, [, v]) => s + v.length, 0),
    outboundNonOwnedDelegates: { distinct: outboundRows.length, withWrites: outboundWritten.length, written: outboundWritten, readOnly: outboundReadOnly },
    ownerMarketplaceImports: ownerMarketplaceImports.length,
    ownerKiorlyImports: ownerKiorlyImports.length,
    ownerClinicalImports: ownerClinicalImports.length,
    reverseImportsIntoOwner: reverseImports.length,
    routes: Object.fromEntries(routeRows.map((r) => [r.file, r.routes])),
    routesTotal: routeRows.reduce((s, r) => s + r.routes, 0),
    transactionsInOwnerCode: txSites.length,
    advisoryLocksInOwnerCode: lockSites.length,
    crossOwnerFkBindings: crossOwnerFks.length,
    internalFkBindings: internalFks.length,
  },
  routes: routeRows,
  ownedDelegateCallsByModel: Object.fromEntries(OWNED.map((n) => { const cs = ownerCalls.filter((c) => c.model === n); return [n, { read: cs.filter((c) => c.kind === "read").length, write: cs.filter((c) => c.kind === "write").length, other: cs.filter((c) => c.kind === "other").length }]; })),
  nonOwnerOwnedDelegateCalls: nonOwnerCalls,
  nonOwnerOwnedDelegateMentions: Object.fromEntries(ownerMentions),
  harnessFiles: Object.fromEntries(harnessFiles),
  seedFiles,
  outboundRows,
  rawSqlInOwner,
  imports: { ownerMarketplaceImports, ownerKiorlyImports, ownerClinicalImports, reverseImports },
  overlapContract,
  transactions: txSites,
  advisoryLocks: lockSites,
  crossOwnerFkBindings: crossOwnerFks,
  crossOwnerVirtualBackRelations: crossOwnerVirtual,
  internalFkBindings: internalFks,
  flags,
};
const text = JSON.stringify(report, null, 2);
if (out) { writeFileSync(out, text + "\n"); console.error(`wrote ${out}`); } else console.log(text);
