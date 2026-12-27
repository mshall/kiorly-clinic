import test from 'node:test';
import assert from 'node:assert/strict';
import { assertLocalUrl, cleanPsqlEnv, readOnlyScript, runReadOnlyPsql } from './scratch-db-guard.mjs';

test('accepts local postgres URLs only', () => {
  for (const u of ['postgres://u:p@localhost:5432/d', 'postgresql://u@127.0.0.1/d', 'postgres://u@[::1]:55432/d']) assert.ok(assertLocalUrl(u).host);
  assert.equal(assertLocalUrl('postgres://u:p%40x@127.0.0.1:1/db').password, 'p@x');
});

test('refuses remote hosts, other schemes and any query string or fragment', () => {
  const bad = [
    'postgres://u@db.example.com/x', 'postgres://u@10.0.0.5/x', 'postgres://u@kiorly-test.rds.amazonaws.com/x', 'postgres://u@localhost.evil.com/x',
    'http://localhost/x', 'mysql://u@localhost/x', 'postgres://u@localhost/x?host=db.example.com', 'postgres://u@localhost/x?hostaddr=192.0.2.1',
    'postgres://u@localhost/x?service=s', 'postgres://u@localhost/x?options=-c%20x=y', 'postgres://u@localhost/x#frag', 'not a url', '', undefined, null, 42,
  ];
  for (const u of bad) assert.throws(() => assertLocalUrl(u), /refused|not parseable/, String(u));
});

test('error messages never contain the URL or the password', () => {
  try { assertLocalUrl('postgres://user:s3cretpw@db.example.com/x'); assert.fail('should throw'); } catch (e) { assert.ok(!/s3cretpw|db\.example\.com/.test(e.message)); }
});

test('psql environment drops every inherited PG variable and uses only the URL', () => {
  const env = cleanPsqlEnv({ host: '127.0.0.1', port: '5432', database: 'd', user: 'u', password: 'p' },
    { PATH: '/bin', HOME: '/h', PGHOST: 'evil', PGHOSTADDR: '1.2.3.4', PGSERVICE: 's', PGOPTIONS: '-c x=y', PGPASSFILE: '/f', AWS_SECRET_ACCESS_KEY: 'k' });
  assert.equal(env.PGHOST, '127.0.0.1');
  assert.equal(env.PGHOSTADDR, undefined);
  assert.equal(env.PGSERVICE, undefined);
  assert.equal(env.PGOPTIONS, undefined);
  assert.equal(env.PGPASSFILE, undefined);
  assert.equal(env.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(env.HOME, undefined);
  assert.equal(env.PATH, '/bin');
});

test('script is one READ ONLY transaction', () => {
  const s = readOnlyScript(['SELECT 1;']);
  assert.match(s.split('\n')[0], /READ ONLY/);
  assert.equal(s.split('\n').at(-1), 'COMMIT;');
});

test('runReadOnlyPsql refuses a remote URL before spawning anything', () => {
  assert.throws(() => runReadOnlyPsql('postgres://u@db.example.com/x', ['SELECT 1;']), /refused/);
});

// Needs a throwaway local PostgreSQL: set W772_SCRATCH_URL (local scratch only). Skipped in CI.
test('server enforces read-only: a write attempt fails the script', { skip: !process.env.W772_SCRATCH_URL }, () => {
  assert.throws(() => runReadOnlyPsql(process.env.W772_SCRATCH_URL, ['CREATE TABLE w772_should_not_exist(x int);']), /psql failed/);
});
