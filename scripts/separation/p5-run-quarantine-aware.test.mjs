import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, readFileSync as rd } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * W602 (26 Dec 2026): the P5 run script (`providersplit-p5-run.sh`) counts rows of the Marketplace copy of the table before and after a run. While P5a has the table
 * QUARANTINED (renamed) those counts logged three `relation does not exist` lines in the TEST window of W588, indistinguishable from a hidden reader. The host-side counts
 * now go through `plat_q`, which asks the catalog first. FIXTURE_TESTED here with a fake `pgq`; the real behaviour on the host is UNVERIFIED until the next window.
 */
const FILE = path.resolve(import.meta.dirname, '../../infra/tofu/live/staging/frankfurt/agent-roles/providersplit-p5-run.sh');
const SRC = readFileSync(FILE, 'utf8');
const PLAT_Q = SRC.split('\n').find((l) => l.startsWith('plat_q()'));

test('the run script has exactly one definition of plat_q and no direct platform query naming the table outside it', () => {
  assert.ok(PLAT_Q, 'plat_q is defined');
  const direct = SRC.split('\n').filter((l) => !l.startsWith('plat_q()') && /pgq platform\b/.test(l) && /VerticalBooking/.test(l));
  assert.deepEqual(direct, [], 'every platform query of the table goes through plat_q');
  for (const name of ['BP0', 'BP1', 'BPS']) assert.match(SRC, new RegExp(`${name}="\\$\\(plat_q `), `${name} uses plat_q`);
});

function run(relationPresent, platQ = PLAT_Q) {
  const dir = mkdtempSync(path.join(tmpdir(), 'w602-'));
  const log = path.join(dir, 'calls.log');
  // fake pgq: the catalog probe answers t or f; any other platform statement naming the table while it is absent is the missing-relation error the database would log
  const script = `
set -u
LOG=${JSON.stringify(log)}
pgq() { echo "$1|$2" >> "$LOG"
  case "$2" in
    *"to_regclass('public.\\"VerticalBooking\\"')"*) echo ${relationPresent ? 't' : 'f'};;
    *to_regclass*) echo f;;   # a probe of any other name finds nothing, exactly like the database
    *VerticalBooking*) ${relationPresent ? 'echo 42' : 'echo "ERROR: relation \\"VerticalBooking\\" does not exist" >> "$LOG.errors"; return 1'};;
    *) echo other;;
  esac; }
${platQ}
echo "result=$(plat_q 'select count(*) from "VerticalBooking"')"
`;
  const r = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
  const errors = (() => { try { return rd(`${log}.errors`, 'utf8').split('\n').filter(Boolean); } catch { return []; } })();
  return { out: r.stdout.trim(), errors, calls: rd(log, 'utf8').split('\n').filter(Boolean) };
}

test('quarantined: nothing queries the missing relation, the output says NOT_QUERIED, zero missing-relation errors', () => {
  const r = run(false);
  assert.equal(r.out, 'result=NOT_QUERIED');
  assert.deepEqual(r.errors, []);
  assert.equal(r.calls.length, 1, 'only the catalog probe ran');
});

test('present: the count runs and is printed', () => {
  const r = run(true);
  assert.equal(r.out, 'result=42');
  assert.deepEqual(r.errors, []);
  assert.equal(r.calls.length, 2);
});

test('the guard can fail: an unguarded query on a quarantined table produces the error the database would log', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'w602-'));
  const errFile = path.join(dir, 'e');
  const script = `pgq() { case "$2" in *VerticalBooking*) echo missing >> ${JSON.stringify(errFile)}; return 1;; esac; }\npgq platform 'select count(*) from "VerticalBooking"'`;
  spawnSync('bash', ['-c', script]);
  assert.equal(rd(errFile, 'utf8').trim(), 'missing');
});

test('mutants are killed: a probe of the wrong table name, and a missing probe, both fail the present and quarantined cases', () => {
  const EXACT = 'to_regclass(\'public.\\"VerticalBooking\\"\')';
  assert.ok(PLAT_Q.includes(EXACT), 'the real probe names the exact table');
  const wrong = PLAT_Q.replace('VerticalBooking\\"\')', 'WrongTable\\"\')');
  assert.notEqual(wrong, PLAT_Q, 'the mutation applied');
  assert.notEqual(run(true, wrong).out, 'result=42', 'wrong probe name: the present table is wrongly reported absent');
  const noProbe = 'plat_q() { pgq platform "$1"; }';
  assert.notDeepEqual(run(false, noProbe).errors, [], 'no probe: the quarantined table is queried and the error appears');
});
