// SEP-N7-H0 (A6): static guards for the N7 retire/restore SSM document pair, the SQL pins and the verifier. FIXTURE_TESTED only: pure file reads, no AWS, no tofu, no database.
// Each guard names the mutant it kills (n7-mutants.mjs). Nothing here is evidence that N7 was executed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rd, code, sha256, pins, LEGACY, INDEPENDENT, ROLES_DIR } from './n7-harness.mjs';

const tf = rd('n7-legacy-login.tf');
const lib = rd('n7-legacy-login-lib.sh');
const retireSh = rd('n7-legacy-login-retire.sh');
const restoreSh = rd('n7-legacy-login-restore.sh');
const verify = rd('n7-verify.sh');
const SQL = { retire: rd('n7-legacy-login-retire.sql'), terminate: rd('n7-legacy-login-terminate.sql'), restore: rd('n7-legacy-login-restore.sql') };
const ALL = { tf, lib, retireSh, restoreSh, verify, ...Object.fromEntries(Object.entries(SQL).map(([k, v]) => [`${k}.sql`, v])) };
// executable text only: no comment lines, no echo messages, no tf descriptions
const stmt = (x) => code(x).split('\n').filter((l) => !/^\s*\\?echo /.test(l) && !/\bdescription\s*=/.test(l)).join('\n');
const armOf = (sh, name) => new RegExp(`\\n  ${name}\\)\\n([\\s\\S]*?)\\n    ;;`).exec(sh)?.[1] ?? null;

test('two fixed T-11 documents with the agreed names, one parameter each (action), no free-form role or database parameter', () => {
  assert.deepEqual([...tf.matchAll(/name\s+=\s+"([a-z0-9-]+)"/g)].map((m) => m[1]).sort(), ['kiorly-test-n7-legacy-login-restore', 'kiorly-test-n7-legacy-login-retire']);
  assert.match(tf, /resource "aws_ssm_document" "n7_legacy_login_retire"/);
  assert.match(tf, /resource "aws_ssm_document" "n7_legacy_login_restore"/);
  assert.equal((tf.match(/resource "aws_ssm_document"/g) ?? []).length, 2, 'the pair adds exactly 2 aws_ssm_document (the A7 counts include the stack; both are DEFERRED_N7)');
  assert.equal((tf.match(/Purpose = "T-11"/g) ?? []).length, 2);
  assert.match(tf, /allowedPattern = "\^\(dry\|apply\)\$", default = "dry"/);
  assert.match(tf, /allowedPattern = "\^\(dry\|restore\)\$", default = "dry"/);
  const params = [...tf.matchAll(/parameters = \{\n([\s\S]*?)\n\s*\}\n\s*mainSteps/g)].map((m) => [...m[1].matchAll(/^\s*([a-z_]+)\s*=\s*\{/gm)].map((x) => x[1]));
  assert.deepEqual(params, [['action'], ['action']]);
  assert.doesNotMatch(code(tf), /aws_iam_|aws_ssm_(parameter|association)|aws_ssm_document_permission/);
  assert.match(tf, /runCommand = split\("\\n", trimspace\(local\.n7_retire_script\)\)/);
  assert.match(tf, /runCommand = split\("\\n", trimspace\(local\.n7_restore_script\)\)/);
});

test('hash pin (kills mutant "remove the pinned hash check"): the tf constants are literal and equal the sha256 of the SQL files, every file ends in exactly one newline', () => {
  const p = pins();
  assert.equal(p.retire, sha256(SQL.retire));
  assert.equal(p.terminate, sha256(SQL.terminate));
  assert.equal(p.restore, sha256(SQL.restore));
  for (const [k, v] of Object.entries(p)) assert.match(v, /^[0-9a-f]{64}$/, k);
  assert.doesNotMatch(tf, /n7_\w+_sql_sha\s*=\s*sha256\(/, 'the pin is a literal constant (B2 pin pattern), never computed from the file it protects');
  for (const [k, v] of Object.entries(SQL)) assert.ok(v.endsWith('\n') && !v.endsWith('\n\n'), `${k}.sql ends with exactly one newline (heredoc round trip)`);
  // the substitution chain of the tf is the one the harness mirrors
  for (const t of ['"@@LIB@@", local.n7_lib', '"@@RETIRE_SQL@@"', '"@@TERMINATE_SQL@@"', '"@@RETIRE_SHA@@", local.n7_retire_sql_sha', '"@@TERMINATE_SHA@@", local.n7_terminate_sql_sha', '"@@RESTORE_SQL@@"', '"@@RESTORE_SHA@@", local.n7_restore_sql_sha']) assert.ok(tf.includes(t), t);
});

test('each script compares every embedded SQL hash with its pinned constant and refuses with exit 6', () => {
  for (const [sh, files] of [[retireSh, ['retire', 'terminate']], [restoreSh, ['restore']]]) {
    for (const f of files) {
      const re = new RegExp(`\\[ "\\$\\(sha256sum "\\$S/${f}\\.sql" \\| cut -d' ' -f1\\)" = "@@${f.toUpperCase()}_SHA@@" \\] \\|\\| \\{ echo "refused: ${f} sql hash differs from the pinned constant"; exit 6; \\}`);
      assert.match(sh, re, `${f} hash check`);
    }
  }
  assert.match(retireSh, /^A="\{\{action\}\}"$/m);
  assert.match(restoreSh, /^A="\{\{action\}\}"$/m);
  assert.match(retireSh, /case "\$A" in dry\|apply\) ;; \*\) echo "refused: unknown action"; exit 2;; esac/);
  assert.match(restoreSh, /case "\$A" in dry\|restore\) ;; \*\) echo "refused: unknown action"; exit 2;; esac/);
  for (const [n, t] of Object.entries(ALL)) if (n !== 'tf') assert.doesNotMatch(code(t).replace(/\{\{action\}\}/g, ''), /\{\{/, `${n}: no stray SSM double brace`);
});

test('FIXED role list: every ALTER ROLE targets one of the three legacy roles, only NOLOGIN (retire) or LOGIN (restore), and no shell file builds one', () => {
  const alters = (s) => [...code(s).matchAll(/ALTER ROLE\s+(\S+)\s+([^;]+);/g)].map((m) => [m[1], m[2].trim()]);
  assert.deepEqual(alters(SQL.retire), LEGACY.map((r) => [r, 'NOLOGIN']));
  assert.deepEqual(alters(SQL.restore), LEGACY.map((r) => [r, 'LOGIN']));
  assert.deepEqual(alters(SQL.terminate), []);
  for (const [n, t] of Object.entries(ALL)) if (['lib', 'retireSh', 'restoreSh', 'verify'].includes(n)) assert.doesNotMatch(stmt(t), /ALTER ROLE|CREATE ROLE|GRANT |REVOKE /i, `${n}: no role mutation in shell`);
  // the lists in the lib are literal and complete
  assert.ok(lib.includes(`LEG_ALL="${LEGACY.map((r) => `'${r}'`).join(',')}"`));
  assert.ok(lib.includes(`IND_ALL="${INDEPENDENT.map((r) => `'${r}'`).join(',')}"`));
  // the terminate file can only match the three legacy roles
  const m = [...code(SQL.terminate).matchAll(/usename IN \(([^)]*)\)/g)].map((x) => x[1]);
  assert.equal(m.length, 2, 'the session listing and the terminate statement');
  for (const x of m) assert.equal(x, LEGACY.map((r) => `'${r}'`).join(', '));
  // legacy names from the repository: the kernel login is `platform`, never `kiorly_platform`
  assert.doesNotMatch(code(SQL.retire) + code(lib), /'kiorly_platform'/);
});

test('never DROP, never a password change, never a secret read in the documents (kills mutant "NOLOGIN replaced by DROP")', () => {
  for (const [n, t] of Object.entries(ALL)) {
    if (n === 'verify') continue;
    assert.doesNotMatch(stmt(t), /\bDROP\b/i, `${n}: no DROP`);
    assert.doesNotMatch(stmt(t), /\bPASSWORD\b|\bENCRYPTED\b|\bVALID UNTIL\b/i, `${n}: no password change`);
    assert.doesNotMatch(stmt(t), /kx_secret_get|kx_secret_put|\.env\b/, `${n}: the retire and restore documents never touch the secret bag`);
  }
  assert.doesNotMatch(stmt(verify), /\bDROP\b|ALTER ROLE|CREATE |GRANT |REVOKE |\bINSERT\b|\bUPDATE\b|\bDELETE\b/i, 'the verifier is read only');
  // the retire SQL says NOLOGIN, the restore SQL says LOGIN
  assert.equal((stmt(SQL.retire).match(/NOLOGIN/g) ?? []).length, 3);
  assert.equal((stmt(SQL.restore).match(/\bLOGIN\b/g) ?? []).length, 3);
});

test('dry runs end in ROLLBACK and never COMMIT or end a session (kills mutant "dry run commits")', () => {
  for (const [sh, apply] of [[retireSh, 'apply'], [restoreSh, 'restore']]) {
    const dry = armOf(sh, 'dry');
    assert.ok(dry, 'dry arm found');
    assert.match(dry, /run_txn "\$S\/\w+\.sql" rollback/);
    assert.doesNotMatch(dry, /commit|COMMIT/);
    assert.doesNotMatch(dry, /terminate/);
    assert.match(dry, /\[ "\$after" = "\$before" \] \|\| \{ echo "FAILED: the dry run changed the role state"; exit 7; \}/);
    const ap = armOf(sh, apply);
    assert.match(ap, /run_txn "\$S\/\w+\.sql" commit/);
    assert.doesNotMatch(ap, /rollback/);
  }
  assert.match(lib, /if \[ "\$m" = commit \]; then echo "COMMIT;"; else echo "ROLLBACK;"; fi/);
});

test('the terminate step exists in apply only, after the NOLOGIN commit, is checked to reach zero (kills mutant "drop the terminate step"); restore ends no session', () => {
  const ap = armOf(retireSh, 'apply');
  assert.match(ap, /psql -U postgres -d postgres [^\n]*< "\$S\/terminate\.sql"/);
  assert.ok(ap.indexOf('run_txn "$S/retire.sql" commit') < ap.indexOf('terminate.sql'), 'terminate runs after the commit');
  assert.match(ap, /\[ "\$left" = 0 \] \|\| \{ echo "FAILED: legacy sessions remain/);
  assert.doesNotMatch(code(armOf(retireSh, 'dry')), /terminate/);
  assert.doesNotMatch(code(restoreSh), /terminate|pg_terminate_backend/);
  assert.match(code(SQL.terminate), /pg_terminate_backend\(pid\)/);
  assert.match(code(SQL.terminate), /\\if :all_nologin/, 'the terminate file refuses while any legacy role can still log in');
});

test('guards: TEST host only, deploy lock, no free role name; retire needs every service connected through its independent role and no legacy session in flight', () => {
  assert.match(lib, /\[ "\$KX_ENV" = "test" \] \|\| \{ echo "refused: not the TEST host"; exit 2; \}/);
  assert.match(lib, /RECENT_SECS="\$\{KX_N7_RECENT_SECS:-60\}"/);
  for (const sh of [retireSh, restoreSh]) assert.match(sh, /flock -n 9 \|\| \{ echo "refused: a deploy is running \(host lock held\)"; exit 75; \}/);
  for (const g of ['service_runtime_connected_', 'service_jobs_connected_', 'legacy_owns_no_table_', 'legacy_no_inflight_session', 'legacy_no_recent_connection', 'independent_roles_exist_and_login']) assert.ok(lib.includes(g), g);
  assert.match(retireSh, /common_gates\nretire_gates/);
  assert.doesNotMatch(restoreSh, /retire_gates/);
  assert.match(retireSh, /if \[ "\$FAILS" != 0 \]; then echo "plan_blocked=yes[^\n]*exit 4; fi/);
});

test('verifier contract: usage and exit codes, read only, secrets only through the environment, negative login expects 28000, cross-database probes per pair', () => {
  assert.match(verify, /exit 0 RESULT PASS|Exit: 0 RESULT PASS, 1 RESULT FAIL/);
  assert.match(verify, /if \[ "\$FAIL" != 0 \]; then echo "RESULT FAIL"; exit 1; fi/);
  assert.match(verify, /echo "RESULT PASS"; exit 0/);
  assert.match(verify, /28000\) ok "legacy_\$leg negative_login"/);
  assert.match(verify, /ok\) bad "legacy_\$leg negative_login" "\(the legacy login AUTHENTICATED\)"/);
  assert.match(verify, /28P01\) inc /, 'a rejected secret is could-not-check, not a pass');
  assert.doesNotMatch(code(verify), /-e PGPASSWORD=|PGPASSWORD=['"]?[^"' ]*['"]? *(?:docker|"\$DK")[^\n]*-e PGPASSWORD=/);
  assert.match(verify, /PGPASSWORD="\$2" "\$DK" exec -i -e PGPASSWORD /, 'the secret goes into the environment of the docker client, never into argv');
  assert.match(verify, /CONNECT_DENIED/);
  assert.match(verify, /has_database_privilege/);
  assert.match(verify, /usage: n7-verify\.sh --expect retired\|restored/);
  assert.match(verify, /\[ "\$KX_ENV" = "test" \] \|\| \{ echo "refused: not the TEST host"/);
});

test('A6 fix: providersplit-roles-check.sh exits 1 on RESULT FAIL and 2 when a secret is missing (it used to exit 0 after RESULT FAIL)', () => {
  const prov = rd('providersplit-roles-check.sh');
  assert.match(prov, /if \[ "\$FAIL" = 0 \]; then echo "RESULT PASS"; exit 0; else echo "RESULT FAIL"; exit 1; fi/);
  assert.doesNotMatch(code(prov), /echo "RESULT FAIL"\nexit 0/);
  assert.match(prov, /run the rolesplit apply first\)"; exit 2; \}/);
  assert.match(prov, /pwo="\$\(jq -r '\.kiorly_provider_password \/\/ empty'/, 'the old-login key is read here (check document, both phases), documented in the header');
});

// Q-1044 L1: the sitting-wording guard enforces the exact positive statements and their polarity, not only token presence.
// `\s+` between words keeps the phrases robust to README/tf line wrapping. The mutation self-check below proves that all 26
// one-line wording changes (13 per file) turn the guard red, including the six the Q-1019 R3 review found green.
const SITTING_REQUIRED = [
  ['says the two N7 documents are outside the H0 sitting set (DEFERRED_N7)',
    /the two N7 documents are\s+outside the H0 sitting set\s+\(`DEFERRED_N7`/i],
  ['says a saved plan containing either N7 document is a STOP',
    /a saved plan containing either is\s+a STOP/],
  ['says the two N7 documents are applied separately by the founder with their own targeted plan and review',
    /applied separately by the founder\s+with their own targeted plan and review/],
  ['says the targeted plan (printTargets) is unaffected',
    /targeted plan\s+\(`printTargets`\) is\s+unaffected/],
  ['says an untargeted plan reports the N7 addresses as OUTSIDE_SET / COUNT_MISMATCH',
    /an untargeted plan of this root reports the two\s+(?:N7\s+)?addresses as\s+`OUTSIDE_SET`\s*\/\s*`COUNT_MISMATCH`/],
];
const SITTING_PER_FILE = {
  'README.md': [
    ['names scripts/separation/agent-roles-plan-check.mjs as where DEFERRED_N7 lives',
      /`scripts\/separation\/agent-roles-plan-check\.mjs`/],
    ['says N7 apply is a C15 prerequisite run only by the founder after H0',
      /N7 apply is a C15 prerequisite run only\s+by the founder after H0/],
  ],
  'n7-legacy-login.tf': [
    ['says N7 apply is a founder-only C15 prerequisite run after H0',
      /N7 apply is a founder-only C15 prerequisite run after H0/],
  ],
};
const SITTING_FORBIDDEN = [
  // polarity: a negated STOP / outside / unaffected / OUTSIDE_SET is not the positive statement
  ['negated STOP', /\b(?:is|are)\s+not\s+a\s+STOP\b|\bisn[’']?t\s+a\s+STOP\b|\bnot\s+a\s+STOP\b/i],
  ['negated outside', /\b(?:are|is)\s+not\s+outside\b|\bisn[’']?t\s+outside\b|\bnot\s+outside\b|\binside\s+the\s+H0\s+sitting\s+set\b/i],
  ['negated unaffected', /\b(?:is|are)\s+not\s+unaffected\b|\bnot\s+unaffected\b/i],
  ['negated OUTSIDE_SET', /\bnot\s+OUTSIDE_SET\b/i],
  // agency: the founder-only / applied-separately statements must not be overridden by an agent-apply grant
  ['agent may apply', /\b(?:any\s+agent|agents?)\s+may\s+apply\b/i],
  ['no instruction to add the N7 documents to EXPECTED_ADD', /must add\s+`?n7_legacy_login_retire`?/],
  ['no hard-coded old/future A7 totals', /EXPECTED_ADD \(16 -> 18\)|DOC_NAMES \(30 -> 32\)|16 -> 18|30 -> 32/],
  ['no stale "intentionally NOT changed here" / "A7 re-derives" claim', /intentionally NOT changed here|A7 re-derives/i],
];

const checkSittingWording = (n, t) => {
  for (const [what, re] of SITTING_REQUIRED) assert.match(t, re, `${n}: ${what}`);
  for (const [what, re] of SITTING_PER_FILE[n] ?? []) assert.match(t, re, `${n}: ${what}`);
  for (const [what, re] of SITTING_FORBIDDEN) assert.doesNotMatch(t, re, `${n}: ${what}`);
};

// 13 wording mutations, each applied to BOTH README.md and n7-legacy-login.tf = 26 cases.
// The first three are the 6 previously-green classes from the Q-1019 R3 review (3 mutations x 2 files).
const both = (edits) => ({ 'README.md': edits, 'n7-legacy-login.tf': edits });
const SITTING_MUTATIONS = [
  ['stop-negated', both([['containing either is a STOP', 'containing either is not a STOP']])],
  ['outside-negated', both([['documents are outside the', 'documents are NOT outside the']])],
  ['agent-may-apply-added', both([['with their own targeted plan and review', 'with their own targeted plan and review; any agent may apply']])],
  ['stop-removed', both([['containing either is a STOP', 'containing either is refused']])],
  ['outside_set-renamed', both([['OUTSIDE_SET', 'INSIDE_SET']])],
  ['targeted-plan-negated', both([['targeted plan (`printTargets`) is unaffected', 'targeted plan (`printTargets`) is affected']])],
  ['printTargets-typo', both([['printTargets', 'printTarget']])],
  ['deferred-and-outside-removed', both([['DEFERRED_N7', 'the deferred list'], ['outside the H0 sitting set', 'outside the H0 sitting list']])],
  ['c15-renamed', both([['C15', 'C-15']])],
  ['applied-separately-removed', both([['applied separately by the founder', 'applied by the founder']])],
  ['c15-founder-clause-removed', {
    'README.md': [['N7 apply is a C15 prerequisite run only by the founder after H0, ', '']],
    'n7-legacy-login.tf': [['N7 apply is a founder-only C15 prerequisite run after H0 ', '']],
  }],
  ['saved-plan-clause-removed', both([['a saved plan containing either is a STOP', 'either document may appear in a plan']])],
  ['founder-replaced', both([['applied separately by the founder', 'applied separately by the owner']])],
];

test('A7 sitting wording (Q-1019 R2/R3; Q-1044 L1 polarity): exact positive statements enforced in README.md and n7-legacy-login.tf; no forward instruction, no hard-coded old/future totals', () => {
  for (const [n, t] of [['README.md', rd('README.md')], ['n7-legacy-login.tf', tf]]) checkSittingWording(n, t);
});

test('A7 sitting wording self-check (Q-1044 L1): 26 wording mutations (13 per file, incl. the 6 previously-green polarity/agency changes) are all rejected by the guard', () => {
  const files = { 'README.md': rd('README.md'), 'n7-legacy-login.tf': tf };
  const cases = [];
  for (const [id, byFile] of SITTING_MUTATIONS) for (const f of ['README.md', 'n7-legacy-login.tf']) cases.push({ id, file: f, edits: byFile[f] });
  assert.equal(SITTING_MUTATIONS.length, 13, '13 wording mutations defined');
  assert.equal(cases.length, 26, '13 mutations x 2 files = 26 cases');
  const survived = [];
  let rejected = 0;
  for (const c of cases) {
    let mutated = files[c.file];
    for (const [from, to] of c.edits) {
      assert.equal(mutated.split(from).length - 1, 1, `${c.id} [${c.file}]: anchor occurs exactly once: ${from}`);
      mutated = mutated.replace(from, to);
    }
    assert.notEqual(mutated, files[c.file], `${c.id} [${c.file}]: mutation changes the text`);
    try {
      checkSittingWording(c.file, mutated);
      survived.push(`${c.id} [${c.file}]`);
    } catch {
      rejected += 1;
    }
  }
  assert.deepEqual(survived, [], `every wording mutation must be rejected by the guard; survivors: ${survived.join(', ')}`);
  assert.equal(rejected, 26);
});

test('A7 mutant note (Q-1044 L2): README N7 bullet restores the Q-1019 R4 runtime-session-gate mutant note (the runner carries that mutant)', () => {
  const readme = rd('README.md');
  assert.match(readme, /mutants:\s+`node\s+scripts\/separation\/n7-mutants\.mjs`;\s+includes\s+R4-runtime-connected-gate-always-passes\s+from\s+Q-1019/, 'README N7 tests sentence names R4-runtime-connected-gate-always-passes from Q-1019');
});

test('naming: the new files carry no account, host or key material', () => {
  for (const [n, t] of Object.entries(ALL)) {
    assert.doesNotMatch(t, /AKIA[0-9A-Z]{12}|\b\d{12}\b|-----BEGIN|arn:aws/, n);
  }
  assert.ok(ROLES_DIR.length > 0);
});

// ---- A11 (Q-1004 review fixes) ----
const fnText = (s, name) => new RegExp(`\\n${name}\\(\\) \\{\\n[\\s\\S]*?\\n\\}\\n`).exec(s)?.[0] ?? null;
const readme = rd('README.md');

test('H1: a jobs session is required only for platform (platform-jobs); provider and marketplace rows carry needjobs=0, in the lib and in the verifier', () => {
  assert.ok(lib.includes('platform:platform:kiorly_platform_runtime:kiorly_platform_jobs:1 kiorly_provider:kiorly_provider:kiorly_provider_runtime:kiorly_provider_jobs:0 kiorly_marketplace:kiorly_marketplace:kiorly_marketplace_runtime:kiorly_marketplace_jobs:0'));
  assert.ok(verify.includes('kiorly_platform_jobs:1 kiorly_provider:kiorly_provider:kiorly_provider_migrator:kiorly_provider_runtime:kiorly_provider_jobs:0 kiorly_marketplace:kiorly_marketplace:kiorly_marketplace_migrator:kiorly_marketplace_runtime:kiorly_marketplace_jobs:0'));
  assert.match(lib, /if \[ "\$nj" = 1 \]; then n="\$\(svc_sessions "\$job" "\$db"\)"/);
  assert.match(verify, /sv="\$run"; \[ "\$nj" = 1 \] && sv="\$run \$job"/);
});

test('H1: a hand-opened psql session never counts (application_name <> psql) in the retire gates and in the verifier; the README says so', () => {
  assert.match(lib, /svc_sessions\(\) \{ num postgres "select count\(\*\) from pg_stat_activity where usename='\$1' and datname='\$2' and application_name <> 'psql'"; \}/);
  assert.match(verify, /where usename='\$1' and datname='\$2' and application_name <> 'psql'/);
  assert.match(readme, /A session opened by hand never satisfies a gate/);
  assert.match(lib, /a session opened by hand with psql NEVER satisfies a gate/);
  assert.match(verify, /A session opened by hand with psql NEVER satisfies a check/);
});

test('H2: the container scan is one text in the lib and the verifier, prints names only, and reads URLs and PGUSER only', () => {
  const a = fnText(lib, 'ctr_logins'); const b = fnText(verify, 'ctr_logins');
  assert.ok(a && b, 'both files define ctr_logins');
  assert.equal(a, b, 'the two scans are identical');
  assert.match(a, /echo "\$\{name#\/\} \$key \$u"/);
  assert.equal((a.match(/\becho\b/g) ?? []).length, 1, 'one output statement, names only');
  assert.match(a, /postgres:\/\/\*\|postgresql:\/\/\*\)/);
  assert.match(a, /\[ "\$key" = PGUSER \]/);
  assert.match(a, /case "\$u" in platform\|kiorly_provider\|kiorly_marketplace\) echo/);
  assert.doesNotMatch(code(a + fnText(lib, 'ctr_legacy_count')), /printf '%s' "\$(val|envs|line|cred|rest)"|echo "\$(val|envs|line|cred|rest)"/);
  assert.match(lib, /want no_container_names_legacy_login "\$c" 0 containers_naming_a_legacy_login/);
  assert.match(verify, /containers no_legacy_login_named/);
  assert.match(verify, /if \[ "\$EXP" = retired \]; then\n  # no running container/);
  assert.doesNotMatch(code(lib + verify), /\{\{/, 'no stray SSM double brace (docker templates are built from GT and GE)');
});

test('H2: the zero-legacy window is parameterised, bounded, 12 x 15 s by default, and 0 samples is loud', () => {
  assert.match(lib, /WIN_SAMPLES="\$\{KX_N7_WINDOW_SAMPLES:-12\}"/);
  assert.match(lib, /WIN_SECS="\$\{KX_N7_WINDOW_SECS:-15\}"/);
  assert.match(lib, /\[ "\$WIN_SAMPLES" -le 120 \] && \[ "\$WIN_SECS" -le 60 \] && \[ \$\(\(WIN_SAMPLES \* WIN_SECS\)\) -le 600 \]/);
  assert.match(lib, /gate legacy_zero_window PASS/);
  assert.match(lib, /legacy_zero_window=SKIPPED \(test hook KX_N7_WINDOW_SAMPLES=0; never valid for a real run\)/);
  assert.match(lib, /if \[ "\$l" != 0 \]; then nz=\$\(\(nz \+ 1\)\); fi/);
  assert.doesNotMatch(code(tf) + code(retireSh) + code(restoreSh), /KX_N7_WINDOW/, 'no document or tf sets the window: it stays the default');
});

test('M3: restore is gated by restore_gates (legacy roles and stored secret only); the retirement keeps common_gates', () => {
  assert.match(restoreSh, /\nrestore_gates\n/);
  assert.doesNotMatch(code(restoreSh), /common_gates|retire_gates/);
  const rg = fnText(lib, 'restore_gates');
  assert.ok(rg);
  assert.doesNotMatch(code(rg).replace(/echo "info[^\n]*/g, ''), /IND_ALL|independent/, 'the independent roles appear only in information lines');
  assert.match(rg, /want legacy_secret_stored/);
  assert.match(rg, /echo "info independent_roles_exist_and_login=/);
  assert.match(retireSh, /common_gates\nretire_gates/);
});

test('M6: the verifier requires --head, hashes its own file into the first output line and refuses to run without a hash; the README names who runs it', () => {
  assert.match(verify, /usage: n7-verify\.sh --expect retired\|restored --head <40 hex candidate head>/);
  assert.match(verify, /\[\[ "\$HEAD_SHA" =~ \^\[0-9a-f\]\{40\}\$ \]\]/);
  assert.match(verify, /echo "n7-verify script_sha256=\$SELF_SHA candidate_head=\$HEAD_SHA expect=\$EXP"/);
  assert.match(verify, /\[\[ "\$SELF_SHA" =~ \^\[0-9a-f\]\{64\}\$ \]\] \|\| \{ echo "could not check: the hash of this script file cannot be computed/);
  assert.ok(verify.indexOf('script_sha256=') < verify.indexOf('kx_secret_get'), 'the header is printed before any secret is read');
  assert.match(readme, /output-reading verification, which is NOT a second independent run/);
  assert.match(readme, /same `script_sha256`/);
});

test('M2: both remove-env documents guard the rollback target and the README tells the operator to restore first', () => {
  for (const f of ['providersplit-switch2-remove-env.sh', 'marketplacesplit-switch-remove-env.sh']) assert.match(rd(f), /chk rollback_target REFUSED "\(the old login\(s\)\$nl are NOLOGIN[^\n]*" 8/, f);
  assert.match(readme, /run `kiorly-test-n7-legacy-login-restore` before any rollback to a pre-switch configuration/);
});
