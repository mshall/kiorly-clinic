#!/usr/bin/env node
// Q-504 (ruling R9 section 3 items 1-4): snapshot identity-record writer for the BEFORE restore step.
// Writes `evidence/snapshot-<stamp>.json` containing ONLY non-identifying metadata: database/environment labels (strict charsets),
// schema and migration versions, per-table integer row counts + digest, and the three restore prerequisite checks recorded AS DATA:
//   1. role/ownership handling for plain SQL dump (no owner or grant lines applied blindly),
//   2. 100 GiB free-disk gate,
//   3. `postgres:16-alpine` against dump `16.16` version pin.
// Thresholds and version pins are code constants, NEVER read from the input file. Prerequisite failures do NOT refuse the record: they are
// recorded in `checks[]` with `ok:false` and `restoreReady:false` so a failed restore prerequisite is visible evidence. Malformed identity
// fields (negative/non-integer table counts, bad timestamps, non-token versions) refuse with fixed error codes and write NOTHING.
// Every label is `UNVERIFIED_UNTIL_RESTORE`; this tool never marks C9, C10 or C12 MET. No database, network, AWS or Docker call is made here.
//
// Usage:
//   node scripts/separation/snapshot-identity-record.mjs write --input record-input.json [--evidence-dir evidence] [--require-ready]
//     exit 0 written; exit 1 refused (duplicate stamp overwrite never replaces existing file) or --require-ready with restoreReady=false (file still written);
//     exit 2 usage or invalid/unreadable identity input (nothing written).
//   node scripts/separation/snapshot-identity-record.mjs validate <snapshot-json-file>   exit 0 valid, 1 invalid content, 2 unreadable/usage.

import { chmodSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonical, sha256hex } from './identity-consent-seed.mjs';

export const TOOL_ID = 'snapshot-identity-record';
export const RECORD_SCHEMA = 'snapshot-identity-record/1';
export const TOOL_VERSION = '1.0.0-q504';
export const MIN_FREE_DISK_GIB = 100;
export const REQUIRED_IMAGE = 'postgres:16-alpine';
export const REQUIRED_DUMP_VERSION = '16.16';
export const ROLE_MODES_OK = Object.freeze(['no-owner-no-acl', 'explicit-role-map']);
export const CHECK_NAMES = Object.freeze(['role-ownership-handling', 'free-disk-floor', 'engine-version-pin']);
export const EVIDENCE_LABEL = 'UNVERIFIED_UNTIL_RESTORE';

const DB_RE = /^[a-z0-9_]{1,64}$/;
const ENV_RE = /^[A-Z0-9_]{2,40}$/;
const VERSION_TOKEN_RE = /^[A-Za-z0-9_.:+/-]{1,128}$/;
const MIG_TOKEN_RE = /^[A-Za-z0-9_.:-]{1,128}$/;
const TABLE_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;

export function stampOf(iso) {
  const d = new Date(iso);
  if (!(d instanceof Date) || !Number.isFinite(d.getTime())) throw new Error('invalid timestamp');
  const base = d.toISOString().slice(0, 19).replace(/[-:]/g, '');
  return `${base}Z`;
}

export function evaluateRestorePrerequisites(p) {
  const pr = isObj(p) ? p : {};
  const rh = isObj(pr.roleHandling) ? pr.roleHandling : {};
  const modeRaw = rh.mode;
  const modeOk = typeof modeRaw === 'string' && ROLE_MODES_OK.includes(modeRaw);
  const modeLabel = modeOk ? modeRaw : 'unrecognized';
  const cOk = isNonNegInt(rh.blindlyAppliedOwnerOrGrantCount);
  const cCount = cOk ? rh.blindlyAppliedOwnerOrGrantCount : -1;
  const countOk = cOk && cCount === 0;
  const roleDetails = { mode: modeLabel, modeOk, blindlyAppliedOwnerOrGrantCount: cCount, countOk };

  const fd = isObj(pr.freeDisk) ? pr.freeDisk : {};
  const diskNumOk = typeof fd.availableGiB === 'number' && Number.isFinite(fd.availableGiB) && fd.availableGiB >= 0;
  const avail = diskNumOk ? fd.availableGiB : null;
  const diskDetails = { availableGiB: avail, thresholdGiB: MIN_FREE_DISK_GIB };

  const ev = isObj(pr.engineVersion) ? pr.engineVersion : {};
  const imageOk = ev.image === REQUIRED_IMAGE;
  const dumpVersionOk = ev.dumpVersion === REQUIRED_DUMP_VERSION;
  const engDetails = { imageOk, dumpVersionOk, requiredImage: REQUIRED_IMAGE, requiredDumpVersion: REQUIRED_DUMP_VERSION };

  return [
    { name: CHECK_NAMES[0], ok: modeOk && countOk, details: roleDetails },
    { name: CHECK_NAMES[1], ok: avail !== null && avail >= MIN_FREE_DISK_GIB, details: diskDetails },
    { name: CHECK_NAMES[2], ok: imageOk && dumpVersionOk, details: engDetails },
  ];
}

function checkOkFromDetails(c) {
  const d = c?.details;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  if (c.name === CHECK_NAMES[0]) {
    const ks = Object.keys(d).sort();
    if (ks.join(',') !== ['blindlyAppliedOwnerOrGrantCount', 'countOk', 'mode', 'modeOk'].sort().join(',')) return null;
    if (!(ROLE_MODES_OK.includes(d.mode) || d.mode === 'unrecognized') || typeof d.modeOk !== 'boolean' || typeof d.countOk !== 'boolean') return null;
    if (d.modeOk !== ROLE_MODES_OK.includes(d.mode)) return null;
    if (!Number.isSafeInteger(d.blindlyAppliedOwnerOrGrantCount)) return null;
    const expectedCountOk = d.blindlyAppliedOwnerOrGrantCount >= 0 && d.blindlyAppliedOwnerOrGrantCount === 0;
    if (d.countOk !== expectedCountOk) return null;
    if (d.countOk !== (d.blindlyAppliedOwnerOrGrantCount === 0)) return null;
    return d.modeOk && d.countOk;
  }
  if (c.name === CHECK_NAMES[1]) {
    if (Object.keys(d).sort().join(',') !== ['availableGiB', 'thresholdGiB'].sort().join(',')) return null;
    if (d.thresholdGiB !== MIN_FREE_DISK_GIB) return null;
    if (d.availableGiB === null) return false;
    if (typeof d.availableGiB !== 'number' || !Number.isFinite(d.availableGiB) || d.availableGiB < 0) return null;
    return d.availableGiB >= d.thresholdGiB;
  }
  if (c.name === CHECK_NAMES[2]) {
    if (Object.keys(d).sort().join(',') !== ['dumpVersionOk', 'imageOk', 'requiredDumpVersion', 'requiredImage'].sort().join(',')) return null;
    if (typeof d.imageOk !== 'boolean' || typeof d.dumpVersionOk !== 'boolean') return null;
    if (d.requiredImage !== REQUIRED_IMAGE || d.requiredDumpVersion !== REQUIRED_DUMP_VERSION) return null;
    return d.imageOk && d.dumpVersionOk;
  }
  return null;
}

export function buildSnapshotIdentityRecord(input) {
  const errors = [];
  if (!isObj(input)) return { ok: false, errors: ['INPUT_NOT_OBJECT'], record: null };
  if (typeof input.database !== 'string' || !DB_RE.test(input.database)) errors.push('DATABASE_INVALID');
  let capturedAtUtc = null, stamp = null;
  if (typeof input.capturedAtUtc !== 'string' || !ISO_UTC_RE.test(input.capturedAtUtc) || !Number.isFinite(Date.parse(input.capturedAtUtc))) {
    errors.push('CAPTURED_AT_INVALID');
  } else {
    capturedAtUtc = new Date(input.capturedAtUtc).toISOString();
    stamp = stampOf(capturedAtUtc);
  }
  if (typeof input.environment !== 'string' || !ENV_RE.test(input.environment)) errors.push('ENVIRONMENT_INVALID');
  if (typeof input.schemaVersion !== 'string' || !VERSION_TOKEN_RE.test(input.schemaVersion)) errors.push('SCHEMA_VERSION_INVALID');
  if (typeof input.migrationVersion !== 'string' || !MIG_TOKEN_RE.test(input.migrationVersion)) errors.push('MIGRATION_VERSION_INVALID');
  if (!isNonNegInt(input.migrationCount)) errors.push('MIGRATION_COUNT_INVALID');

  const t = input.tables;
  if (!isObj(t)) {
    errors.push('TABLES_INVALID');
  } else {
    const keys = Object.keys(t);
    if (keys.length === 0 || keys.length > 5000) errors.push('TABLES_COUNT_INVALID');
    for (const k of keys) {
      if (!TABLE_KEY_RE.test(k) || FORBIDDEN_KEYS.has(k)) { errors.push('TABLE_KEY_INVALID'); break; }
    }
    if (!errors.includes('TABLE_KEY_INVALID')) {
      for (const k of keys) {
        if (!isNonNegInt(t[k])) { errors.push('TABLE_ROW_COUNT_INVALID'); break; }
      }
    }
  }
  if (errors.length) return { ok: false, errors: [...new Set(errors)].sort(), record: null };

  const sortedTables = {};
  for (const k of Object.keys(t).sort()) sortedTables[k] = t[k];
  let totalRows = 0;
  for (const v of Object.values(sortedTables)) {
    totalRows += v;
    if (!Number.isSafeInteger(totalRows)) return { ok: false, errors: ['TOTAL_ROWS_OVERFLOW'], record: null };
  }
  const checks = evaluateRestorePrerequisites(input.prerequisites);
  const restoreReady = checks.every((c) => c.ok === true);
  const record = {
    tool: TOOL_ID,
    version: TOOL_VERSION,
    schema: RECORD_SCHEMA,
    database: input.database,
    environment: input.environment,
    capturedAtUtc,
    stamp,
    evidenceLabel: EVIDENCE_LABEL,
    schemaVersion: input.schemaVersion,
    migrationVersion: input.migrationVersion,
    migrationCount: input.migrationCount,
    tables: sortedTables,
    tableCount: Object.keys(sortedTables).length,
    totalRows,
    tablesDigest: sha256hex(canonical(sortedTables)),
    checks,
    restoreReady,
    note: 'Schema/migration versions and per-table row counts only; restore prerequisites recorded as data. UNVERIFIED until run on restore; C9/C10 NOT MET here.',
  };
  return { ok: true, errors: [], record };
}

export function validateSnapshotIdentityRecord(r) {
  if (!isObj(r)) return false;
  if (r.tool !== TOOL_ID || r.version !== TOOL_VERSION || r.schema !== RECORD_SCHEMA || r.evidenceLabel !== EVIDENCE_LABEL) return false;
  if (typeof r.database !== 'string' || !DB_RE.test(r.database)) return false;
  if (typeof r.environment !== 'string' || !ENV_RE.test(r.environment)) return false;
  if (typeof r.capturedAtUtc !== 'string' || !ISO_UTC_RE.test(r.capturedAtUtc) || !Number.isFinite(Date.parse(r.capturedAtUtc))) return false;
  let expectedStamp;
  try { expectedStamp = stampOf(r.capturedAtUtc); } catch { return false; }
  if (r.stamp !== expectedStamp) return false;
  if (typeof r.schemaVersion !== 'string' || !VERSION_TOKEN_RE.test(r.schemaVersion)) return false;
  if (typeof r.migrationVersion !== 'string' || !MIG_TOKEN_RE.test(r.migrationVersion)) return false;
  if (!isNonNegInt(r.migrationCount)) return false;
  if (!isObj(r.tables)) return false;
  const keys = Object.keys(r.tables);
  if (keys.length === 0 || keys.length > 5000) return false;
  if (keys.some((k, i) => k !== [...keys].sort()[i])) return false;
  let sum = 0;
  for (const k of keys) {
    if (!TABLE_KEY_RE.test(k) || FORBIDDEN_KEYS.has(k) || !isNonNegInt(r.tables[k])) return false;
    sum += r.tables[k];
    if (!Number.isSafeInteger(sum)) return false;
  }
  if (r.tableCount !== keys.length || r.totalRows !== sum) return false;
  if (typeof r.tablesDigest !== 'string' || r.tablesDigest !== sha256hex(canonical(r.tables))) return false;
  if (typeof r.restoreReady !== 'boolean' || !Array.isArray(r.checks) || r.checks.length !== CHECK_NAMES.length) return false;
  for (let i = 0; i < CHECK_NAMES.length; i++) {
    const c = r.checks[i];
    if (!isObj(c) || c.name !== CHECK_NAMES[i] || typeof c.ok !== 'boolean') return false;
    if (Object.keys(c).sort().join(',') !== ['details', 'name', 'ok'].join(',')) return false;
    const expOk = checkOkFromDetails(c);
    if (expOk === null || expOk !== c.ok) return false;
  }
  if (r.restoreReady !== r.checks.every((c) => c.ok === true)) return false;
  return true;
}

export function recordFileName(rec) {
  return `snapshot-${rec.stamp}.json`;
}

export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const [cmd, ...rest] = argv;
  const arg = (n) => { const i = rest.indexOf(n); return i >= 0 ? rest[i + 1] : undefined; };
  if (cmd === 'write') {
    const inFile = arg('--input');
    if (!inFile || inFile.startsWith('-')) { io.err('usage: write --input file.json [--evidence-dir dir] [--require-ready]'); return 2; }
    const evDir = arg('--evidence-dir') ?? 'evidence';
    if (typeof evDir !== 'string' || !evDir || evDir.startsWith('-')) { io.err('--evidence-dir needs a directory path'); return 2; }
    const requireReady = rest.includes('--require-ready');
    let input;
    try { input = JSON.parse(readFileSync(inFile, 'utf8')); } catch { io.err('input file unreadable or not valid JSON'); return 2; }
    const built = buildSnapshotIdentityRecord(input);
    if (!built.ok) { io.err(`input refused: ${built.errors.join(',')}`); return 2; }
    const rec = built.record;
    const fileName = recordFileName(rec);
    const target = join(resolve(evDir), fileName);
    const text = `${JSON.stringify(rec, null, 2)}\n`;
    try {
      mkdirSync(resolve(evDir), { recursive: true, mode: 0o700 });
      writeFileSync(target, text, { flag: 'wx', mode: 0o600 });
      chmodSync(target, 0o600);
    } catch (e) {
      if (e && e.code === 'EEXIST') { io.out(`${JSON.stringify({ written: false, reasonCode: 'EXISTS', fileName, restoreReady: rec.restoreReady })}\n`); return 1; }
      io.err('write failed (nothing replaced)'); return 1;
    }
    const sha256 = sha256hex(readFileSync(target));
    io.out(`${JSON.stringify({ written: true, fileName, sha256, restoreReady: rec.restoreReady, failedChecks: rec.checks.filter((c) => !c.ok).map((c) => c.name) })}\n`);
    return requireReady && !rec.restoreReady ? 1 : 0;
  }
  if (cmd === 'validate') {
    const f = rest[0];
    if (!f || f.startsWith('-') || rest.length !== 1) { io.err('usage: validate <snapshot-json-file>'); return 2; }
    let parsed;
    try { parsed = JSON.parse(readFileSync(f, 'utf8')); } catch { io.err('file unreadable or invalid JSON'); return 2; }
    const valid = validateSnapshotIdentityRecord(parsed);
    io.out(`${JSON.stringify({ valid, fileName: recordFileNameSafe(parsed) })}\n`);
    return valid ? 0 : 1;
  }
  io.err('usage: write --input file.json [--evidence-dir dir] [--require-ready] | validate <file>');
  return 2;
}

function recordFileNameSafe(r) {
  try { return isObj(r) && typeof r.stamp === 'string' ? `snapshot-${r.stamp}.json` : null; } catch { return null; }
}

function isDirectRun() {
  if (!process.argv[1]) return false;
  try { return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]); } catch { return false; }
}
if (isDirectRun()) process.exitCode = main();
