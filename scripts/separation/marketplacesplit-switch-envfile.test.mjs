// Q-421 (C1 audit G6): the B3 switch documents must write and remove the env file the workspace compose service `platform-marketplace` reads.
// The workspace is not readable here, so its compose env_file is pinned in fixtures/workspace-compose-marketplace-env.json (CODE-READ, commit recorded there).
// Pure file reads plus one stubbed `bash` run of the library: no AWS, no tofu, no docker, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../../infra/tofu/live/staging/frankfurt/agent-roles');
const pin = JSON.parse(readFileSync(join(here, 'fixtures/workspace-compose-marketplace-env.json'), 'utf8'));
const lib = readFileSync(join(dir, 'marketplacesplit-switch-lib.sh'), 'utf8');
const OLD = 'marketplace-database.env';

test('the pinned workspace reference is complete: service, required env file last in env_file, commit and source recorded', () => {
  assert.equal(pin.service, 'platform-marketplace');
  assert.match(pin.workspaceCommit, /^[0-9a-f]{40}$/);
  assert.equal(pin.sourcePath, 'infra/tofu/deploy/compose/docker-compose.yml');
  assert.equal(pin.required, true);
  assert.match(pin.envFile, /^\/opt\/kx\/env\/[a-z0-9-]+\.env$/);
  assert.equal(pin.envFiles.at(-1), pin.envFile, 'the later env file wins, so the switch file must be the last entry');
});

test('marketplacesplit-switch-lib.sh default ENVF equals the env file the compose service reads', () => {
  const m = lib.match(/^ENVF="\$\{KX_MARKETPLACE_ENV_FILE:-([^}]+)\}"$/m);
  assert.ok(m, 'ENVF keeps the KX_MARKETPLACE_ENV_FILE override with a literal default');
  assert.equal(m[1], pin.envFile);
});

function libEnvf(env) {
  const root = mkdtempSync(join(tmpdir(), 'mpq421-'));
  mkdirSync(join(root, 'run'));
  writeFileSync(join(root, 'kxlib.sh'), 'KX_ENV=test; KX_DB_MODE=host\n');
  const r = spawnSync('bash', ['-c', `${lib}\necho "envf=$ENVF"`], { encoding: 'utf8', env: { PATH: process.env.PATH, KX_LIB: join(root, 'kxlib.sh'), KX_RUN: join(root, 'run'), ...env } });
  rmSync(root, { recursive: true, force: true });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  return r.stdout.match(/^envf=(.*)$/m)?.[1];
}

test('executed library: the effective default is the compose env file, and the KX_MARKETPLACE_ENV_FILE override still wins', () => {
  assert.equal(libEnvf({}), pin.envFile);
  assert.equal(libEnvf({ KX_MARKETPLACE_ENV_FILE: '/tmp/q421-override.env' }), '/tmp/q421-override.env');
});

test(`no switch document, script or the B3 docs test still names ${OLD}`, () => {
  const files = readdirSync(dir).filter((n) => n.startsWith('marketplacesplit-switch')).map((n) => join(dir, n));
  assert.ok(files.length >= 7, files.join(','));
  files.push(join(here, 'marketplacesplit-b3-docs.test.mjs'));
  const hits = files.filter((f) => readFileSync(f, 'utf8').includes(OLD)).map((f) => basename(f));
  assert.deepEqual(hits, []);
});

test('the refusal and description texts name the compose file', () => {
  const name = basename(pin.envFile);
  for (const n of ['marketplacesplit-switch-write-env.sh', 'marketplacesplit-switch-freeze.sh', 'marketplacesplit-switch-remove-env.sh']) assert.ok(readFileSync(join(dir, n), 'utf8').includes(name), n);
  const tf = readFileSync(join(dir, 'marketplacesplit-switch.tf'), 'utf8');
  assert.equal(tf.split(name).length - 1, 3, 'header comment plus the write-env and remove-env descriptions');
});
