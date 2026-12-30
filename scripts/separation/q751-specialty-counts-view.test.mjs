// Q-751/Q-754 (ruling 2026-12-30T0452Z item 3): static guard and FIXTURE tests for the additive, fixed, counts-only,
// read-only `specialtycounts` and `specialtycolumns` views of the TEST `kiorly-test-db-split-read` SSM document.
// Pure file reads plus a local stub `docker`/`psql`; no AWS, no SSM, no tofu, no database, no network.
// The views must stay fixed allowlists (no arbitrary SQL, no free-text parameter, no code literal in tracked files),
// read-only, and emit code strings/URL-code matches with counts only - never a slug, params body or row payload.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const rolesDir = join(root, 'infra/tofu/live/staging/frankfurt/agent-roles');
const tf = readFileSync(join(rolesDir, 'dbsplit.tf'), 'utf8');
const readme = readFileSync(join(rolesDir, 'README.md'), 'utf8');
const proposal = readFileSync(join(root, '_docs/separation/Q751_IP_EXPOSURE_ENUM_CONTRACT_PROPOSAL_2026-12-30.md'), 'utf8');

const EXISTING_VIEWS = ['dbs', 'hostlist', 'catalog', 'privs', 'empty', 'secretkey', 'scripts', 'backup', 'dumpcheck', 'platformhash', 'flagenv', 'registration', 'provsnap', 'growthcheck', 'uploads', 'tables'];

// The fixed (table|column|kind) we expect. Clinic enum columns use the PHYSICAL table name (KiorlyCommissionRate -> KiorexCommissionRate).
const FIXED_SPECS = [
  'Clinic|clinicalSpecialty|scalar', 'Employee|clinicalSpecialty|scalar', 'ClinicalFormTemplate|specialty|scalar',
  'ClinicianVerification|specialty|scalar', 'ClinicianVerification|verifiedSpecialty|scalar', 'KiorexCommissionRate|specialty|scalar',
  'BgLead|specialty|scalar', 'CaptureUpload|mode|scalar',
  'Provider|specialty|scalar', 'Provider|subSpecialties|array', 'Lead|specialties|array', 'AnalyticsEvent|specialtyCode|scalar',
  'GrowthMetricDaily|specialty|scalar', 'SurgicalProcedure|specialty|scalar', 'RegistryPractitioner|specialty|scalar',
  'RegistryPractitioner|subSpecialties|array', 'PassportLaunchScope|specialty|scalar', 'PatientContact|specialty|scalar',
];

function readDocBlock() {
  const m = tf.match(/resource "aws_ssm_document" "db_split_read" \{([\s\S]*?)\n\}/);
  assert.ok(m, 'db_split_read resource must exist');
  return m[1];
}
function extractReadScript() {
  const start = tf.indexOf('split_read_script = <<-SH');
  assert.notEqual(start, -1, 'split_read_script heredoc must exist');
  const rest = tf.slice(start).split('\n').slice(1);
  const end = rest.findIndex((l) => l.trim() === 'SH');
  assert.notEqual(end, -1, 'split_read_script heredoc must terminate');
  return rest.slice(0, end).join('\n');
}
function branch(name) {
  const script = extractReadScript();
  const start = script.indexOf(`\n      ${name})`);
  assert.notEqual(start, -1, `${name} branch must exist in split_read_script`);
  const next = script.indexOf('\n      *) echo "unknown view"', start);
  assert.notEqual(next, -1, 'unknown-view fallthrough must follow the branch');
  return script.slice(start, next);
}

// SQL content inside the Terraform heredoc keeps shell escapes (\\"); unescape before matching SQL text.
const sqlOf = (text) => text.replaceAll('\\"', '"');

const STUB_DOCKER = `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args[0] === 'ps') { console.log('CONTAINER ID IMAGE COMMAND CREATED STATUS PORTS NAMES'); console.log('abc123 image cmd now Up 1h 5432/tcp kx-test-postgres-1'); process.exit(0); }
const sql = args[args.length - 1] || '';
const db = args[args.indexOf('-d') + 1] || '';
fs.appendFileSync(process.env.DOCKER_LOG, JSON.stringify({ sql, db, pgoptions: process.env.PGOPTIONS || '' }) + '\\n');
if (process.env.FAKE_FAIL === '1' && (/ AS src/.test(sql) || /information_schema\\.columns/.test(sql))) { console.error('simulated psql failure'); process.exit(1); }
if (process.env.FAKE_FAIL_PROBE === '1' && /to_reg(class|type)/.test(sql)) { console.error('simulated psql failure'); process.exit(1); }
let m;
if ((m = /to_regclass\\('public\\."([^"]+)"'\\) is not null/.exec(sql))) {
  const tables = String(process.env.FAKE_TABLES || '').split(',').filter(Boolean);
  console.log(tables.includes(m[1]) ? 't' : 'f'); process.exit(0);
}
if (/to_regtype\\('"ClinicalSpecialty"'\\) is not null/.test(sql)) { console.log(process.env.FAKE_ENUM === '0' ? 'f' : 't'); process.exit(0); }
if (/SELECT 'GrowthSlug\\.code_match'/.test(sql)) { if (process.env.FAKE_SLUG === '1') console.log('GrowthSlug.code_match|sample_code|2'); process.exit(0); }
if (/SELECT 'GrowthLandingPage\\.code_match'/.test(sql)) { if (process.env.FAKE_LANDING === '1') console.log('GrowthLandingPage.code_match|sample_code|1'); process.exit(0); }
if (/information_schema\\.columns/.test(sql)) { console.log('Clinic|clinicalSpecialty|USER-DEFINED'); process.exit(0); }
if (/^\\s*SELECT 'Clinic\\.clinicalSpecialty'/.test(sql)) {
  for (const src of sql.match(/SELECT '[A-Za-z]+\\.[A-Za-z]+' AS src/g) || []) {
    const name = /SELECT '([^']+)' AS src/.exec(src)[1];
    const bucket = (name === 'BgLead.specialty' || name === 'PatientContact.specialty') ? '<other>' : 'sample_code';
    console.log(name + '|' + bucket + '|1');
  }
  process.exit(0);
}
process.exit(0);
`;

const ALL_TABLES = ['Clinic', 'Employee', 'ClinicalFormTemplate', 'ClinicianVerification', 'KiorexCommissionRate', 'BgLead', 'CaptureUpload', 'Provider', 'Lead', 'AnalyticsEvent', 'GrowthMetricDaily', 'SurgicalProcedure', 'RegistryPractitioner', 'PassportLaunchScope', 'PatientContact', 'GrowthSlug', 'GrowthLandingPage'];

function runView({ view = 'specialtycounts', name = 'platform', tables = ALL_TABLES.join(','), enumPresent = '1', slug = '1', landing = '1', fail = '0', failProbe = '0' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'q751-'));
  try {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'docker'), STUB_DOCKER);
    chmodSync(join(bin, 'docker'), 0o755);
    const logPath = join(dir, 'docker.log');
    const script = extractReadScript().replaceAll('{{view}}', view).replaceAll('{{name}}', name);
    const scriptPath = join(dir, 'read.sh');
    writeFileSync(scriptPath, script);
    const r = spawnSync('bash', [scriptPath], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, DOCKER_LOG: logPath, FAKE_TABLES: tables, FAKE_ENUM: enumPresent, FAKE_SLUG: slug, FAKE_LANDING: landing, FAKE_FAIL: fail, FAKE_FAIL_PROBE: failProbe },
    });
    let calls = [];
    try { calls = readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* no calls */ }
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, calls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('Q-751 read document: allowedPattern admits both new views and keeps every existing view; description names them', () => {
  const block = readDocBlock();
  const pat = block.match(/view = \{ type = "String",[^}]*allowedPattern = "([^"]+)"/);
  assert.ok(pat, 'view parameter must keep its allowedPattern');
  const re = new RegExp(pat[1]);
  for (const v of [...EXISTING_VIEWS, 'specialtycounts', 'specialtycolumns']) assert.equal(re.test(v), true, `view ${v} must stay allowed`);
  assert.equal(re.test('anything'), false);
  assert.match(block, /specialtycounts \(Q-751/);
  assert.match(block, /specialtycolumns \(Q-751/);
});

test('Q-751 specialtycounts: fixed allowlist only, no enum literal, no arbitrary SQL/DML, no free-text parameter, read-only', () => {
  const b = branch('specialtycounts');
  // exact fixed allowlist (order and count)
  const specs = [...b.matchAll(/"([A-Za-z]+\|[A-Za-z]+\|(?:scalar|array))"/g)].map((m) => m[1]);
  assert.deepEqual(specs, FIXED_SPECS);
  assert.equal(new Set(specs).size, specs.length, 'no duplicate spec');
  // physical table name for the mapped model
  assert.match(b, /KiorexCommissionRate\|specialty\|scalar/);
  // no code literal: no quoted ALL-CAPS enum-member string (labels come from pg_enum at read time)
  assert.equal(b.match(/'[A-Z][A-Z_]{2,}'/g), null, 'no quoted uppercase code literal in the branch');
  // no 12-digit run
  assert.equal(/[0-9]{12}/.test(b), false);
  // no DML/DDL verbs as SQL statements
  assert.equal(/\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|COPY|VACUUM|DO)\b/.test(b), false);
  // read-only transaction option is still set by the script and never unset in the branch
  assert.match(extractReadScript(), /default_transaction_read_only=on/);
  // SQL is built only from the fixed list: no shell/sql interpolation of free text beyond the allowlisted db name
  assert.equal(/\{\{/.test(b), false, 'no template placeholder inside the branch');
  assert.equal(/\$N[^"']*\|/.test(b.replace(/\$N"/g, '')), false, 'database name is only passed as the psql -d argument');
  // fail closed: psql failure is reported with an error code and exit 4, never an empty "zero counts" output
  assert.match(b, /specialtycounts_error=/);
  assert.match(b, /case "\$o" in t\) return 0;; f\) return 1;; \*\) sc_err table_check_unexpected;; esac/);
  assert.match(b, /exit 4/);
  // no SELECT * and no row payload projection
  assert.equal(/SELECT \*/.test(b), false);
  assert.equal(/SELECT\s+g\.|SELECT\s+l\./.test(b), false);
});

test('Q-751 specialtycounts: URL/slug matches are hyphen-aware whole-token matches reading labels from pg_enum, and never print a slug or params body', () => {
  const b = sqlOf(branch('specialtycounts'));
  // labels come from pg_enum, with both the underscore code and the hyphen segment
  assert.match(b, /FROM pg_enum WHERE enumtypid = '"ClinicalSpecialty"'::regtype/);
  assert.match(b, /replace\(lower\(enumlabel::text\),'_','-'\) AS t/);
  // GrowthSlug: slug token-bounded (hyphen/underscore normalised) + entityId exact; no raw slug selected
  assert.match(b, /\('-' \|\| replace\(lower\(g\.slug\),'_','-'\) \|\| '-'\) LIKE '%-' \|\| c\.t \|\| '-%'/);
  assert.match(b, /lower\(g\."entityId"\) = c\.v OR lower\(g\."entityId"\) = c\.t/);
  assert.match(b, /SELECT 'GrowthSlug\.code_match' AS src, c\.v AS v, count\(\*\)::int AS n/);
  // GrowthLandingPage: JSON quoted value and `:segment` paramsKey prefix; no raw params selected
  assert.match(b, /replace\(lower\(l\."params"::text\),'_','-'\) LIKE '%"' \|\| c\.t \|\| '"%'/);
  assert.match(b, /\(':' \|\| replace\(lower\(l\."paramsKey"\),'_','-'\) \|\| '\/'\) LIKE '%:' \|\| c\.t \|\| '\/%'/);
  assert.match(b, /SELECT 'GrowthLandingPage\.code_match' AS src, c\.v AS v, count\(\*\)::int AS n/);
  // each branch runs only when the table exists in the named database
  assert.match(b, /if sc_table GrowthSlug; then/);
  assert.match(b, /if sc_table GrowthLandingPage; then/);
  assert.equal(b.includes('o="$(P "$N" "select to_regclass(\'public."$1"\') is not null")" || sc_err table_check_failed'), true, 'a failed probe must fail closed');
});

test('Q-751 specialtycolumns: fixed discovery of column names/types only, no rows and no values', () => {
  const b = branch('specialtycolumns');
  assert.match(b, /SELECT table_name, column_name, data_type FROM information_schema\.columns WHERE table_schema='public' AND column_name ILIKE '%specialt%' ORDER BY 1, 2/);
  assert.equal(/\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT)\b/.test(b), false);
  assert.equal(/SELECT \*/.test(b), false);
  assert.equal(/\{\{/.test(b), false);
});

test('Q-751 docs: README and proposal describe the counts route, its constraints and the apply dependency; proposal no longer counts empty split_* DBs', () => {
  assert.match(readme, /views `specialtycounts` and `specialtycolumns` of `kiorly-test-db-split-read`/);
  assert.match(readme, /counts-only/);
  assert.match(readme, /no code literal in the document|no code literal/i);
  assert.match(readme, /Q-732|agent-roles stack apply/);
  // IR B1 on 9e5b53fe: no free text is printed; non-code values are bucketed
  assert.match(readme, /No free text is printed/);
  assert.match(readme, /`<other>`/);
  assert.match(readme, /`<empty>`/);
  assert.match(readme, /`<null>`/);
  assert.match(readme, /when the enum is absent in the database every value is bucketed/i);
  // IR B2 on 9e5b53fe: state the read document's reach limits
  assert.match(readme, /no route through this document yet/);
  assert.match(readme, /passport`, `pharmacy`, `lab`, `radiology`, `dental`/);
  assert.match(proposal, /specialtycounts/);
  assert.match(proposal, /specialtycolumns/);
  assert.match(proposal, /never the empty `split_\*` rehearsal databases/);
  assert.match(proposal, /no redirect \(pre-launch\)/i);
  assert.match(proposal, /have \*\*no route through that document yet\*\*/);
  assert.match(proposal, /No free text is printed/);
  assert.match(proposal, /for `CaptureUpload\.mode` also a label \+ `_original`/);
  assert.equal(/adapts the counts query to the columns it returns[^.]*split_marketplace/.test(proposal), false);
});

test('Q-751 fixture: every view query runs under PGOPTIONS read-only and the script never emits an unknown view', () => {
  const r = runView();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.ok(r.calls.length > 0);
  for (const c of r.calls) assert.match(c.pgoptions, /default_transaction_read_only=on/, 'every psql call is read-only');
  for (const c of r.calls) assert.equal(c.db, 'platform', 'queries run against the allowlisted database name only');
});

test('Q-751 fixture: full fixture emits exactly the 18 fixed sources plus the two URL-match sources, shaped src|value|count', () => {
  const r = runView();
  assert.equal(r.status, 0, r.stderr);
  const lines = r.stdout.trim().split('\n');
  for (const l of lines) assert.match(l, /^[A-Za-z][A-Za-z._]*\|[^|]*\|[0-9]+$/, `bad row shape: ${l}`);
  const srcs = lines.map((l) => l.split('|')[0]);
  const expected = FIXED_SPECS.map((s) => s.split('|').slice(0, 2).join('.'));
  assert.deepEqual(srcs.filter((s) => !s.endsWith('.code_match')), expected, 'fixed sources in allowlist order, nothing extra');
  assert.deepEqual(srcs.filter((s) => s.endsWith('.code_match')), ['GrowthSlug.code_match', 'GrowthLandingPage.code_match']);
  // IR B1: free-text columns come back as a bucket, never as a value
  assert.match(r.stdout, /^BgLead\.specialty\|<other>\|1$/m);
  assert.match(r.stdout, /^PatientContact\.specialty\|<other>\|1$/m);
  // the UNION is built from scalar and array branches; arrays use LATERAL unnest, never an aggregate over the raw array
  const union = r.calls.map((c) => c.sql).find((s) => s.trim().startsWith("SELECT 'Clinic.clinicalSpecialty'"));
  assert.ok(union, 'counts UNION query must run');
  assert.equal((union.match(/ CROSS JOIN LATERAL unnest\(/g) || []).length, 3, 'three array columns use LATERAL unnest');
  assert.equal((union.match(/ AS src, /g) || []).length, FIXED_SPECS.length);
  assert.equal(/ GROUP BY 2 ORDER BY 1, 2$/.test(union), true);
  // IR B1: every generated branch is bucket-only; no branch projects the raw column as v
  assert.equal((union.match(/CASE WHEN /g) || []).length, FIXED_SPECS.length, 'one CASE bucket per fixed source');
  assert.equal((union.match(/ELSE '<other>' END AS v/g) || []).length, FIXED_SPECS.length, 'every source ends in <other>');
  assert.equal(/::text AS v/.test(union), false, 'no raw column cast is projected');
  assert.equal(/unnest\([^)]*\)::text AS v/.test(union), false, 'no raw array element is projected');
  assert.equal(union.includes("'<empty>'") && union.includes("'<null>'"), true);
  assert.equal(union.includes("code || '_original'"), true, 'CaptureUpload.mode also treats label + _original as a known code');
});

test('Q-751 fixture: a table absent from the database is skipped by its to_regclass check and its source is not in the SQL', () => {
  const r = runView({ tables: ALL_TABLES.filter((t) => t !== 'Provider' && t !== 'Lead' && t !== 'RegistryPractitioner').join(',') });
  assert.equal(r.status, 0, r.stderr);
  const out = r.stdout;
  for (const absent of ['Provider.specialty', 'Provider.subSpecialties', 'Lead.specialties', 'RegistryPractitioner.specialty', 'RegistryPractitioner.subSpecialties']) {
    assert.equal(out.includes(absent), false, `${absent} must not be emitted when its table is absent`);
  }
  assert.equal(out.includes('Clinic.clinicalSpecialty'), true);
  const union = r.calls.map((c) => c.sql).find((s) => s.trim().startsWith("SELECT 'Clinic.clinicalSpecialty'"));
  assert.equal(union.includes('"Provider"'), false);
  assert.equal(union.includes('"Lead"'), false);
  assert.equal(union.includes('"RegistryPractitioner"'), false);
});

test('Q-751 fixture: empty database (no tables, no enum) emits nothing, exits 0, and runs no counts or URL query', () => {
  const r = runView({ tables: '', enumPresent: '0', slug: '0', landing: '0' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
  assert.equal(r.calls.some((c) => / AS src/.test(c.sql)), false, 'no counts query when no table exists');
  assert.equal(r.calls.some((c) => /GrowthSlug|GrowthLandingPage/.test(c.sql)), false, 'no URL query when the enum is absent');
  assert.ok(r.calls.some((c) => /to_regclass/.test(c.sql)), 'existence checks ran');
});

test('Q-751 fixture: name outside the allowlist is refused before any query', () => {
  const r = runView({ name: 'postgres' });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /refused: name not in the allowlist/);
  assert.equal(r.calls.length, 0);
});

test('Q-751 fixture: unknown view still fails closed', () => {
  const r = runView({ view: 'specialtycounts2' });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /unknown view/);
});

test('Q-751 fixture: a failed counts query fails closed (error code, exit 4, no partial or zero counts)', () => {
  const r = runView({ fail: '1' });
  assert.equal(r.status, 4);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines[lines.length - 1], 'specialtycounts_error=counts_query_failed');
  assert.equal(lines.some((l) => /\|[^|]*\|[0-9]+$/.test(l)), false, 'no count row may be emitted on failure');
});

test('Q-751 fixture: a failed existence/enum probe fails closed instead of treating tables as absent', () => {
  const r = runView({ failProbe: '1' });
  assert.equal(r.status, 4);
  // the enum probe runs first, so a failing probe reports enum_check_failed (a table probe failure would report table_check_failed)
  assert.match(r.stdout.trim().split('\n').pop(), /^specialtycounts_error=(enum_check_failed|table_check_failed)$/);
});

test('Q-751 fixture: specialtycolumns prints the fixed discovery rows only and fails closed on a query error', () => {
  const ok = runView({ view: 'specialtycolumns' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trim(), 'Clinic|clinicalSpecialty|USER-DEFINED');
  assert.equal(ok.calls.length, 1);
  assert.match(ok.calls[0].sql, /information_schema\.columns WHERE table_schema='public' AND column_name ILIKE '%specialt%'/);
  const bad = runView({ view: 'specialtycolumns', fail: '1' });
  assert.equal(bad.status, 4);
  assert.equal(bad.stdout.trim(), 'specialtycolumns_error=query_failed');
});

test('Q-751 specialtycounts (IR B1): no raw free-text projection — every value is CASE-bucketed against pg_enum labels, mode adds label + _original', () => {
  const b = sqlOf(branch('specialtycounts'));
  // scalar: NULL / '' / known code / '<other>'
  assert.match(b, /CASE WHEN "\$C" IS NULL THEN '<null>' WHEN "\$C"::text = '' THEN '<empty>' WHEN lower\(replace\("\$C"::text,'-','_'\)\) IN \$KSET THEN lower\(replace\("\$C"::text,'-','_'\)\) ELSE '<other>' END AS v/);
  // array: same bucket on each unnest element
  assert.match(b, /CASE WHEN u\.v IS NULL THEN '<null>' WHEN u\.v = '' THEN '<empty>' WHEN lower\(replace\(u\.v,'-','_'\)\) IN \$KSET THEN lower\(replace\(u\.v,'-','_'\)\) ELSE '<other>' END AS v/);
  // no bare projection of a scalar column or an array element as v
  assert.equal(/AS src, "[^"]+"::text AS v/.test(b), false, 'raw scalar column must not be projected');
  assert.equal(/AS src, unnest\([^)]*\)::text AS v/.test(b), false, 'raw array element must not be projected');
  assert.equal(/AS src, u\.v::text AS v/.test(b), false, 'raw unnested value must not be projected');
  // known-code set comes from pg_enum at read time (no literal); mode's set adds label + `_original`
  assert.match(b, /E="SELECT lower\(replace\(enumlabel::text,'-','_'\)\) AS code FROM pg_enum WHERE enumtypid = '"ClinicalSpecialty"'::regtype"/);
  assert.match(b, /KN="\(SELECT code FROM \(\$E\) e\)"/);
  assert.match(b, /KNM="\(SELECT code FROM \(\$E\) e UNION SELECT code \|\| '_original' FROM \(\$E\) e\)"/);
  assert.match(b, /KSET="\$KN"; if \[ "\$T" = "CaptureUpload" \] && \[ "\$C" = "mode" \]; then KSET="\$KNM"; fi/);
  // enum absent: known set is empty, so everything buckets (no pg_enum cast that could fail)
  assert.match(b, /KN="\(SELECT NULL::text WHERE false\)"/);
  // no quoted uppercase enum literal anywhere in the branch
  assert.equal(b.match(/'[A-Z][A-Z_]{2,}'/g), null);
});

test('Q-751 fixture (IR B1): with the enum absent every value buckets — the counts SQL has an empty known-code set and no pg_enum reference, and no URL match runs', () => {
  const r = runView({ enumPresent: '0' });
  assert.equal(r.status, 0, r.stderr);
  const union = r.calls.map((c) => c.sql).find((s) => s.trim().startsWith("SELECT 'Clinic.clinicalSpecialty'"));
  assert.ok(union, 'counts SQL still runs (bucket-all)');
  assert.equal(union.includes('pg_enum'), false, 'no pg_enum reference when the type is absent');
  assert.equal((union.match(/IN \(SELECT NULL::text WHERE false\)/g) || []).length, FIXED_SPECS.length, 'every branch uses the empty known-code set');
  assert.equal((union.match(/ELSE '<other>' END AS v/g) || []).length, FIXED_SPECS.length);
  assert.equal(r.calls.some((c) => /GrowthSlug|GrowthLandingPage/.test(c.sql)), false, 'URL matches need the enum');
});
