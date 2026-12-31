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

test('A7 sitting wording (Q-1019 R2/R3): the two N7 documents are outside the H0 sitting set (DEFERRED_N7) and printTargets; founder-only C15 step; no forward instruction to add them to EXPECTED_ADD and no hard-coded old/future totals', () => {
  const readme = rd('README.md');
  for (const [n, t] of [['README.md', readme], ['n7-legacy-login.tf', tf]]) {
    assert.match(t, /DEFERRED_N7|outside the (?:H0 )?sitting set/, `${n}: states the two N7 documents are outside the sitting set (DEFERRED_N7)`);
    assert.match(t, /printTargets/, `${n}: names printTargets as unaffected`);
    assert.match(t, /targeted plan[^.\n]*unaffected/i, `${n}: states the targeted plan is unaffected`);
    assert.match(t, /C15/, `${n}: names the C15 founder window`);
    assert.match(t, /founder/i, `${n}: says the founder runs the N7 apply`);
    assert.match(t, /STOP/, `${n}: says a saved plan containing either N7 document is a STOP`);
    assert.match(t, /OUTSIDE_SET/, `${n}: says an untargeted plan reports the N7 addresses as OUTSIDE_SET`);
    assert.doesNotMatch(t, /must add\s+`?n7_legacy_login_retire`?/, `${n}: no instruction to add the N7 documents to EXPECTED_ADD`);
    assert.doesNotMatch(t, /EXPECTED_ADD \(16 -> 18\)|DOC_NAMES \(30 -> 32\)|16 -> 18|30 -> 32/, `${n}: no hard-coded old/future A7 totals`);
    assert.doesNotMatch(t, /intentionally NOT changed here|A7 re-derives/i, `${n}: no stale "constants intentionally NOT changed here" / "A7 re-derives" claim`);
  }
  assert.match(readme, /applied separately by the founder/, 'README: the two N7 documents are applied separately by the founder with their own targeted plan and review');
  assert.match(tf, /applied separately by the founder/, 'tf: the two N7 documents are applied separately by the founder with their own targeted plan and review');
});

test('naming: the new files carry no account, host or key material', () => {
  for (const [n, t] of Object.entries(ALL)) {
    assert.doesNotMatch(t, /AKIA[0-9A-Z]{12}|\b\d{12}\b|-----BEGIN|arn:aws/, n);
  }
  assert.ok(ROLES_DIR.length > 0);
});
