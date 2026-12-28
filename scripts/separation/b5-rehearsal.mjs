#!/usr/bin/env node
// AH-C2 CP-19 / B5: scratch dump, restore and DSN rollback rehearsal.
// Composes restore-verify (dump parse and restore checks), restore-gate (RTO proposal and rollback judge),
// restore-evidence (refuses a scratch result; criterion 13 stays with the verifier) and rr-lib diffEnv (DSN rollback).
// Scratch only: a private Docker Postgres, or an in-memory fixture for the test. Never TEST, LIVE, or a shared database.
//
//   node scripts/separation/b5-rehearsal.mjs --fixture [--alter-one]
//   node scripts/separation/b5-rehearsal.mjs --scratch [--alter-one]
// Exit 0 when 3 of 3 databases match on row count and md5, the rollback restores the pre-switch DSN with 0 diffs,
// and every restore is within the 300 s proposal. Exit 1 on a mismatch. Exit 2 on usage or setup failure.
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { createGunzip, gzipSync } from 'node:zlib';
import { Readable } from 'node:stream';
import { parseDumpLines, compare } from './restore-verify.mjs';
import { REQUIRED_DATABASES, DEFAULT_RTO_MAX_SECONDS, evaluate as evaluateGate } from './restore-gate.mjs';
import { buildEvidence, rowContext } from './restore-evidence.mjs';
import { diffEnv, parseEnv, loadMatrix, checkMatrix } from '../release-rollback/rr-lib.mjs';
import { scratchLabels, labelArgs } from '../ci/docker-scratch-gc.mjs';

export const PROVIDER_RESTORE_BASELINE_SECONDS = 17.17;
export const RTO_PROPOSAL_SECONDS = DEFAULT_RTO_MAX_SECONDS;

const PHYSICAL = {
  platform: 'cursor_b5_platform',
  kiorly_provider: 'cursor_b5_provider',
  kiorly_marketplace: 'cursor_b5_marketplace',
};

export function md5Hex(text) {
  return createHash('md5').update(text).digest('hex');
}

export function fingerprintTable(rows) {
  const ordered = [...rows].map((r) => `${r.id}:${r.note}`).sort();
  return { rows: ordered.length, md5: md5Hex(ordered.join('\n')) };
}

export function compareFingerprints(source, restored) {
  const diffs = [];
  const names = new Set([...Object.keys(source), ...Object.keys(restored)]);
  for (const name of [...names].sort()) {
    const a = source[name];
    const b = restored[name];
    if (!a || !b) { diffs.push(`${name}: missing`); continue; }
    if (a.rows !== b.rows) diffs.push(`${name}: rows ${a.rows} vs ${b.rows}`);
    if (a.md5 !== b.md5) diffs.push(`${name}: md5 differs`);
  }
  return diffs;
}

function serializeEnv(env) {
  const keys = Object.keys(env).sort();
  return keys.map((k) => `${k}=${env[k]}`).join('\n') + (keys.length ? '\n' : '');
}

/** Roll the switched env back from the saved pre-switch snapshot. Switched keys absent from the snapshot stay, so a partial snapshot fails the later diff. */
export function applyRollback(switchedText, snapshotText) {
  if (typeof snapshotText !== 'string' || snapshotText.length === 0) throw new Error('rollback snapshot missing');
  if (typeof switchedText !== 'string' || switchedText.length === 0) throw new Error('switched DSN missing');
  const switched = parseEnv(switchedText);
  const snapshot = parseEnv(snapshotText);
  if (Object.keys(snapshot).length === 0) throw new Error('rollback snapshot empty');
  const rolled = {};
  for (const key of Object.keys(switched)) {
    rolled[key] = Object.prototype.hasOwnProperty.call(snapshot, key) ? snapshot[key] : switched[key];
  }
  for (const key of Object.keys(snapshot)) {
    if (!Object.prototype.hasOwnProperty.call(rolled, key)) rolled[key] = snapshot[key];
  }
  return serializeEnv(rolled);
}

export function rollbackDsn(preSwitchText, switchedText, rolledText) {
  const before = parseEnv(preSwitchText);
  const switched = parseEnv(switchedText);
  const rolled = parseEnv(rolledText);
  const changed = diffEnv(before, switched);
  const diffs = diffEnv(before, rolled);
  return { changed, diffs, restoredText: rolledText, ok: changed.length > 0 && diffs.length === 0 };
}

/** 1-minute load. Unknown or non-finite load fails closed. */
export function loadDecision(load = loadavg()[0]) {
  if (!Number.isFinite(load)) return { start: false, load, reason: 'UNVERIFIED: host load unreadable' };
  if (load >= 60) return { start: false, load, reason: `UNVERIFIED: host load ${load} is not below 60` };
  return { start: true, load, reason: null };
}

function seedRows(dbName) {
  return [
    { id: 1, note: `${dbName}-a` },
    { id: 2, note: `${dbName}-b` },
    { id: 3, note: `${dbName}-c` },
  ];
}

function fixtureDatabases(alterOne) {
  const databases = {};
  for (const name of REQUIRED_DATABASES) {
    const sourceRows = seedRows(name);
    const restoredRows = sourceRows.map((r) => ({ ...r }));
    if (alterOne && name === 'platform') restoredRows[0] = { ...restoredRows[0], note: 'altered' };
    databases[name] = {
      source: { rehearsal_row: fingerprintTable(sourceRows) },
      restored: { rehearsal_row: fingerprintTable(restoredRows) },
      rtoSeconds: 0.01,
      dumpSha256: createHash('sha256').update(name).digest('hex'),
        checks: Array.from({ length: 6 }, (_, i) => ({ name: `fixture-${i}`, ok: !(alterOne && name === 'platform' && i === 1) })),
      tables: { dump: 1, restored: 1 },
      rows: { dump: 3, restored: alterOne && name === 'platform' ? 3 : 3 },
    };
    if (alterOne && name === 'platform') databases[name].rows.restored = 3;
  }
  return databases;
}

function gateInput(databases) {
  return {
    databases: REQUIRED_DATABASES.map((name) => {
      const d = databases[name];
      const diffs = compareFingerprints(d.source, d.restored);
      const equalTables = Object.keys(d.source).filter((t) => d.restored[t] && d.source[t].md5 === d.restored[t].md5 && d.source[t].rows === d.restored[t].rows).length;
      return {
        name,
        dumpKind: 'scratch-fixture',
        dumpSha256: d.dumpSha256,
        skipped: 0,
        rtoSeconds: d.rtoSeconds,
        checks: d.checks,
        tables: d.tables,
        rows: {
          dump: Object.values(d.source).reduce((n, t) => n + t.rows, 0),
          restored: Object.values(d.restored).reduce((n, t) => n + t.rows, 0),
        },
        md5: { checked: Object.keys(d.source).length, equal: equalTables },
        diffs,
      };
    }),
  };
}

export function refuseCriterionEvidence(input) {
  let manifest;
  try { manifest = JSON.parse(readFileSync(new URL('../../_docs/separation/ah-c2-manifest.json', import.meta.url), 'utf8')); }
  catch { return { refused: false, reason: 'manifest unreadable' }; }
  const built = buildEvidence({ ...input, meta: { environment: 'scratch', shaSet: {} } }, { now: new Date(), ctx: rowContext(manifest) });
  const reason = built.ok ? 'scratch result was accepted' : (built.refusals?.[0]?.code ?? 'refused');
  return { refused: built.ok !== true && reason === 'GATE_NOT_PASS_SCOPE', reason };
}

export function judge(databases, dsn, evidence) {
  const equal = REQUIRED_DATABASES.filter((name) => compareFingerprints(databases[name].source, databases[name].restored).length === 0).length;
  const rtoOk = REQUIRED_DATABASES.every((name) => databases[name].rtoSeconds <= RTO_PROPOSAL_SECONDS);
  const checksOk = REQUIRED_DATABASES.every((name) => (databases[name].checks ?? []).length >= 6 && databases[name].checks.every((c) => c.ok === true));
  const gate = evaluateGate(gateInput(databases));
  const matrixErrs = checkMatrix(loadMatrix());
  const ok = equal === REQUIRED_DATABASES.length && dsn.ok && rtoOk && checksOk && evidence.refused && evidence.reason === 'GATE_NOT_PASS_SCOPE' && matrixErrs.length === 0;
  return { ok, equal, of: REQUIRED_DATABASES.length, rtoOk, checksOk, gateVerdict: gate.verdict, matrixOk: matrixErrs.length === 0 };
}

function printReport(databases, dsn, verdict, evidence) {
  for (const name of REQUIRED_DATABASES) {
    const d = databases[name];
    const diffs = compareFingerprints(d.source, d.restored);
    console.log(`${name}: rows+md5 ${diffs.length === 0 ? 'equal' : 'DIFF'} rtoSeconds=${d.rtoSeconds.toFixed(2)} measure=restore-to-verify proposal=${RTO_PROPOSAL_SECONDS} providerBaseline=${PROVIDER_RESTORE_BASELINE_SECONDS}`);
    for (const line of diffs) console.log(`  ${line}`);
  }
  console.log(`equal ${verdict.equal} of ${verdict.of}`);
  console.log(`rollback dsn diffs ${dsn.diffs.length}`);
  console.log(`restore-gate verdict ${verdict.gateVerdict} (scratch dumps are not daily-uploaded; PASS_SCOPE is not claimed)`);
  console.log(`restore-evidence refused scratch: ${evidence.refused} (${evidence.reason})`);
  console.log(`rr-lib matrix check: ${verdict.matrixOk ? 'ok' : 'failed'}`);
}

function runFixture(alterOne) {
  const databases = fixtureDatabases(alterOne);
  const pre = 'DATABASE_URL=postgresql://scratch/cursor_b5_platform\n';
  const switched = 'DATABASE_URL=postgresql://scratch/cursor_b5_platform_restored\n';
  const dsn = rollbackDsn(pre, switched, applyRollback(switched, pre));
  const input = gateInput(databases);
  const evidence = refuseCriterionEvidence(input);
  const verdict = judge(databases, dsn, evidence);
  printReport(databases, dsn, verdict, evidence);
  return verdict.ok ? 0 : 1;
}

function docker(args, opts = {}) {
  const r = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.status !== 0) throw new Error(`docker ${args[0]} failed: ${(r.stderr || r.stdout || '').slice(0, 400)}`);
  return r.stdout;
}

function psql(container, db, sql) {
  return docker(['exec', container, 'psql', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-Atq', '-c', sql]).trim();
}

async function dumpChecks(sqlText, restored) {
  const gz = gzipSync(Buffer.from(sqlText));
  const lines = createInterface({ input: Readable.from(gz).pipe(createGunzip()), crlfDelay: Infinity });
  const parsed = await parseDumpLines(lines);
  const checks = compare(parsed, restored);
  return { checks, dumpSha256: createHash('sha256').update(gz).digest('hex') };
}

function readRestored(container, db) {
  const count = Number(psql(container, db, 'SELECT count(*) FROM rehearsal_row'));
  return {
    tables: [['public.rehearsal_row', String(count)]],
    fk: Number(psql(container, db, "SELECT count(*) FROM pg_constraint WHERE contype = 'f'")),
    unvalidated: Number(psql(container, db, 'SELECT count(*) FROM pg_constraint WHERE NOT convalidated')),
    invalidIndexes: Number(psql(container, db, 'SELECT count(*) FROM pg_index WHERE NOT indisvalid')),
    seqChecked: 0,
    seqBehind: [],
  };
}

async function runScratch(alterOne) {
  const gate = loadDecision();
  if (!gate.start) {
    console.error(`${gate.reason}; scratch restore not started`);
    return 2;
  }
  const container = `cursor-b5-${process.pid}`;
  const volume = `${container}-data`;
  const password = randomBytes(12).toString('hex');
  const dir = mkdtempSync(join(tmpdir(), 'cursor-b5-'));
  try {
    // Labelled named volume (not an anonymous one): swept by scripts/ci/docker-scratch-gc.mjs if this run dies early.
    const labels = labelArgs(scratchLabels('cursor-b5-rehearsal', 2));
    docker(['volume', 'create', ...labels, volume]);
    docker(['run', '-d', '--rm', ...labels, '-v', `${volume}:/var/lib/postgresql/data`, '--name', container, '-e', `POSTGRES_PASSWORD=${password}`, 'postgres:16-alpine']);
    for (let i = 0; i < 40; i++) {
      const ready = spawnSync('docker', ['exec', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atqc', 'select 1'], { encoding: 'utf8' });
      if (ready.status === 0 && ready.stdout.trim() === '1') break;
      spawnSync('sleep', ['0.25']);
      if (i === 39) throw new Error('scratch postgres did not become ready');
    }
    const databases = {};
    for (const name of REQUIRED_DATABASES) {
      const src = PHYSICAL[name];
      const dst = `${src}_restored`;
      if (!/^cursor_b5_[a-z_]+$/.test(src)) throw new Error('refusing a database name outside the scratch prefix');
      docker(['exec', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE ${src}`]);
      docker(['exec', container, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE ${dst}`]);
      psql(container, src, "CREATE TABLE rehearsal_row (id int primary key, note text not null)");
      psql(container, src, `INSERT INTO rehearsal_row (id, note) VALUES (1, '${name}-a'), (2, '${name}-b'), (3, '${name}-c')`);
      const dump = docker(['exec', container, 'pg_dump', '-U', 'postgres', '-d', src, '--no-owner', '--no-acl']);
      writeFileSync(join(dir, `${name}.sql`), dump);
      const started = Date.now();
      const restore = spawnSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', dst, '-v', 'ON_ERROR_STOP=1'], { input: dump, encoding: 'utf8', maxBuffer: 1 << 28 });
      if (restore.status !== 0) throw new Error(`restore failed for ${name}: ${(restore.stderr || '').slice(0, 300)}`);
      if (alterOne && name === 'platform') psql(container, dst, "UPDATE rehearsal_row SET note = 'altered' WHERE id = 1");
      const read = (db) => {
        const rows = psql(container, db, "SELECT id || ':' || note FROM rehearsal_row ORDER BY id").split('\n').filter(Boolean).map((line) => {
          const [id, ...rest] = line.split(':');
          return { id: Number(id), note: rest.join(':') };
        });
        return { rehearsal_row: fingerprintTable(rows) };
      };
      const restoredPrint = read(dst);
      const checked = await dumpChecks(dump, readRestored(container, dst));
      const rtoSeconds = (Date.now() - started) / 1000;
      if (checked.checks.some((c) => c.ok !== true)) {
        for (const c of checked.checks) console.error(`${name} restore-verify ${c.ok ? 'PASS' : 'FAIL'} ${c.name} (${c.detail})`);
      }
      databases[name] = {
        source: read(src),
        restored: restoredPrint,
        rtoSeconds,
        dumpSha256: checked.dumpSha256,
        checks: checked.checks,
        tables: { dump: checked.checks.length ? 1 : 0, restored: 1 },
        rows: { dump: restoredPrint.rehearsal_row.rows, restored: restoredPrint.rehearsal_row.rows },
      };
    }
    const pre = `DATABASE_URL=postgresql://scratch/${PHYSICAL.platform}\n`;
    const switched = `DATABASE_URL=postgresql://scratch/${PHYSICAL.platform}_restored\n`;
    writeFileSync(join(dir, 'dsn.snapshot'), pre);
    writeFileSync(join(dir, 'dsn.env'), switched);
    const switchedNow = readFileSync(join(dir, 'dsn.env'), 'utf8');
    const rolledText = applyRollback(switchedNow, readFileSync(join(dir, 'dsn.snapshot'), 'utf8'));
    writeFileSync(join(dir, 'dsn.env'), rolledText);
    const dsn = rollbackDsn(pre, switchedNow, readFileSync(join(dir, 'dsn.env'), 'utf8'));
    const evidence = refuseCriterionEvidence(gateInput(databases));
    const verdict = judge(databases, dsn, evidence);
    printReport(databases, dsn, verdict, evidence);
    return verdict.ok ? 0 : 1;
  } finally {
    spawnSync('docker', ['rm', '-f', container], { encoding: 'utf8' });
    spawnSync('docker', ['volume', 'rm', '-f', volume], { encoding: 'utf8' });
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function main(argv = process.argv.slice(2)) {
  const alterOne = argv.includes('--alter-one');
  if (argv.includes('--fixture')) return runFixture(alterOne);
  if (argv.includes('--scratch')) return runScratch(alterOne);
  console.error('usage: b5-rehearsal.mjs --fixture|--scratch [--alter-one]');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code)).catch((err) => { console.error(err.message); process.exit(2); });
}
