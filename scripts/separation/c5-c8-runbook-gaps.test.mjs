// Q-360 / Q-361 / Q-363 (Q-354 G1, G2, G4): offline guards for the C5/C8 runbook gap fixes.
// Pure file reads, `bash -n`, and one run of the extracted read-only `tables` view against a fake `docker`/`psql`:
// no AWS, no tofu apply, no database, no network. The TEST document only takes effect after a coordinator-window tofu apply.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { INFRA_TABLES, parseTableListText } from './catalog-ownership-diff.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const roles = join(root, 'infra/tofu/live/staging/frankfurt/agent-roles');
const tf = readFileSync(join(roles, 'dbsplit.tf'), 'utf8');
const c5 = readFileSync(join(root, '_docs/separation/C5_WINDOW_RUNBOOK_2026-12-28.md'), 'utf8');
const c8 = readFileSync(join(root, '_docs/separation/C8_WINDOW_RUNBOOK_2026-12-28.md'), 'utf8');

// The Terraform heredoc is indented; Terraform's `<<-SH` strips the common four-space indent.
function readScript() {
  const m = tf.match(/\n  split_read_script = <<-SH\n([\s\S]*?)\n  SH\n/);
  assert.ok(m, 'split_read_script heredoc found in dbsplit.tf');
  return m[1].split('\n').map((line) => line.replace(/^    /, '')).join('\n');
}
const readScriptSource = readScript();
const fill = (source, view, name) => source.replaceAll('{{view}}', view).replaceAll('{{name}}', name);

const ROWS = ['Account', 'VerticalBooking', '_prisma_migrations'];

// Run the exact shell of the read document with a fake `docker` function: its `ps` answer finds the container, its
// `exec` answer records the psql argv + PGOPTIONS and prints headerless names exactly as `psql -X -A -t -F '|' -c` would.
function runRead(view, name) {
  const dir = mkdtempSync(join(tmpdir(), 'c5-tables-'));
  const log = join(dir, 'docker.log');
  const script = join(dir, 'read.sh');
  const wrapper = [
    '#!/usr/bin/env bash',
    'docker() {',
    '  if [ "$1" = "ps" ]; then',
    "    printf '%s\\n' 'CONTAINER ID   IMAGE   COMMAND   CREATED   STATUS   PORTS   NAMES' 'abc123   postgres:16   x   y   Up   z   kx-test-postgres-1'",
    '    return 0',
    '  fi',
    '  if [ "$1" = "exec" ]; then',
    '    printf \'%s\\n\' "$*" >> "$DOCKER_LOG"',
    '    printf \'PGOPTIONS=%s\\n\' "${PGOPTIONS:-}" >> "$DOCKER_LOG"',
    `    printf '%s\\n' ${ROWS.map((r) => `'${r}'`).join(' ')}`,
    '    return 0',
    '  fi',
    '  return 0',
    '}',
    fill(readScriptSource, view, name),
  ].join('\n');
  writeFileSync(script, wrapper);
  const r = spawnSync('bash', [script], { env: { ...process.env, DOCKER_LOG: log }, encoding: 'utf8' });
  let logText = '';
  try { logText = readFileSync(log, 'utf8'); } catch { /* no exec call happened */ }
  rmSync(dir, { recursive: true, force: true });
  return { ...r, log: logText };
}

test('Q-360: the read document keeps the three write-document names; only the read document accepts platform', () => {
  assert.match(tf, /split_names_pattern = "\^\(kiorly_provider\|kiorly_marketplace\|kiorly_platform\)\$"/);
  assert.match(tf, /split_read_names_pattern = "\^\(kiorly_provider\|kiorly_marketplace\|kiorly_platform\|platform\)\$"/);
  assert.match(tf, /case "\$N" in kiorly_provider\|kiorly_marketplace\|kiorly_platform\) ;; \*\) echo "refused: name not in the allowlist"; exit 2;; esac/, 'create-db / append-host-list prelude stays three-name');
  assert.equal((tf.match(/allowedPattern = local\.split_names_pattern/g) ?? []).length, 2, 'create-db and append-host-list keep the write allowlist');
  assert.equal((tf.match(/allowedPattern = local\.split_read_names_pattern/g) ?? []).length, 1, 'only db_split_read uses the read allowlist');
  const readRes = tf.match(/resource "aws_ssm_document" "db_split_read" \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(readRes, 'db_split_read resource found');
  assert.match(readRes, /name            = "kiorly-test-db-split-read"/);
  assert.match(readRes, /\|tables\|specialtycounts\|specialtycolumns\)\$"/, 'view allowedPattern includes tables and the Q-751 counts views');
  assert.match(readRes, /description = "[^"]*tables[^"]*"/, 'view description mentions tables');
  assert.match(readRes, /allowedPattern = local\.split_read_names_pattern/);
});

test('Q-360: read script accepts platform, rejects any other name, is read-only and defines the tables view', () => {
  assert.match(readScriptSource, /case "\$N" in kiorly_provider\|kiorly_marketplace\|kiorly_platform\|platform\)/);
  assert.match(readScriptSource, /PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=20000'/);
  const branch = readScriptSource.match(/^\s*tables\) ([^\n]*);;\s*$/m)?.[1];
  assert.ok(branch, 'tables) branch present');
  assert.match(branch, /^P "\$N" "select tablename from pg_tables where schemaname='public' order by 1"$/);
  assert.doesNotMatch(branch, /\b(insert|update|delete|alter|create|drop|truncate|copy)\b/i);
  const filled = fill(readScriptSource, 'tables', 'kiorly_marketplace');
  const syntax = spawnSync('bash', ['-n'], { input: filled, encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr);
});

test('Q-360: view=tables prints headerless one-name-per-line output accepted by catalog-ownership-diff --tables', () => {
  const r = runRead('tables', 'kiorly_marketplace');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, ROWS.join('\n') + '\n', 'exactly one table name per line, no header, no separator');
  assert.match(r.log, /^exec -i -e PGOPTIONS kx-test-postgres-1 psql -U postgres -d kiorly_marketplace -X -A -t -F \| -c select tablename from pg_tables where schemaname='public' order by 1$/m);
  assert.match(r.log, /^PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=20000$/m);
  const names = parseTableListText(r.stdout);
  assert.deepEqual(names, [...ROWS].sort());
  assert.deepEqual(names.filter((n) => !INFRA_TABLES.includes(n)), ['Account', 'VerticalBooking'], 'the Prisma ledger row is tolerated then excluded by the diff');
});

test('Q-360: name=platform, kiorly_provider and kiorly_platform reach the tables view read-only; unknown names are refused', () => {
  for (const name of ['platform', 'kiorly_provider', 'kiorly_platform']) {
    const r = runRead('tables', name);
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    assert.equal(r.stdout, ROWS.join('\n') + '\n');
    assert.match(r.log, new RegExp(`^exec .* psql -U postgres -d ${name} -X -A -t `, 'm'));
  }
  for (const name of ['evil', 'platform;drop', '']) {
    const r = runRead('tables', name);
    assert.equal(r.status, 2, `${name}: must be refused before any docker call`);
    assert.match(r.stdout, /refused: name not in the allowlist/);
    assert.equal(r.log, '', 'no psql/docker exec call for a refused name');
  }
});

test('Q-360: C5 names the exact runnable read view, output format and its apply precondition', () => {
  assert.match(c5, /kiorly-test-db-split-read/);
  assert.match(c5, /view=tables/);
  for (const name of ['kiorly_marketplace', 'platform', 'kiorly_provider']) assert.match(c5, new RegExp(`name=${name}`));
  assert.match(c5, /one table name per line/i);
  assert.match(c5, /headerless|no header/i);
  assert.match(c5, /sorted/i);
  assert.match(c5, /_prisma_migrations/);
  assert.match(c5, /applied on TEST/i, 'the runbook states the document must be applied before the view exists');
  assert.doesNotMatch(c5, /through the existing read document, `view=` per the B4 runbook/, 'the old unnamed pointer is gone');
});

test('Q-361: every C5 parity invocation carries P5_SOURCE_URL and P5_TARGET_URL and names what each points at', () => {
  const lines = c5.split('\n').filter((line) => line.includes('vertical-booking-p5-parity.mjs --env test'));
  assert.ok(lines.length >= 3, `expected the §1 support row and both §4 parity steps, found ${lines.length}`);
  for (const line of lines) {
    assert.match(line, /P5_SOURCE_URL=/, `missing P5_SOURCE_URL: ${line.slice(0, 160)}`);
    assert.match(line, /P5_TARGET_URL=/, `missing P5_TARGET_URL: ${line.slice(0, 160)}`);
  }
  assert.match(c5, /P5_FACTS_URL/);
  assert.match(c5, /Marketplace database holding the copy/i);
  assert.match(c5, /Provider database that owns the table/i);
  assert.match(c5, /exit 2/i, 'the runbook states the missing-env exit code');
});

test('Q-363: C8 R6 uses the portable df -Pk / KB floor and records the host actual value', () => {
  assert.match(c8, /df -Pk \//);
  assert.match(c8, /104857600/);
  assert.match(c8, /available/i);
  assert.match(c8, /record[^\n]*actual/i);
  assert.match(c8, /100 GiB/);
  assert.doesNotMatch(c8, /\bdf -g\b/, 'no BSD-only df flag remains in C8');
});
