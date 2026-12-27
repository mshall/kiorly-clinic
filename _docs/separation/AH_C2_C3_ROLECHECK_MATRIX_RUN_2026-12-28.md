# AH-C2 criterion 3: negative-permission matrix run for the Marketplace and platform databases (28 Dec 2026)

Task C3 (coordinator claude-coordinator; class A, risk 1, docs-only). Evidence label for every result below: **FIXTURE_TESTED** (synthetic scratch PostgreSQL, one throwaway container, destroyed afterwards). This report never marks criterion 3 as MET: that needs the `rolecheck view=all` run on TEST (window B4) against the real Marketplace and platform databases, which do not exist yet (Phase B).

Four statuses: implementation `BUILT` (this report); TEST `NOT_RUN`; LIVE `NO`; activation `NOT_ACTIVE`. `[creative-tools]` considered, skipped: measurement report, no design work.

## 1. What was run

| Item | Value |
|---|---|
| Generator | `scripts/separation/rolecheck-matrix.mjs` (W751, Clinic `origin/main`), sha256 `12e69e29c5fdcaaf3721aa229c576bea9216c4da86fd3eb2c0345ac1785ffa36`; exports `buildMatrix`, `buildCatalog`, `runMatrix`, `summarise`, `classify`, `rolesOf` reused unchanged |
| Clinic base | `origin/main` `db9929e9f` |
| Table lists (parameters) | Marketplace repo `origin/main` `5d109af7cb96`, `apps/api/prisma/split/baseline/{marketplace,platform}/migrations/*/migration.sql` (the generated fresh-install baselines). Marketplace: 306 `CREATE TABLE` plus `_prisma_migrations` = 307 base tables (equals `expectedCounts.baseTables` 307 of the manifest). Platform: 186 `CREATE TABLE` (175 baseline + 11 `EmpiAudit`-family unmanaged) plus `_prisma_migrations` = 187 |
| Table list digests (sha256 of the sorted names) | Marketplace `fc2d1d93aaccbfa2aae5e1cb592ad6ae2f7a383d79803e26e85588b0150d26f7`; platform `d6e4164587f69ea2a39baeccd58dd019f416b2d28e165ebe9b20931570989cb3` |
| Grant document applied | `infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql` (W553 N6), sha256 `30451217f667db559aa35821417d6ce6af06be07147a236a7caed497a11fe2c9`, run verbatim with `kiorly_provider` replaced by `kiorly_marketplace` or `kiorly_platform` (4 roles each: `_owner`, `_migrator`, `_runtime`, `_jobs`) |
| Scratch | one `postgres:16` container (server 16.16, the version of the baseline manifests), name prefix `scratch-rolecheck-`, no published port (queries run inside the container over the container IP so `scram-sha-256` is required), random throwaway passwords, removed in a `finally` and on SIGINT/SIGTERM; `docker ps -a` after the run showed no scratch container left. Databases: `kiorly_marketplace`, `kiorly_platform`, an empty `kiorly_provider`, 7 empty `scratch_other_*` (9 foreign databases per role set, the generator default) |
| Schema in scratch | baseline migrations applied as superuser, plus an empty `public._prisma_migrations` (Prisma creates it; the baselines do not), then the grant document (which moves ownership to the migrator, as on TEST) |
| Wrapper | `c3-run.mjs`, sha256 `97ab4832473bd7370baa2b144df8167718aa94150db4f0f3e9663ad1aac53115`, source in the appendix (outside the repo, not committed as code) |
| Samples the matrix writes against | Marketplace `ActivationRedemption`, `LabPatientMerge`; platform `AccountSanction`, `FlagAudit` (the generator's built-in samples `Order`/`Listing` do not exist in the Marketplace baseline, so two real tables with an `id` column were picked) |
| Run digest | sha256 of the sorted lines `db|check id|kind|role|database|expected|got|pass` of all 146 checks: **`f44a6441b70d9b5edf5db633aba1344ad652076d0cc1f27bd792c9ffc3075cea`**, identical in two consecutive runs (reproducible) |

No password, row value or host appears in this report or in the run output.

## 2. Result per database

| Database | Grants (allow cells) | Denied cells | Failures | Foreign databases checked per role |
|---|---|---|---|---|
| Marketplace (`kiorly_marketplace`) | 13 | 60 | 0 | 9 |
| Platform (`kiorly_platform`) | 13 | 60 | **1** (`c13`, see finding F1) | 9 |

Denied cells per role (behavioural cells run as the real role over scram, each inside `BEGIN ... ROLLBACK`; "catalog" are the superuser read-only catalog assertions):

| Role | Marketplace denied (held / total) | Platform denied (held / total) | Allow cells |
|---|---|---|---|
| runtime | 27 / 27 | 27 / 27 | 4 |
| jobs | 14 / 14 | 14 / 14 | 2 |
| migrator | 12 / 12 | 12 / 12 | 3 |
| catalog (all roles) | 7 / 7 | 6 / 7 | 4 |
| **Sum** | **60 / 60** | **59 / 60** | 13 |

Of the 60 denied cells per database, 27 are cross-database `CONNECT_DENIED` (9 each for runtime, jobs and migrator, one per foreign database); every one held. The wrong-password cell (`28P01`), DDL, `TRUNCATE`, `SET ROLE`, `COPY ... PROGRAM`, `pg_read_file`, `ALTER ROLE ... SUPERUSER` and `_prisma_migrations` denials all held for both databases.

Coverage gap against the closure plan: the criterion 3 threshold is "at least 123 denials per database" (the Provider TEST measure). The generator as parameterised yields **60 denied cells per database**, because it samples two tables per database and its money-table block (which makes up most of the Provider's 123) applies only to the Provider config. So the count threshold is **not reached by this matrix shape** for Marketplace or platform (60 < 123); passing `--min-denials 123` would fail on count alone. See recommendation R1.

## 3. Table-wide catalog sweep (additional, read-only, superuser)

| Measure | Marketplace | Platform |
|---|---|---|
| public base tables (incl. `_prisma_migrations`) | 307 | 187 |
| tables the runtime role can INSERT/UPDATE/DELETE | 306 | 172 |
| tables where runtime holds TRUNCATE, TRIGGER or REFERENCES | 0 | 0 |
| tables the jobs role can touch | `InboxEvent` (S,I,U,D), `OutboxEvent` (S,I,U,D) | `InboundEventInbox` (S,I,U,D), `InboxEvent` (S,I,U,D), `OutboxEvent` (S,I,U,D), `PayWebhookInbox` (S) |
| the 14 money-named tables present | 0 present | 14 present, all read-only for runtime (`LedgerEntry`, `LedgerTx`, `PayLink`, `PayLinkIssue`, `PayRoutingDecision`, `PayWebhookInbox`, `PaymentAttempt`, `PaymentDispute`, `PaymentIntent`, `PaymentMethodToken`, `Payout`, `PspSettlementFile`, `PspSettlementLine`, `Refund`); writable by runtime: none |
| public functions the jobs role can EXECUTE | 229 | 229 |

The 229 is an observation, not a finding: section 8 of the grant document re-grants EXECUTE on extension-owned and SECURITY DEFINER functions (`pg_trgm`, `btree_gist`) to runtime, jobs and migrator by design (C3). It is listed so a reviewer can decide whether jobs needs that scope.

## 4. Findings (permitted cells that the matrix expects to be denied)

No fix was made; each finding names the exact grant and where it comes from.

### F1: platform `jobs` role holds access beyond the `OutboxEvent` and `InboxEvent` pair (catalog check `c13`, expected 0, got 2)

- Cells: `kiorly_platform_jobs` has `SELECT, INSERT, UPDATE, DELETE` on `public."InboundEventInbox"`, and `SELECT` on `public."PayWebhookInbox"`.
- Exact grant: section 6 of `providersplit-roles-apply.sql` (loop over `ARRAY['OutboxEvent','InboundEventInbox','InboxEvent','PayWebhookInbox']`, statement `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO <prefix>_jobs`, lines 62 to 73). Section 6b then revokes `INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES` on the 14 money tables, which leaves `SELECT` on `PayWebhookInbox`.
- Migration that creates the tables: `apps/api/prisma/split/baseline/platform/migrations/00000000000000_baseline/migration.sql` (Marketplace repo) creates `InboundEventInbox` and `PayWebhookInbox`. Neither table exists in the Marketplace baseline, so Marketplace is not affected.
- Nature: **no migration contains a `GRANT`**; the permission comes from the Provider-specific grant document, replayed here with the prefix swapped. The generator's platform config lists only `OutboxEvent` and `InboxEvent` as jobs tables, so the matrix and the Provider document disagree on whether `InboundEventInbox` and `PayWebhookInbox` belong to platform jobs. Whether that is a defect or a legitimate inbox grant for platform is a design question for the platform owner: if the jobs role is meant to drain inboxes, the matrix config (`jobs`, `inboxWriteDenied`) must list them; if not, the platform grant document must drop them. Left open, not fixed.

### F2: no role or grant document exists for the Marketplace or platform databases

- A search of the Marketplace repo (`apps`, `infra`, `scripts`, all `*.sql`, `*.mjs`, `*.ts`, `*.sh`, `*.tf`) found no `GRANT`, `REVOKE`, `CREATE ROLE`, `ALTER ROLE` or `ALTER DEFAULT PRIVILEGES` statement in any migration or script (matches in three migrations are the word "credit-grant" in comments). So no Marketplace or platform migration creates any permitted cross-role cell, and also none creates the four-role set.
- Consequence: this run proves the matrix shape and the Provider grant pattern against the real Marketplace and platform table lists, not the permissions of any real Marketplace or platform database. The B1 step (create database and four roles, Phase B) still has to produce its own grant document before B4 can measure criterion 3.

### F3: threshold gap (60 denied cells against 123), recommendation R1

The matrix shape for Marketplace and platform gives 60 denied cells per database, below the criterion 3 threshold of 123. Recommendation R1 (not done here): add per-table negative cells over a larger sample, or a catalog sweep that counts per-table denials for each role (the sweep in section 3 shows the data is available), and state the threshold in terms the Marketplace and platform table counts can reach. Changing the threshold is a coordinator decision.

## 5. Not covered, so criterion 3 stays open

- No run on TEST or LIVE (window B4); no real Marketplace or platform database exists yet.
- IAM and secret-container isolation (the "offline IAM 16 allow, 47 deny" part of the criterion) is not part of this matrix.
- Mutation kill proofs for these two configs were not repeated (the generator's own tests cover mutations on the synthetic configs).
- Cross-database `SELECT` was proven by `CONNECT` denial (a foreign role cannot open the other database at all), not by a separate catalog read inside it.

## Appendix: wrapper source (scratch only, never run against anything but its own throwaway container)

```js
// C3 wrapper (scratch only). Reuses the exports of rolecheck-matrix.mjs; creates ONE throwaway postgres container.
import { spawnSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { buildMatrix, buildCatalog, runMatrix, summarise, verdict, classify, rolesOf, SCRATCH_PREFIX } from '/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-c3-matrix/scripts/separation/rolecheck-matrix.mjs';
const SPLIT = '/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-marketplace/claude-c3-ro/apps/api/prisma/split';
const APPLY = '/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-c3-matrix/infra/tofu/live/staging/frankfurt/agent-roles/providersplit-roles-apply.sql';
const sha = (s) => createHash('sha256').update(s).digest('hex');
const sh = (args, input) => spawnSync('docker', args, { input, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });
const name = `${SCRATCH_PREFIX}c3-${randomBytes(3).toString('hex')}`;
const adminPw = randomBytes(12).toString('hex');
const cleanup = () => sh(['rm', '-f', name]);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { cleanup(); process.exit(130); });
const migs = (dir) => existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(`${dir}/${d}/migration.sql`)).sort().map((d) => `${dir}/${d}/migration.sql`) : [];
const DBS = [
  { key: 'marketplace', db: 'kiorly_marketplace', prefix: 'kiorly_marketplace', files: [...migs(`${SPLIT}/baseline/marketplace/migrations`)] },
  { key: 'platform', db: 'kiorly_platform', prefix: 'kiorly_platform', files: [...migs(`${SPLIT}/baseline/platform/migrations`)] },
];
const tablesOf = (files) => { const t = new Set(); const hasId = new Set(); for (const f of files) { const s = readFileSync(f, 'utf8'); for (const m of s.matchAll(/^CREATE TABLE (?:public\.)?"([^"]+)" \(([\s\S]*?)\n\);/gm)) { t.add(m[1]); if (/^\s*"?id"? /m.test(m[2])) hasId.add(m[1]); } } return { all: [...t].sort(), hasId }; };
const out = { containerImage: 'postgres:16', dbs: [] };
const created = sh(['run', '-d', '--rm', '--name', name, '-e', `POSTGRES_PASSWORD=${adminPw}`, '-e', 'POSTGRES_HOST_AUTH_METHOD=scram-sha-256', 'postgres:16']);
if (created.status !== 0) { console.error('docker run failed'); process.exit(2); }
try {
  for (let i = 0; i < 90; i++) { if (sh(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'select 1']).status === 0 && sh(['exec', name, 'pg_isready', '-U', 'postgres', '-h', '127.0.0.1']).status === 0) break; spawnSync('sleep', ['1']); }
  out.pgVersion = sh(['exec', name, 'psql', '-U', 'postgres', '-tAc', 'show server_version']).stdout.trim();
  const su = (db, sql, vars = []) => { const a = ['exec', '-i', name, 'psql', '-U', 'postgres', '-d', db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1']; for (const v of vars) a.push('-v', v); const x = sh(a, sql); if (x.status !== 0) throw new Error(`SQL failed (${db}): ${String(x.stderr).split('\n').slice(0, 2).join(' | ').slice(0, 300)}`); return x.stdout.trim(); };
  su('postgres', "create database kiorly_provider; revoke all on database kiorly_provider from public;");
  for (let i = 0; i < 7; i++) su('postgres', `create database scratch_other_${i}; revoke all on database scratch_other_${i} from public;`);
  const pws = {}; const cfgs = [];
  for (const d of DBS) {
    const t = tablesOf(d.files);
    const pick = t.all.filter((n) => t.hasId.has(n) && !/^(Pay|Payment|Ledger|Refund|Payout|Psp|Outbox|Inbox|Inbound)/.test(n));
    const sample = [pick.find((n) => /Order/.test(n)) || pick[0], pick.find((n) => /Flag|Listing|Patient/.test(n) && n !== (pick.find((x) => /Order/.test(x)) || pick[0])) || pick[1]];
    const cfg = { key: d.key, db: d.db, prefix: d.prefix, sample, jobs: ['OutboxEvent', 'InboxEvent'], inboxWriteDenied: null, money: [] };
    cfgs.push(cfg);
    pws[d.key] = { mig: randomBytes(9).toString('hex'), run: randomBytes(9).toString('hex'), jobs: randomBytes(9).toString('hex') };
    su('postgres', `create role ${d.prefix} login; create database ${d.db} owner ${d.prefix};`);
    for (const f of d.files) su(d.db, readFileSync(f, 'utf8'));
    su(d.db, 'create table public._prisma_migrations (id text);');
    const sql = readFileSync(APPLY, 'utf8').replaceAll('kiorly_provider', d.prefix);
    su(d.db, `begin;\n${sql}\ncommit;`, [`pw_mig=${pws[d.key].mig}`, `pw_run=${pws[d.key].run}`, `pw_jobs=${pws[d.key].jobs}`]);
    out.dbs.push({ key: d.key, migrationFiles: d.files.length, tables: t.all.length, tableListSha256: sha(t.all.join('\n')), sample });
  }
  const dbs = su('postgres', "select datname from pg_database where not datistemplate and datname<>'postgres' order by datname").split('\n').filter(Boolean);
  const ip = sh(['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name]).stdout.trim();
  const lines = []; const roleCounts = {}; out.perDb = [];
  for (const cfg of cfgs) {
    const foreign = dbs.filter((x) => x !== cfg.db); const pw = pws[cfg.key]; const roles = rolesOf(cfg); const map = { migrator: pw.mig, runtime: pw.run, jobs: pw.jobs };
    const exec = (c) => { const password = c.wrongPassword ? `wrong-${map[c.role]}` : map[c.role]; const x = sh(['exec', '-i', '-e', `PGPASSWORD=${password}`, '-e', 'PGCONNECT_TIMEOUT=8', name, 'psql', '-h', ip, '-U', roles[c.role], '-d', c.db, '-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], `BEGIN;\n${c.sql};\nROLLBACK;\n`); if (x.error || x.signal || (x.status !== 0 && !String(x.stderr).trim())) return 'EXEC_ERROR'; return classify(x.stderr); };
    const beh = runMatrix(buildMatrix(cfg, foreign), exec);
    const cat = buildCatalog(cfg).map((c) => { let got = ''; try { got = su(c.db, c.sql).split('\n')[0]; } catch { got = 'ERR'; } return { id: c.id, kind: c.kind, role: 'catalog', db: c.db, expect: c.exp, code: got, pass: got === c.exp }; });
    const catS = summarise(cat); const all = [...beh.results, ...catS.results];
    for (const r of all) lines.push([cfg.key, r.id, r.kind, r.role, r.db, r.expect, r.code, r.pass].join('|'));
    const byRole = {}; for (const r of all) { const k = r.role; byRole[k] ??= { allow: 0, deny: 0, denyPass: 0, fail: 0 }; if (r.kind === 'deny') { byRole[k].deny++; if (r.pass) byRole[k].denyPass++; } else byRole[k].allow++; if (!r.pass) byRole[k].fail++; }
    const failed = all.filter((r) => !r.pass).map((r) => ({ id: r.id, role: r.role, kind: r.kind, expect: r.expect, got: r.code, sql: (buildMatrix(cfg, foreign).find((m) => m.id === r.id) || buildCatalog(cfg).find((m) => m.id === r.id) || {}).sql }));
    out.perDb.push({ key: cfg.key, foreignDatabases: foreign.length, grants: beh.grants + catS.grants, denials: beh.denials + catS.denials, failures: failed.length, byRole, failed });
  }

  out.sweep = {};
  const MONEY = ['PaymentIntent','PaymentAttempt','PaymentDispute','PaymentMethodToken','Refund','Payout','LedgerTx','LedgerEntry','PayLink','PayLinkIssue','PayRoutingDecision','PayWebhookInbox','PspSettlementFile','PspSettlementLine'];
  for (const cfg of cfgs) { const r = rolesOf(cfg); const P = "c.relnamespace='public'::regnamespace and c.relkind in ('r','p')";
    const q1 = (sql) => su(cfg.db, sql);
    out.sweep[cfg.key] = {
      jobsAccessTables: q1(`select string_agg(c.relname||':'||concat_ws('',case when has_table_privilege('${r.jobs}',c.oid,'SELECT') then 'S' end,case when has_table_privilege('${r.jobs}',c.oid,'INSERT') then 'I' end,case when has_table_privilege('${r.jobs}',c.oid,'UPDATE') then 'U' end,case when has_table_privilege('${r.jobs}',c.oid,'DELETE') then 'D' end),', ' order by c.relname) from pg_class c where ${P} and (has_table_privilege('${r.jobs}',c.oid,'SELECT') or has_table_privilege('${r.jobs}',c.oid,'INSERT') or has_table_privilege('${r.jobs}',c.oid,'UPDATE') or has_table_privilege('${r.jobs}',c.oid,'DELETE'))`),
      runtimeTablesWithDdlLikePriv: q1(`select count(*) from pg_class c where ${P} and (has_table_privilege('${r.runtime}',c.oid,'TRUNCATE') or has_table_privilege('${r.runtime}',c.oid,'TRIGGER') or has_table_privilege('${r.runtime}',c.oid,'REFERENCES'))`),
      publicTables: q1(`select count(*) from pg_class c where ${P}`),
      runtimeWritableTables: q1(`select count(*) from pg_class c where ${P} and (has_table_privilege('${r.runtime}',c.oid,'INSERT') or has_table_privilege('${r.runtime}',c.oid,'UPDATE') or has_table_privilege('${r.runtime}',c.oid,'DELETE'))`),
      runtimeReadOnlyMoneyNamedTables: q1(`select string_agg(c.relname, ', ' order by c.relname) from pg_class c where ${P} and c.relname in (${MONEY.map((m) => `'${m}'`).join(',')}) and has_table_privilege('${r.runtime}',c.oid,'SELECT') and not (has_table_privilege('${r.runtime}',c.oid,'INSERT') or has_table_privilege('${r.runtime}',c.oid,'UPDATE') or has_table_privilege('${r.runtime}',c.oid,'DELETE'))`),
      runtimeWritableMoneyNamedTables: q1(`select coalesce(string_agg(c.relname, ', ' order by c.relname),'(none)') from pg_class c where ${P} and c.relname in (${MONEY.map((m) => `'${m}'`).join(',')}) and (has_table_privilege('${r.runtime}',c.oid,'INSERT') or has_table_privilege('${r.runtime}',c.oid,'UPDATE') or has_table_privilege('${r.runtime}',c.oid,'DELETE'))`),
      jobsFunctionsSecdef: q1(`select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('${r.jobs}',p.oid,'EXECUTE')`),
    }; }
  out.runDigestSha256 = sha(lines.sort().join('\n'));
  out.applySha256 = sha(readFileSync(APPLY, 'utf8')); out.generatorSha256 = sha(readFileSync('/Users/shall/Documents/Peraonal/Work/_worktrees/kiorly-clinic/claude-c3-matrix/scripts/separation/rolecheck-matrix.mjs', 'utf8'));
  console.log(JSON.stringify(out, null, 1));
} finally { cleanup(); }
```
