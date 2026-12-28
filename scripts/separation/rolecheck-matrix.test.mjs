import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { CONFIGS, MUTATIONS, sweepSql, grantDryRun, parseCreateTables, buildCatalog, buildMatrix, classify, judge, rolesOf, runMatrix, scratchDoc, summarise, verdict, guardedTables, setupSql, schemaSql } from './rolecheck-matrix.mjs';

const others = (n) => Array.from({ length: n }, (_, i) => `o${i}`);

test('roles and databases are parameters, nothing is shared between the three databases', () => {
  const names = CONFIGS.map((c) => Object.values(rolesOf(c)).join());
  assert.equal(new Set(names).size, 3);
  assert.deepEqual(CONFIGS.map((c) => c.db), ['kiorly_provider', 'kiorly_marketplace', 'platform']);
  for (const c of CONFIGS) {
    const m = buildMatrix(c, others(9));
    assert.ok(m.every((x) => x.db === c.db || others(9).includes(x.db)), 'only the own and the foreign databases are touched');
    assert.ok(!JSON.stringify(m).includes('kiorly_provider') || c.key === 'provider', 'no other database role or name leaks in');
  }
});

test('every foreign database is denied for runtime, jobs and migrator (CONNECT_DENIED)', () => {
  for (const c of CONFIGS) {
    const m = buildMatrix(c, others(9));
    for (const role of ['runtime', 'jobs', 'migrator']) {
      assert.equal(m.filter((x) => x.role === role && x.expect === 'CONNECT_DENIED').length, 9, `${c.key} ${role}`);
    }
  }
});

test('matrix sizes are pinned: a silently shrunk matrix fails here', () => {
  const size = (c) => { const m = buildMatrix(c, others(9)); const k = buildCatalog(c); return [m.filter((x) => x.kind === 'allow').length, m.filter((x) => x.kind === 'deny').length + k.filter((x) => x.kind === 'deny').length]; };
  assert.deepEqual(size(CONFIGS[0]), [10, 106]);
  assert.deepEqual(size(CONFIGS[1]), [9, 60]);
  assert.deepEqual(size(CONFIGS[2]), [9, 61]);
});

test('Q-436: PayWebhookInbox is not jobs-readable: explicit jobs SELECT deny (provider, platform), runtime SELECT allowed (provider), c13 has no exception', () => {
  for (const c of CONFIGS) {
    assert.ok(!c.jobs.includes('PayWebhookInbox'), `${c.key}: PayWebhookInbox is not a jobs table`);
    assert.ok(!Object.hasOwn(c, 'inboxWriteDenied'), `${c.key}: no inbox allowance flag remains`);
    const c13 = buildCatalog(c).find((x) => x.id === 'c13');
    assert.ok(!/PayWebhookInbox/.test(c13.sql), `${c.key}: c13 has no PayWebhookInbox exception`);
    assert.match(c13.sql, /c\.relname not in \('OutboxEvent','InboxEvent'\)/, `${c.key}: c13 allows only the outbox/inbox pair`);
  }
  const p = buildMatrix(CONFIGS[0], []);
  const j = p.find((x) => x.id === 'j08');
  assert.deepEqual({ kind: j.kind, role: j.role, expect: j.expect, sql: j.sql }, { kind: 'deny', role: 'jobs', expect: '42501', sql: 'select count(*) from public."PayWebhookInbox"' });
  assert.ok(!p.some((x) => x.role === 'jobs' && x.kind === 'allow' && x.sql.includes('PayWebhookInbox')), 'no jobs allowance on PayWebhookInbox');
  assert.ok(!p.some((x) => x.id === 'j09'), 'the old jobs SELECT allowance cell is gone');
  const r = p.find((x) => x.id === 'r27');
  assert.deepEqual({ kind: r.kind, role: r.role, sql: r.sql }, { kind: 'allow', role: 'runtime', sql: 'select count(*) from public."PayWebhookInbox"' });
  const pl = buildMatrix(CONFIGS[2], []);
  assert.ok(pl.some((x) => x.id === 'j08' && x.kind === 'deny' && x.role === 'jobs' && x.expect === '42501' && x.sql.includes('"PayWebhookInbox"')), 'platform jobs SELECT on PayWebhookInbox is denied explicitly');
  assert.ok(!buildMatrix(CONFIGS[1], []).some((x) => x.sql.includes('PayWebhookInbox')), 'marketplace baseline has no PayWebhookInbox cell');
});

test('Q-436 scratch schema grants jobs no privilege on PayWebhookInbox; provider runtime keeps SELECT on money tables', () => {
  const st = setupSql(CONFIGS[0], { migrator: 'a', runtime: 'b', jobs: 'c' });
  const schema = schemaSql(CONFIGS[0], st);
  assert.ok(!/grant select on public\."PayWebhookInbox" to kiorly_provider_jobs/.test(schema));
  assert.ok(!/grant select, insert, update, delete on [^\n]*public\."PayWebhookInbox"[^\n]* to kiorly_provider_jobs/.test(schema));
  assert.ok(/grant select on public\."PaymentIntent"[^\n]* to kiorly_provider_runtime/.test(schema));
  const pst = setupSql(CONFIGS[2], { migrator: 'a', runtime: 'b', jobs: 'c' });
  assert.ok(pst.all.includes('PayWebhookInbox'), 'platform synthetic schema carries the pay inbox so the denial cell is executable');
  const pschema = schemaSql(CONFIGS[2], pst);
  assert.ok(!/grant [^\n]*public\."PayWebhookInbox"[^\n]*to kiorly_platform_jobs/.test(pschema));
});

test('money tables add runtime-write, runtime-delete and guard-trigger denials', () => {
  const m = buildMatrix(CONFIGS[0], []);
  assert.equal(m.filter((x) => x.id.startsWith('m-') && x.id !== 'm-override').length, 14);
  assert.equal(m.filter((x) => x.id.startsWith('mt-') && x.expect === 'P0001').length, 15);
  assert.ok(buildMatrix(CONFIGS[1], []).every((x) => !x.id.startsWith('m-')));
});

test('Q-368: the scratch sets the money guard default on money databases only, before the grant document; mt-* stay migrator P0001 denials', () => {
  const src = scratchDoc.toString();
  const guard = "if (cfg.money.length) su('postgres', `alter database ${cfg.db} set kiorly.pay_ledger_guard = 'deny';`);";
  assert.equal(src.split(guard).length, 2, 'exactly one guard statement, gated on money tables');
  assert.ok(src.indexOf(guard) < src.indexOf('su(cfg.db, doc, vars)'), 'set before the grant document runs');
  assert.deepEqual(CONFIGS.map((c) => c.money.length > 0), [true, false, false]);
  const mt = buildMatrix(CONFIGS[0], []).filter((x) => x.id.startsWith('mt-'));
  assert.ok(mt.every((x) => x.kind === 'deny' && x.expect === 'P0001' && x.role === 'migrator'));
  assert.equal(runMatrix(mt, () => '23502').failures, mt.length, 'a NOT NULL failure is not accepted as the guard refusal');
});

test('Q-368: scratch containers are removed with their anonymous volumes (docker rm -fv)', () => {
  const src = readFileSync(new URL('./rolecheck-matrix.mjs', import.meta.url), 'utf8');
  assert.equal((src.match(/sh\(\['rm', '-fv', name\]\)/g) ?? []).length, 2);
  assert.doesNotMatch(src, /sh\(\['rm', '-f', name\]\)/);
});

test('Q-409: the guard probes cover the 15 Provider guarded tables; RefundDestinationChoice is guard-only (runtime keeps DML in grant document 6b)', () => {
  const m = buildMatrix(CONFIGS[0], []);
  const guarded = ['PaymentIntent', 'PaymentAttempt', 'PaymentDispute', 'PaymentMethodToken', 'Refund', 'Payout', 'LedgerTx', 'LedgerEntry', 'PayLink', 'PayLinkIssue', 'PayRoutingDecision', 'PayWebhookInbox', 'PspSettlementFile', 'PspSettlementLine', 'RefundDestinationChoice'];
  assert.deepEqual(guardedTables(CONFIGS[0]), guarded);
  assert.deepEqual(m.filter((x) => x.id.startsWith('mt-')).map((x) => [x.id, x.role, x.expect, x.sql]), guarded.map((t) => [`mt-${t}`, 'migrator', 'P0001', `insert into public."${t}" default values`]));
  assert.ok(!m.some((x) => x.id === 'm-RefundDestinationChoice' || x.id === 'mu-RefundDestinationChoice'));
  for (const c of CONFIGS.slice(1)) assert.deepEqual(guardedTables(c), []);
  const st = setupSql(CONFIGS[0], { migrator: 'a', runtime: 'b', jobs: 'c' });
  const schema = schemaSql(CONFIGS[0], st);
  assert.match(schema, /create table public\."RefundDestinationChoice"/);
  assert.match(schema, /create trigger rc_guard_refunddestinationchoice before insert on public\."RefundDestinationChoice"/);
  const runtimeGrants = schema.split('\n').filter((l) => l.endsWith(' to kiorly_provider_runtime;'));
  assert.ok(runtimeGrants.some((l) => l.startsWith('grant select, insert, update, delete on ') && l.includes('"RefundDestinationChoice"')), 'runtime DML, as in the real grant document');
  assert.ok(runtimeGrants.every((l) => l.startsWith('grant select, insert') || !l.includes('"RefundDestinationChoice"')), 'not in the read-only money grant');
});

test('classify maps psql stderr the way the embedded script does', () => {
  assert.equal(classify(''), 'ok');
  assert.equal(classify('ERROR:  42501'), '42501');
  assert.equal(classify('psql: error: FATAL:  password authentication failed for user "x"'), '28P01');
  assert.equal(classify('FATAL:  permission denied for database "x"\nDETAIL:  User does not have CONNECT privilege.'), 'CONNECT_DENIED');
  assert.match(classify('something odd'), /^other:/);
});

test('judge: an allow needs ok, a deny needs the exact code; an unexpected code never passes', () => {
  assert.equal(judge({ kind: 'allow' }, 'ok'), true);
  assert.equal(judge({ kind: 'allow' }, '42501'), false);
  assert.equal(judge({ kind: 'deny', expect: '42501' }, '42501'), true);
  assert.equal(judge({ kind: 'deny', expect: '42501' }, 'ok'), false);
  assert.equal(judge({ kind: 'deny', expect: '42501' }, '42P01'), false);
  assert.equal(judge({ kind: 'deny', expect: 'CONNECT_DENIED' }, 'other:x'), false);
});

// A fake server that behaves exactly as the matrix expects, with named mutations.
const perfect = (c) => (c.kind === 'allow' ? 'ok' : c.expect);

test('a faithful server passes with 0 failures', () => {
  for (const c of CONFIGS) {
    const s = runMatrix(buildMatrix(c, others(9)), perfect);
    assert.equal(s.failures, 0);
    assert.ok(verdict(s, 0));
  }
});

test('mutation: one denial that is granted turns the run red and names the check', () => {
  const m = buildMatrix(CONFIGS[0], others(9));
  for (const id of ['r14', 'r10', 'j03', 'x-run-o3', 'mt-Refund', 'g04']) {
    const s = runMatrix(m, (c) => (c.id === id ? 'ok' : perfect(c)));
    assert.equal(s.failures, 1, id);
    assert.ok(s.failed[0].startsWith(id));
  }
});

test('mutation: a lost grant (runtime cannot read) and a wrong error class both fail', () => {
  const m = buildMatrix(CONFIGS[1], others(9));
  assert.equal(runMatrix(m, (c) => (c.id === 'r01' ? '42501' : perfect(c))).failures, 1);
  assert.equal(runMatrix(m, (c) => (c.id === 'r11' ? '42P01' : perfect(c))).failures, 1);
});

test('coverage floor: fewer denials than the target fails even with 0 failures; the TEST target is 123', () => {
  const s = summarise([{ kind: 'deny', pass: true }, { kind: 'allow', pass: true }]);
  assert.equal(verdict(s, 1), true);
  assert.equal(verdict(s, 123), false);
  assert.equal(verdict({ ...s, failures: 1 }, 0), false);
});

test('every scratch mutation is defined and targets a distinct weakening', () => {
  const sql = Object.keys(MUTATIONS).map((k) => MUTATIONS[k](CONFIGS[0], CONFIGS[1]));
  assert.equal(new Set(sql).size, sql.length);
  assert.ok(sql.every((s) => /^grant /.test(s)));
});

test('the tool has no target option: only --list or --scratch, otherwise usage exit 2', () => {
  const f = fileURLToPath(new URL('./rolecheck-matrix.mjs', import.meta.url));
  const r = spawnSync('node', [f, '--host', 'db.example.test'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage/);
});

// Scratch container proof (throwaway PostgreSQL 18, synthetic). Opt in: ROLECHECK_SCRATCH=1 (needs docker).
test('scratch: the real roles pass and every mutation is killed', { skip: process.env.ROLECHECK_SCRATCH !== '1' }, () => {
  const f = fileURLToPath(new URL('./rolecheck-matrix.mjs', import.meta.url));
  assert.equal(spawnSync('node', [f, '--scratch'], { encoding: 'utf8' }).status, 0);
  assert.equal(spawnSync('node', [f, '--scratch', '--sweep'], { encoding: 'utf8' }).status, 0, 'the sweep baseline is green, so a sweep kill is the mutation');
  for (const m of Object.keys(MUTATIONS)) {
    const r = spawnSync('node', [f, '--scratch', '--mutate', m], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${m}: ${r.stdout.split('\n').slice(-3).join(' ')}`);
    assert.match(r.stdout, /KILLED/);
  }
});

// ---- grant dry run (V22.5 kernel B1): offline, against the committed grant document and a synthetic baseline
const PLATFORM = CONFIGS.find((c) => c.key === 'platform');
const DOC = readFileSync(new URL('../../infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql', import.meta.url), 'utf8');
const baseline = (names) => [names.map((n) => `-- CreateTable\nCREATE TABLE "${n}" (\n  "id" TEXT NOT NULL\n);`).join('\n\n')];

test('parseCreateTables reads quoted, schema-qualified and commented statements', () => {
  assert.deepEqual(parseCreateTables('-- CREATE TABLE "Ghost" (\nCREATE TABLE "B" (id int);\nCREATE TABLE IF NOT EXISTS public."A" (id int);'), ['A', 'B']);
});

test('dry run: the committed platform grant document is clean against a baseline that holds the sample and jobs tables', () => {
  const res = grantDryRun(PLATFORM, baseline(['PatientProfile', 'FlagValue', 'OutboxEvent', 'InboxEvent', 'EmpiMaster']), DOC);
  assert.deepEqual(res.findings, []);
  assert.equal(res.plan.baselineTables, 5);
  assert.equal(res.plan.tablesWithLedger, 6);
  assert.equal(res.plan.runtime.dmlTables, 5, 'the ledger is excluded from runtime DML');
  assert.deepEqual(res.plan.jobs.dmlTables, ['InboxEvent', 'OutboxEvent']);
});

test('dry run catches a jobs table missing from the baseline, a missing sample table and a foreign prefix', () => {
  assert.ok(grantDryRun(PLATFORM, baseline(['PatientProfile', 'FlagValue', 'OutboxEvent']), DOC).findings.some((x) => x.id === 'g05'));
  assert.ok(grantDryRun(PLATFORM, baseline(['FlagValue', 'OutboxEvent', 'InboxEvent']), DOC).findings.some((x) => x.id === 'g06'));
  const bad = DOC.replace(/kiorly_platform_jobs/g, 'kiorly_provider_jobs');
  assert.ok(grantDryRun(PLATFORM, baseline(['PatientProfile', 'FlagValue', 'OutboxEvent', 'InboxEvent']), bad).findings.some((x) => x.id === 'g01'));
});

test('dry run catches a widened jobs list, a PUBLIC grant and a wrong database name', () => {
  const t = baseline(['PatientProfile', 'FlagValue', 'OutboxEvent', 'InboxEvent', 'InboundEventInbox']);
  assert.ok(grantDryRun(PLATFORM, t, DOC.replace("ARRAY['OutboxEvent','InboxEvent']", "ARRAY['OutboxEvent','InboxEvent','InboundEventInbox']")).findings.some((x) => x.id === 'g04'));
  assert.ok(grantDryRun(PLATFORM, t, `${DOC}\nGRANT SELECT ON ALL TABLES IN SCHEMA public TO PUBLIC;`).findings.some((x) => x.id === 'g03'));
  assert.ok(grantDryRun(PLATFORM, t, DOC.replace(/DATABASE :"kdb" /g, 'DATABASE kiorly_platform ')).findings.some((x) => x.id === 'g02'));
});

test('dry run is parameterised: the same document is refused for the marketplace config', () => {
  const m = CONFIGS.find((c) => c.key === 'marketplace');
  assert.ok(grantDryRun(m, baseline(['Order', 'Listing', 'OutboxEvent', 'InboxEvent']), DOC).findings.some((x) => x.id === 'g01'));
});

// ---- B1/B2 (review of PR 830): per-role privilege matrix, red-first probes against the committed grant document
const T4 = baseline(['PatientProfile', 'FlagValue', 'OutboxEvent', 'InboxEvent']);
const ids = (doc, id) => grantDryRun(PLATFORM, T4, doc).findings.filter((x) => x.id === id);
const without = (re) => { const d = DOC.replace(re, ''); assert.notEqual(d, DOC, `probe pattern did not match: ${re}`); return d; };

test('matrix: the committed document matches the expected matrix exactly (no missing, extra or altered)', () => {
  const res = grantDryRun(PLATFORM, T4, DOC);
  assert.deepEqual(res.findings, []);
  assert.equal(res.plan.matrix.missing + res.plan.matrix.extra + res.plan.matrix.altered, 0);
  assert.equal(res.plan.matrix.found, res.plan.matrix.expected);
});

test('matrix missing: sequence grant to runtime, ownership loop and REVOKE ALL FROM PUBLIC are each reported as missing', () => {
  assert.ok(ids(without(/GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_platform_runtime;/), 'g10').some((x) => /sequences:\*@public\|kiorly_platform_runtime/.test(x.msg)));
  const noOwn = DOC.replace(/DO \$\$\nDECLARE r record;\nBEGIN\n  FOR r IN SELECT schemaname[\s\S]*?END \$\$;/, '');
  assert.notEqual(noOwn, DOC);
  assert.equal(ids(noOwn, 'g10').filter((x) => /OWNER\|(table|sequence|type|function)\|kiorly_platform_migrator/.test(x.msg)).length, 4);
  assert.ok(ids(without(/REVOKE ALL ON DATABASE :"kdb" FROM PUBLIC;/), 'g10').some((x) => /database:platform\|PUBLIC/.test(x.msg)));
});

test('matrix extra: an extra role, jobs widened outside the array, TRUNCATE to runtime and PUBLIC in a grantee list', () => {
  assert.ok(grantDryRun(PLATFORM, T4, `${DOC}\nGRANT SELECT ON ALL TABLES IN SCHEMA public TO kiorly_platform_admin;`).findings.some((x) => x.id === 'g01' && /kiorly_platform_admin/.test(x.msg)));
  assert.ok(ids(`${DOC}\nGRANT ALL ON TABLE public."PatientProfile" TO kiorly_platform_jobs;`, 'g11').some((x) => /table:PatientProfile\|kiorly_platform_jobs/.test(x.msg)));
  const tr = `${DOC}\nGRANT TRUNCATE ON ALL TABLES IN SCHEMA public TO kiorly_platform_runtime;`;
  assert.ok(ids(tr, 'g12').some((x) => /tables:\*@public\|kiorly_platform_runtime/.test(x.msg) && /TRUNCATE/.test(x.msg)));
  assert.equal(grantDryRun(PLATFORM, T4, tr).plan.runtime.truncate, 'granted', 'plan is derived from the document, not hard-coded');
  const pub = `${DOC}\nGRANT SELECT ON ALL TABLES IN SCHEMA public TO kiorly_platform_runtime, PUBLIC;`;
  assert.ok(grantDryRun(PLATFORM, T4, pub).findings.some((x) => x.id === 'g03'));
  assert.ok(ids(pub, 'g11').some((x) => /\|PUBLIC/.test(x.msg)));
});

test('matrix altered: a changed privilege list or role target is reported as altered', () => {
  assert.equal(ids(DOC.replace('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_platform_runtime;', 'GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO kiorly_platform_runtime;'), 'g12').length, 1);
  const alt = DOC.replace('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO kiorly_platform_jobs', 'GRANT ALL ON TABLE public.%I TO kiorly_platform_jobs');
  assert.notEqual(alt, DOC);
  assert.ok(ids(alt, 'g12').some((x) => /table:OutboxEvent\|kiorly_platform_jobs/.test(x.msg)));
});

test('plan is derived: missing ledger revoke and a table-wide jobs grant are reflected, not hard-coded', () => {
  assert.equal(grantDryRun(PLATFORM, T4, without(/EXECUTE 'REVOKE ALL ON TABLE public\._prisma_migrations FROM kiorly_platform_runtime';/)).plan.runtime.ledger, 'not revoked');
  assert.equal(grantDryRun(PLATFORM, T4, `${DOC}\nGRANT SELECT ON ALL TABLES IN SCHEMA public TO kiorly_platform_jobs;`).plan.jobs.allOtherTables, 'privilege on all tables');
});

test('cli: unreadable --baseline-dir exits 2 without a stack trace', () => {
  const r = spawnSync('node', [fileURLToPath(new URL('./rolecheck-matrix.mjs', import.meta.url)), '--grant-diff', '--baseline-dir', '/nonexistent-dir-xyz', '--grant-doc', fileURLToPath(new URL('../../infra/tofu/live/staging/frankfurt/agent-roles/platformsplit-roles-apply.sql', import.meta.url))], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.doesNotMatch(r.stderr, /\.mjs:\d+/);
});

// ---- delta review of PR 830 at 4129011b (F1 fail-open syntax, F2 role attributes, F3 narrowed loops and conditions, advisory fail-closed)
const probe = (extra, id) => ids(`${DOC}\n${extra}`, id).length > 0;
test('F1: valid PostgreSQL grant syntax the old regexes ignored is now a finding (TABLE keyword omitted, quoted schema, predefined roles, PUBLIC, multi-role defaults, multi-line lists)', () => {
  assert.ok(probe('GRANT SELECT ON public."PatientProfile" TO PUBLIC;', 'g03'), 'TABLE-less grant to PUBLIC');
  assert.ok(probe('GRANT SELECT ON public."PatientProfile" TO PUBLIC;', 'g11'));
  assert.ok(probe('GRANT ALL ON public."PatientProfile" TO kiorly_platform_jobs;', 'g11'), 'TABLE-less jobs ALL');
  assert.ok(probe('GRANT SELECT ON ALL TABLES IN SCHEMA "public" TO kiorly_platform_jobs;', 'g11'), 'quoted schema');
  assert.ok(probe('GRANT pg_read_all_data TO kiorly_platform_runtime;', 'g11'), 'predefined role to runtime');
  assert.ok(probe('GRANT pg_write_all_data TO kiorly_platform_jobs;', 'g11'), 'predefined role to jobs');
  assert.ok(probe('GRANT pg_read_all_data TO PUBLIC;', 'g03'), 'predefined role to PUBLIC');
  assert.ok(probe('ALTER DEFAULT PRIVILEGES FOR ROLE kiorly_platform_migrator, kiorly_platform_runtime IN SCHEMA public GRANT ALL ON TABLES TO kiorly_platform_jobs;', 'g11'), 'multi-role default privileges');
  assert.ok(probe('GRANT SELECT ON TABLE\n  public."PatientProfile" TO\n  kiorly_platform_runtime,\n  PUBLIC;', 'g03'), 'multi-line grantee list');
  assert.ok(probe('GRANT SELECT ON ALL TABLES IN SCHEMA public TO kiorly_platform_jobs WITH GRANT OPTION;', 'g11'));
  assert.ok(probe('GRANT EXECUTE ON FUNCTION public.secret_fn() TO kiorly_platform_runtime;', 'g11'), 'named function grant (N3)');
});

test('F1 advisory: a GRANT, REVOKE, OWNER or ALTER ROLE statement the parser cannot read fails closed (g15)', () => {
  assert.ok(probe('GRANT FOO BAR;', 'g15'));
  assert.ok(probe('ALTER ROLE kiorly_platform_runtime RENAME TO x;', 'g15'));
  assert.ok(probe('ALTER ROLE kiorly_platform_runtime SET search_path = public;', 'g15'));
  assert.ok(probe('REASSIGN OWNED BY kiorly_platform_runtime TO kiorly_platform_jobs;', 'g15'));
  assert.deepEqual(ids(DOC, 'g15'), [], 'the committed document has no unparsed statement');
});

test('F2: role attributes and role creation are compared (SUPERUSER, BYPASSRLS, CREATEDB, REPLICATION, LOGIN on the owner, unknown roles)', () => {
  for (const a of ['SUPERUSER', 'BYPASSRLS', 'CREATEDB', 'REPLICATION', 'WITH SUPERUSER']) assert.ok(probe(`ALTER ROLE kiorly_platform_runtime ${a};`, 'g12'), a);
  assert.ok(probe("ALTER ROLE kiorly_platform_owner LOGIN PASSWORD 'x';", 'g12'), 'owner becomes a login');
  assert.ok(probe('CREATE ROLE evil LOGIN SUPERUSER;', 'g13'), 'role outside the four');
  assert.ok(probe('CREATE ROLE kiorly_platform_super2 LOGIN SUPERUSER;', 'g13'), 'digit-suffixed role');
  assert.ok(probe('CREATE ROLE kiorly_platform_super2 LOGIN SUPERUSER;', 'g01'));
  assert.equal(grantDryRun(PLATFORM, T4, DOC).plan.matrix.found, grantDryRun(PLATFORM, T4, DOC).plan.matrix.expected);
});

test('F3: a narrowed ownership statement, a conditional grant and a granted ledger are flagged; the plan asserts no unproven coverage', () => {
  const narrow = DOC.replace("EXECUTE format('ALTER TABLE %I.%I OWNER TO kiorly_platform_migrator', r.schemaname, r.tablename);", `EXECUTE format('ALTER TABLE public."PatientProfile" OWNER TO kiorly_platform_migrator');`);
  assert.notEqual(narrow, DOC);
  assert.ok(ids(narrow, 'g12').some((x) => /OWNER\|table\|kiorly_platform_migrator/.test(x.msg)), 'static ownership statement');
  assert.equal(grantDryRun(PLATFORM, T4, narrow).plan.migrator.ownership.table, 'static single object');
  const cond = DOC.replace("IF to_regclass(format('public.%I', t)) IS NOT NULL THEN", "IF t = 'OutboxEvent' AND to_regclass(format('public.%I', t)) IS NOT NULL THEN");
  assert.notEqual(cond, DOC);
  assert.ok(ids(cond, 'g16').length === 1, 'unmodelled condition fails closed');
  assert.deepEqual(ids(DOC, 'g16'), []);
  assert.equal(grantDryRun(PLATFORM, T4, `${DOC}\nGRANT SELECT ON TABLE public._prisma_migrations TO kiorly_platform_runtime;`).plan.runtime.ledger, 'granted');
  const plan = grantDryRun(PLATFORM, T4, DOC).plan;
  assert.equal('owns' in plan.migrator, false, 'no per-table ownership count is asserted');
  assert.match(plan.migrator.coverage, /not proven/);
});

test('N2: comment stripping is string aware (a -- inside a literal does not truncate the statement)', () => {
  const doc = `${DOC}\nSELECT 'a -- b'; GRANT SELECT ON TABLE public."PatientProfile" TO kiorly_platform_jobs; -- trailing comment`;
  assert.ok(ids(doc, 'g11').some((x) => /table:PatientProfile\|kiorly_platform_jobs/.test(x.msg)));
});

// ---- Q-148: the Marketplace config matches the real split baseline and the committed Marketplace grant document
const MARKETPLACE = CONFIGS.find((c) => c.key === 'marketplace');
const MDOC = readFileSync(new URL('../../infra/tofu/live/staging/frankfurt/agent-roles/marketplacesplit-roles-apply.sql', import.meta.url), 'utf8');
const MT = baseline(['ActivationRedemption', 'LabPatientMerge', 'OutboxEvent', 'InboxEvent']);
const mids = (doc, id) => grantDryRun(MARKETPLACE, MT, doc).findings.filter((x) => x.id === id);

test('Q-148: the Marketplace samples are tables of the real baseline, not Order and Listing', () => {
  assert.deepEqual(MARKETPLACE.sample, ['ActivationRedemption', 'LabPatientMerge']);
  assert.equal(grantDryRun(MARKETPLACE, baseline(['Order', 'Listing', 'OutboxEvent', 'InboxEvent']), MDOC).findings.some((x) => x.id === 'g06'), true, 'a baseline without the samples is reported (g06)');
});

test('Q-148: the committed Marketplace document matches the new-database matrix exactly, with the deviations named', () => {
  const res = grantDryRun(MARKETPLACE, MT, MDOC);
  assert.deepEqual(res.findings, []);
  assert.equal(res.plan.matrix.missing + res.plan.matrix.extra + res.plan.matrix.altered, 0);
  assert.equal(res.plan.deviations.length, 3);
  assert.deepEqual(grantDryRun(PLATFORM, T4, DOC).plan.deviations, [], 'the platform matrix has no deviations');
});

test('Q-148: the new-database matrix still catches a bridge, a widened jobs grant and a jobs grant on every sequence', () => {
  assert.ok(mids(`${MDOC}\nGRANT kiorly_marketplace_migrator TO kiorly_marketplace;`, 'g11').length >= 1, 'a bridge membership is extra');
  assert.ok(mids(MDOC.replace("ARRAY['OutboxEvent','InboxEvent']", "ARRAY['OutboxEvent','InboxEvent','LabPatientMerge']"), 'g04').length === 1);
  assert.ok(mids(`${MDOC}\nGRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_marketplace_jobs;`, 'g11').length >= 1);
  assert.ok(mids(`${MDOC}\nGRANT TRUNCATE ON TABLE public."LabPatientMerge" TO kiorly_marketplace_runtime;`, 'g11').length >= 1);
  assert.ok(mids(MDOC.replace(/GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kiorly_marketplace_runtime;/, ''), 'g10').length >= 1, 'a missing runtime sequence grant is reported');
});

test('Q-148: the platform document is still refused for the Marketplace config and the Marketplace document for platform', () => {
  assert.ok(grantDryRun(MARKETPLACE, MT, DOC).findings.some((x) => x.id === 'g01'));
  assert.ok(grantDryRun(PLATFORM, T4, MDOC).findings.some((x) => x.id === 'g01'));
});

test('Q-148: --scratch-doc needs --db, --baseline-dir and --grant-doc (usage exit 2) and refuses an unknown mutation', () => {
  const f = fileURLToPath(new URL('./rolecheck-matrix.mjs', import.meta.url));
  assert.equal(spawnSync('node', [f, '--scratch-doc'], { encoding: 'utf8' }).status, 2);
  const r = spawnSync('node', [f, '--scratch-doc', '--db', 'platform', '--baseline-dir', '/x', '--grant-doc', '/y', '--mutate', 'nope'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /unknown mutation/);
  const bad = spawnSync('node', [f, '--scratch-doc', '--db', 'platform', '--baseline-dir', '/nonexistent-q148', '--grant-doc', '/nonexistent-q148.sql'], { encoding: 'utf8' });
  assert.equal(bad.status, 2, 'unreadable input is a usage-class failure before any container is started');
});

test('Q-148: sweepSql covers three roles times seven privileges and carries no credential', () => {
  const q = sweepSql(MARKETPLACE);
  assert.equal(q.length, 21);
  assert.ok(q.every((x) => /^select '/.test(x) && !/password/i.test(x)));
});
