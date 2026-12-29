// Q-410 (C5 precondition R8, coordinator ruling `_docs/agent-mailbox/20261228T1155Z-claude-coordinator-to-cursor-ANSWER-pr-921-section-9-rulings.md` items 1 to 3):
// the plan row `marketplace_on_target_database` of `providersplit-p5a.sh` compares the database the running Marketplace container is configured with (its DATABASE_URL) with the
// typed `confirmTarget`, and a read-only session on that database must answer `current_database()` with the same name under a HARD timeout. Empty, error, timeout or a different
// name is `FAIL unknown want=<C> reason=<why>`, never PASS; `confirmTarget=none` is INFO (not counted, not PASS). Option A: apply, seed and unseed are refused unless the row is
// PASS platform; reverse and verify stay open (the line `case "$M" in reverse|verify) ... NF=0`).
// The REAL document text (library prelude + script, parameters filled like SSM does) runs under bash >= 4 with a docker stub that answers the container questions and the psql
// reads from words in the environment (no database, no container, no AWS). GNU `timeout` is the real one: the stubbed hang proves the hard timeout.
// The mutation runner at the end applies one mutant per branch of the new row and asserts every mutant is killed by at least one case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMarketplaceTarget } from './p5a-marketplace-target-check.mjs';

const AR = join(dirname(fileURLToPath(import.meta.url)), '../../infra/tofu/live/staging/frankfurt/agent-roles');
const P5A = readFileSync(join(AR, 'providersplit-p5a.sh'), 'utf8');
const LIB = readFileSync(join(AR, 'providersplit-switch2-lib.sh'), 'utf8');
const TF = readFileSync(join(AR, 'providersplit-p5a.tf'), 'utf8');
const OLD_PIN = '594a8096a1bbadbf8b6357f14f0a9eb08af258919b4e9ba1ec33bf24c1fb08c9';

const findBash = () => {
  for (const b of [process.env.Q322_BASH, '/opt/homebrew/bin/bash', '/usr/local/bin/bash', '/bin/bash', 'bash'].filter(Boolean)) {
    const r = spawnSync(b, ['-c', 'printf %s "${BASH_VERSINFO[0]}"'], { encoding: 'utf8' });
    if (r.status === 0 && Number(r.stdout) >= 4) return b;
  }
  return null;
};
const BASH = findBash();
const GNU_TIMEOUT = /GNU coreutils/.test(spawnSync('timeout', ['--version'], { encoding: 'utf8' }).stdout ?? '');
const skip = BASH && GNU_TIMEOUT ? false : 'needs bash >= 4 (declare -A) and GNU timeout (CI ubuntu has both)';

// docker stub: TOPO=pre|post (post: the dedicated Marketplace container runs on kiorly_marketplace), STATE=A|Q (table ACTIVE or QUARANTINED),
// SEEN=ok|hang|hang-ignore-term|error|empty|other (the answer of the read-only `select current_database()` session).
const DOCKER = String.raw`#!/bin/bash
printf '%s\n' "$*" >> "$FX/docker.log"
case "$1" in
  inspect) case "$*" in *kx-test-platform-marketplace-1*) [ "$TOPO" = post ] && { echo running; exit 0; }; exit 1;; esac; echo running; exit 0;;
  exec) shift; while [[ "$1" == -* ]]; do shift; done; c="$1"; shift
    if [ "$1" = printenv ]; then
      case "$c" in
        kx-test-platform-marketplace-1) [ "$TOPO" = post ] && { echo 'postgresql://role:pw@postgres:5432/kiorly_marketplace?schema=public'; exit 0; }; exit 1;;
        kx-test-platform-api-1) echo 'postgresql://role:pw@postgres:5432/platform?schema=public'; exit 0;;
        kx-test-platform-provider-1) echo 'postgresql://role:pw@postgres:5432/kiorly_provider'; exit 0;;
      esac; exit 1
    fi
    [ "$1" = psql ] || exit 0
    db=""; sql=""; file=no; prev=""
    for a in "$@"; do [ "$prev" = -d ] && db="$a"; [ "$prev" = -c ] && sql="$a"; [ "$prev" = -f ] && [ "$a" = - ] && file=yes; prev="$a"; done
    if [ "$file" = yes ]; then
      in="$(cat)"; printf -- '--- db=%s\n%s\n' "$db" "$in" >> "$FX/sql.log"
      case "$in" in
        *"'relkind='"*) printf '%s\n' relkind=r views=0 fk_out=0 fk_in=0 triggers=0 policies=0 rls=0 publications=0 inherits=0 owned_sequences=0 stat_objects=0 rules=0 func_refs=0 view_text_refs=0 columns=20 indexes=4 event_triggers=0 other_sessions_naming_it=0 server_major=170000;;
        *concat_ws*) echo 0123456789abcdef0123456789abcdef;;
      esac
      exit 0
    fi
    printf -- '--- db=%s\n%s\n' "$db" "$sql" >> "$FX/sql.log"
    case "$sql" in
      'select current_database()')
        case "$SEEN" in
          ok) echo "$db";;
          hang) exec sleep 20;;
          hang-ignore-term) trap '' TERM; exec sleep 20;;
          error) echo "$db"; exit 2;;
          empty) echo;;
          other) echo postgres;;
        esac; exit 0;;
      *to_regclass*VerticalBooking_p5_retired*) [ "$STATE" = Q ] && echo t || echo f;;
      *to_regclass*VerticalBooking*) [ "$STATE" = Q ] && echo f || echo t;;
      *information_schema.columns*) echo 20;;
      *'coalesce(md5(string_agg'*) echo '0 empty';;
      *'select count(*) from'*) echo 0;;
      *clock_timestamp*) echo '2026-12-28 10:00:00.000';;
      *) echo;;
    esac
    exit 0;;
  logs) exit 0;;
  *) exit 0;;
esac
`;

function runDoc(script, { mode = 'plan', confirmTarget = 'platform', rows = '10', topo = 'pre', state = 'A', seen = 'ok' } = {}) {
  const fx = mkdtempSync(join(tmpdir(), 'q410-p5a-'));
  for (const d of ['bin', 'sw', 'run', 'state']) mkdirSync(join(fx, d), { recursive: true });
  writeFileSync(join(fx, 'bin/docker'), DOCKER); chmodSync(join(fx, 'bin/docker'), 0o755);
  writeFileSync(join(fx, 'bin/flock'), '#!/bin/bash\nexit 0\n'); chmodSync(join(fx, 'bin/flock'), 0o755);
  writeFileSync(join(fx, 'kx-lib.sh'), 'export KX_ENV=test KX_DB_MODE=host\nkx_log() { :; }\n');
  let doc = `${LIB}\n${script}`;
  for (const [k, v] of Object.entries({ mode, confirmTarget, rows })) doc = doc.split(`{{${k}}}`).join(v);
  writeFileSync(join(fx, 'doc.sh'), doc);
  const env = {
    PATH: `${join(fx, 'bin')}:${process.env.PATH}`, FX: fx, TOPO: topo, STATE: state, SEEN: seen,
    KX_LIB: join(fx, 'kx-lib.sh'), KX_DOCKER: join(fx, 'bin/docker'), KX_PG_CONTAINER: 'kx-test-postgres-1', KX_SWITCH_STATE: join(fx, 'sw'),
    KX_LOCK: join(fx, 'lock'), KX_RUN: join(fx, 'run'), KX_P5A_STATE: join(fx, 'state'),
  };
  const t0 = Date.now();
  return new Promise((resolve) => {
    const p = spawn(BASH, [join(fx, 'doc.sh')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { out += b; });
    const kill = setTimeout(() => p.kill('SIGKILL'), 60000);
    p.on('close', (rc) => {
      clearTimeout(kill);
      const rd = (f) => { try { return readFileSync(join(fx, f), 'utf8'); } catch { return ''; } };
      const r = { rc, out, sql: rd('sql.log'), ms: Date.now() - t0 };
      rmSync(fx, { recursive: true, force: true });
      resolve(r);
    });
  });
}

const ROW = (verdict, detail) => new RegExp(`^marketplace_on_target_database\\s+${verdict}\\s+${detail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'm');
const RENAME_TO_RETIRED = 'alter table public."VerticalBooking" rename to "VerticalBooking_p5_retired";';
const RENAME_BACK = 'alter table public."VerticalBooking_p5_retired" rename to "VerticalBooking";';
const WRITES = /rename to|insert into|delete from/;
const refused = (r, mode) => {
  assert.equal(r.rc, 3, r.out);
  assert.match(r.out, new RegExp(`^p5a_${mode}=REFUSED rows=\\d+ failed=\\d+ blockers=.*\\bmarketplace_on_target_database\\b.*\\(nothing changed\\)$`, 'm'));
  assert.doesNotMatch(r.sql, WRITES, 'no write statement reached the database');
};
const notRefusedByRow = (r, mode) => {
  assert.notEqual(r.rc, 3, r.out);
  assert.doesNotMatch(r.out, new RegExp(`p5a_${mode}=REFUSED`));
};
// The R8 checker (PR 921) reads the plan output: only PASS platform passes.
const checker = (r, verdict, value, reason) => assert.deepEqual({ ...checkMarketplaceTarget(r.out) }, { verdict, value, reason }, r.out);

// Each case takes the script text, so the mutation runner can run the same cases against a mutant. Fast cases first, the hang cases last.
const CASES = [
  ['before B3, confirmTarget=platform: plan reads PASS platform and READY', async (s) => {
    const r = await runDoc(s, { mode: 'plan' });
    assert.equal(r.rc, 0, r.out); assert.match(r.out, ROW('PASS', 'platform')); assert.match(r.out, /^p5a_plan=READY rows=\d+ failed=0$/m);
    assert.match(r.sql, /--- db=platform\nselect current_database\(\)/, 'the session check runs on the derived database');
    checker(r, 'PASS', 'platform', 'ok');
  }],
  ['after B3 (Marketplace on kiorly_marketplace), confirmTarget=platform: plan reads FAIL kiorly_marketplace want=platform and NOT_READY with the row as blocker', async (s) => {
    const r = await runDoc(s, { mode: 'plan', topo: 'post' });
    assert.equal(r.rc, 0, r.out); assert.match(r.out, ROW('FAIL', 'kiorly_marketplace want=platform reason=wrong-database'));
    assert.match(r.out, /^p5a_plan=NOT_READY rows=\d+ failed=1 blockers= marketplace_on_target_database$/m);
    checker(r, 'FAIL', 'kiorly_marketplace', 'row-fail');
  }],
  ['after B3: apply is REFUSED (exit 3) and no rename reaches the database', async (s) => refused(await runDoc(s, { mode: 'apply', topo: 'post' }), 'apply')],
  ['after B3: seed is REFUSED (exit 3) and no insert reaches the database', async (s) => refused(await runDoc(s, { mode: 'seed', topo: 'post' }), 'seed')],
  ['after B3: unseed is REFUSED (exit 3) and no delete reaches the database', async (s) => refused(await runDoc(s, { mode: 'unseed', topo: 'post' }), 'unseed')],
  ['before B3 with PASS platform: apply is not refused by the row and the rename reaches the database', async (s) => {
    const r = await runDoc(s, { mode: 'apply' });
    notRefusedByRow(r, 'apply'); assert.match(r.out, ROW('PASS', 'platform')); assert.ok(r.sql.includes(RENAME_TO_RETIRED), r.sql);
  }],
  ['before B3 with PASS platform: seed and unseed are not refused by the row (insert and delete reach the database)', async (s) => {
    const a = await runDoc(s, { mode: 'seed' }); notRefusedByRow(a, 'seed'); assert.match(a.sql, /insert into public\."VerticalBooking"/);
    const b = await runDoc(s, { mode: 'unseed' }); notRefusedByRow(b, 'unseed'); assert.match(b.sql, /delete from public\."VerticalBooking" where "id" like 'p5a-drill-%'/);
  }],
  ['after B3: reverse stays open (the row is information there) and the rename back reaches the database', async (s) => {
    const r = await runDoc(s, { mode: 'reverse', topo: 'post', state: 'Q' });
    notRefusedByRow(r, 'reverse'); assert.match(r.out, ROW('FAIL', 'kiorly_marketplace want=platform reason=wrong-database'));
    assert.match(r.out, /note: the rows above are information in reverse/); assert.ok(r.sql.includes(RENAME_BACK), r.sql);
  }],
  ['after B3: verify stays open (exit 0, p5a_verify=PASS) with confirmTarget platform and none', async (s) => {
    const a = await runDoc(s, { mode: 'verify', topo: 'post' }); assert.equal(a.rc, 0, a.out); assert.match(a.out, /^p5a_verify=PASS /m);
    const b = await runDoc(s, { mode: 'verify', topo: 'post', confirmTarget: 'none' }); assert.equal(b.rc, 0, b.out); assert.match(b.out, ROW('INFO', 'unconfirmed kiorly_marketplace'));
  }],
  ['confirmTarget=none: the row is INFO unconfirmed platform, never PASS (and not counted)', async (s) => {
    const r = await runDoc(s, { mode: 'plan', confirmTarget: 'none' });
    assert.equal(r.rc, 0, r.out); assert.match(r.out, ROW('INFO', 'unconfirmed platform')); assert.doesNotMatch(r.out, /^marketplace_on_target_database\s+PASS/m);
    assert.match(r.out, /^p5a_plan=READY /m);
    checker(r, 'FAIL', null, 'not-pass');
  }],
  ['confirmTarget=none does not skip the session check: a session error is FAIL unknown want=none and plan is NOT_READY', async (s) => {
    const r = await runDoc(s, { mode: 'plan', confirmTarget: 'none', seen: 'error' });
    assert.match(r.out, ROW('FAIL', 'unknown want=none reason=session-error')); assert.match(r.out, /^p5a_plan=NOT_READY .*marketplace_on_target_database/m);
  }],
  ['a session error (psql exits non-zero even though it printed the right name) is FAIL unknown reason=session-error and apply is REFUSED', async (s) => {
    const r = await runDoc(s, { mode: 'apply', seen: 'error' }); assert.match(r.out, ROW('FAIL', 'unknown want=platform reason=session-error')); refused(r, 'apply');
  }],
  ['an empty session answer is FAIL unknown reason=session-empty and apply is REFUSED', async (s) => {
    const r = await runDoc(s, { mode: 'apply', seen: 'empty' }); assert.match(r.out, ROW('FAIL', 'unknown want=platform reason=session-empty')); refused(r, 'apply');
  }],
  ['a session that lands on another database is FAIL unknown reason=session-mismatch and apply is REFUSED', async (s) => {
    const r = await runDoc(s, { mode: 'apply', seen: 'other' }); assert.match(r.out, ROW('FAIL', 'unknown want=platform reason=session-mismatch')); refused(r, 'apply');
  }],
  ['stubbed hang: the session query is killed by the hard timeout, FAIL unknown reason=timeout, apply REFUSED, well before the stub would answer', async (s) => {
    const r = await runDoc(s, { mode: 'apply', seen: 'hang' });
    assert.match(r.out, ROW('FAIL', 'unknown want=platform reason=timeout')); refused(r, 'apply'); checker(r, 'FAIL', 'unknown', 'row-fail');
    assert.ok(r.ms < 15000, `the hang was cut by the timeout (took ${r.ms} ms; the stub sleeps 20 s)`);
  }],
  ['stubbed hang that ignores TERM: KILL after the grace period, still FAIL unknown reason=timeout, seed REFUSED', async (s) => {
    const r = await runDoc(s, { mode: 'seed', seen: 'hang-ignore-term' });
    assert.match(r.out, ROW('FAIL', 'unknown want=platform reason=timeout')); refused(r, 'seed');
    assert.ok(r.ms < 15000, `the hang was killed after the grace period (took ${r.ms} ms; the stub sleeps 20 s)`);
  }],
];

for (const [name, fn] of CASES) test(`Q-410 p5a target row: ${name}`, { skip, timeout: 90000 }, () => fn(P5A));

// The row as a function, run alone: an empty derived name never opens a session (unreachable through the document today, because the empty-name refusal exits first,
// but the row stays fail-closed on its own if that refusal is ever moved). `timeout` is shadowed by a shell function here so any session attempt is recorded.
const ROW_FN = P5A.match(/^target_row\(\) \{[\s\S]*?^\}$/m)?.[0];
const runRowFn = (script, vars) => {
  const fn = script.match(/^target_row\(\) \{[\s\S]*?^\}$/m)?.[0];
  assert.ok(fn, 'target_row() is defined in providersplit-p5a.sh');
  const prog = [
    'set -u', 'CALLS="$(mktemp)"', 'row() { printf "%s|%s|%s\\n" "$1" "$2" "$3"; }', 'timeout() { printf x >> "$CALLS"; printf "%s\\n" platform; }',
    `DK=docker-unused PGC=pg SEEN_S=8 market_db='${vars.market_db}' DBM='${vars.market_db}' C='${vars.C}'`, fn, 'target_row',
    'echo "session_calls=$(wc -c < "$CALLS" | tr -d " ")"', 'rm -f "$CALLS"',
  ].join('\n');
  const r = spawnSync('bash', ['-c', prog], { encoding: 'utf8' });
  return `${r.stdout}${r.stderr}`;
};
const ROW_FN_CASES = [
  ['an empty derived name is FAIL unknown reason=derived-empty and opens no session', (s) => {
    const out = runRowFn(s, { market_db: '', C: 'platform' });
    assert.match(out, /^marketplace_on_target_database\|FAIL\|unknown want=platform reason=derived-empty$/m, out); assert.match(out, /^session_calls=0$/m, out);
  }],
  ['a derived name opens exactly one session and PASSes when the answer matches', (s) => {
    const out = runRowFn(s, { market_db: 'platform', C: 'platform' });
    assert.match(out, /^marketplace_on_target_database\|PASS\|platform$/m, out); assert.match(out, /^session_calls=1$/m, out);
  }],
];
for (const [name, fn] of ROW_FN_CASES) test(`Q-410 p5a target row (function alone): ${name}`, () => fn(P5A));

test('Q-410 p5a static: the always-true row is gone, the new row runs under a hard timeout before the reverse/verify reset, confirmTarget stays platform|none, the sha pin is the new reviewed one', () => {
  const code = P5A.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.ok(!code.includes('[ "${market_db:-$DBM}" = "$DBM" ]'), 'the tautological comparison is replaced');
  assert.ok(ROW_FN, 'target_row() is defined');
  assert.match(ROW_FN, /seen="\$\(timeout -k 2 "\$SEEN_S" "\$DK" exec "\$PGC" psql -U postgres -d "\$DBM" -X -A -t -v ON_ERROR_STOP=1 -c 'select current_database\(\)' <\/dev\/null 2>\/dev\/null\)"; rc=\$\?/);
  assert.match(code, /^SEEN_S=8$/m, 'hard timeout of 8 seconds (KILL 2 seconds later)');
  assert.equal((code.match(/^target_row$/gm) ?? []).length, 1, 'the row is evaluated exactly once');
  assert.equal((code.match(/row marketplace_on_target_database /g) ?? []).length, 4, 'four verdict lines (unknown, none, PASS, wrong database)');
  const at = code.search(/^target_row$/m);
  assert.ok(at > code.indexOf('row provider_on_owner_database'), 'after the topology rows');
  assert.ok(at < code.indexOf('case "$M" in reverse|verify)'), 'before the reverse/verify reset, so it counts in plan, apply, seed and unseed');
  assert.ok(at > code.indexOf('DBM="$market_db"'), 'after the derived target is set');
  assert.match(code, /^case "\$C" in platform\|none\) ;; \*\) echo "refused: unknown confirmTarget"; exit 2;; esac$/m, 'confirmTarget words unchanged (option A)');
  assert.match(code, /^case "\$M" in apply\|reverse\|seed\|unseed\) \[ "\$C" = platform \] \|\| \{ echo "refused: \$M needs confirmTarget=platform"; exit 2; \};; esac$/m);
  assert.match(TF, /confirmTarget = \{ type = "String", description = "[^"]*marketplace_on_target_database[^"]*", allowedPattern = "\^\(platform\|none\)\$", default = "none" \}/, 'allowedPattern unchanged, description names the row');
  const sha = createHash('sha256').update(P5A).digest('hex');
  const pin = TF.match(/p5a_sha\s+=\s+"([0-9a-f]{64})"/)?.[1];
  assert.equal(pin, sha, 'the reviewed sha256 pin equals the script');
  assert.notEqual(pin, OLD_PIN, 'the pin moved with the script change (reviewed in the same diff)');
});

// ---------------- mutation runner: one mutant per branch of the new row; every mutant must be killed by at least one case ----------------
const MUTANTS = [
  ['swap $C for $DBM in the PASS comparison', 'elif [ "$market_db" = "$C" ]; then', 'elif [ "$market_db" = "$DBM" ]; then'],
  ['drop the unknown branch', 'if [ -n "$why" ]; then row marketplace_on_target_database FAIL', 'if false; then row marketplace_on_target_database FAIL'],
  ['PASS on confirmTarget=none', 'row marketplace_on_target_database INFO "unconfirmed $market_db"', 'row marketplace_on_target_database PASS "$market_db"'],
  ['none skips the session check', 'if [ -n "$why" ]; then', 'if [ -n "$why" ] && [ "$C" != none ]; then'],
  ['wrong database is not counted', 'row marketplace_on_target_database FAIL "$market_db want=$C reason=wrong-database"', 'row marketplace_on_target_database INFO "$market_db want=$C reason=wrong-database"'],
  ['ignore the session answer (mismatch)', 'elif [ "$seen" != "$market_db" ]; then why=session-mismatch', 'elif false; then why=session-mismatch'],
  ['ignore an empty session answer', 'elif [ -z "$seen" ]; then why=session-empty', 'elif false; then why=session-empty'],
  ['ignore the session exit code', 'elif [ "$rc" != 0 ]; then why=session-error', 'elif false; then why=session-error'],
  ['no hard timeout', 'timeout -k 2 "$SEEN_S" "$DK" exec', '"$DK" exec'],
  ['no KILL after the grace period', 'timeout -k 2 "$SEEN_S"', 'timeout "$SEEN_S"'],
  ['timeout longer than the hang', 'SEEN_S=8\n', 'SEEN_S=30\n'],
  ['exit 124 (TERM) not read as timeout', 'elif [ "$rc" = 124 ] || [ "$rc" = 137 ]; then why=timeout', 'elif [ "$rc" = 137 ]; then why=timeout'],
  ['exit 137 (KILL) not read as timeout', 'elif [ "$rc" = 124 ] || [ "$rc" = 137 ]; then why=timeout', 'elif [ "$rc" = 124 ]; then why=timeout'],
  ['session opened with an empty derived name', 'if [ -n "$market_db" ]; then seen=', 'if true; then seen='],
  ['drop the derived-empty branch', 'if [ -z "$market_db" ]; then why=derived-empty', 'if false; then why=derived-empty'],
  ['the row is never evaluated', '\ntarget_row\n', '\n:\n'],
  ['the tautological row is back', '\ntarget_row\n', '\nrow marketplace_on_target_database PASS "$market_db"\n'],
];

test('Q-410 p5a mutation runner: every branch of the new row has a mutant and every mutant is killed', { skip, timeout: 600000, concurrency: true }, async (t) => {
  await Promise.all(MUTANTS.map(([name, from, to]) => t.test(`mutant: ${name}`, async (st) => {
    assert.equal(P5A.split(from).length - 1, 1, `the mutated fragment occurs exactly once: ${JSON.stringify(from)}`);
    const m = P5A.replace(from, to);
    for (const [cname, fn] of ROW_FN_CASES) { try { fn(m); } catch { st.diagnostic(`killed by: ${cname}`); return; } }
    for (const [cname, fn] of CASES) { try { await fn(m); } catch { st.diagnostic(`killed by: ${cname}`); return; } }
    assert.fail(`mutant survived: ${name}`);
  })));
});
