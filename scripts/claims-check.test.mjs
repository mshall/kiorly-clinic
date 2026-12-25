import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseClaims, check, normalize, overlaps, lastDate } from './claims-check.mjs';

const DOC = `# x
## 0a. other
| Agent | Area | Repos and paths | Branches | Migration prefix | Status |
|---|---|---|---|---|---|
| Ghost | no | \`ghost/path/**\` | b | none | RUNNING 2026-12-23T10:00Z |
## 0b. Concurrent agents
| Agent | Area | Repos and paths | Branches | Migration prefix | Status |
|---|---|---|---|---|---|
| A1 | alpha | Clinic \`apps/api/src/alpha/**\`, \`scripts/alpha.sh\` | \`a/x\` | none | RUNNING 2026-12-23T10:00Z |
| A2 | beta | \`apps/api/src/beta/\` | \`b/x\` | none | RUNNING 2026-12-20T08:00Z |
| A3 | gamma | \`docs/g/**\` | \`g/x\` | none | RUNNING (19 Dec) |
| A4 | delta | \`apps/api/src/alpha/**\` | \`d/x\` | none | MERGED 2026-12-23T11:00Z |
| A5 | eps | \`docs/e/**\` | \`e/x\` | none | RUNNING, no date |
| A1 | alpha | Clinic \`apps/api/src/alpha/**\`, \`scripts/alpha.sh\` | \`a/x\` | none | RUNNING 2026-12-23T10:00Z |
## 1. next
| Late | x | \`late/**\` | b | none | RUNNING |
`;
const NOW = Date.parse('2026-12-23T12:00Z');

test('only section 0b is parsed and duplicate rows collapse', () => {
  const rows = parseClaims(DOC);
  assert.deepEqual(rows.map((r) => r.agent), ['A1', 'A2', 'A3', 'A4', 'A5']);
});
test('normalize and overlap are segment aware', () => {
  assert.equal(normalize('apps/api/src/alpha/**'), 'apps/api/src/alpha');
  assert.equal(normalize('apps/api/al*'), 'apps/api');
  assert.ok(overlaps('apps/api/src/alpha/x.ts', 'apps/api/src/alpha'));
  assert.ok(!overlaps('apps/api/src/alphabet/x.ts', 'apps/api/src/alpha'));
});
test('overlap with an active claim is reported; merged claims are ignored', () => {
  const r = check(parseClaims(DOC), ['apps/api/src/alpha/svc.ts'], NOW);
  assert.deepEqual(r.overlaps.map((o) => o.agent), ['A1']);
  assert.equal(r.stale.length, 0);
});
test('stale claim (>24h) and undated claim are flagged for relevant owners only', () => {
  const r = check(parseClaims(DOC), ['apps/api/src/beta/a.ts', 'docs/g/a.md', 'docs/e/a.md', 'scripts/alpha.sh'], NOW);
  const byAgent = Object.fromEntries(r.stale.map((s) => [s.agent, s]));
  assert.ok(byAgent.A2.ageHours >= 75);
  assert.ok(byAgent.A3.ageHours >= 24);
  assert.equal(byAgent.A5.ageHours, null);
  assert.ok(!byAgent.A1);
});
test('clean path gives no findings; --all includes inactive claims', () => {
  assert.deepEqual(check(parseClaims(DOC), ['new/dir/f.ts'], NOW), { overlaps: [], stale: [] });
  assert.equal(check(parseClaims(DOC), ['apps/api/src/alpha/x'], NOW, 24, true).overlaps.length, 2);
});
test('lastDate reads ISO and "D Mon" forms', () => {
  assert.equal(lastDate('x 2026-12-20T11:15Z'), Date.UTC(2026, 11, 20, 11, 15));
  assert.equal(lastDate('(19 Dec)'), Date.UTC(2026, 11, 19, 23, 59));
  assert.equal(lastDate('none'), null);
});

// W450 (G01 S00, stale lock recovery scenarios): a claim lock must be recoverable by the owner and by the reconciler.
const REC = (rows) => `## 0b. Concurrent agents
| Agent | Area | Repos and paths | Branches | Migration prefix | Status |
|---|---|---|---|---|---|
${rows.join('\n')}
## 1. next
`;
const cli = (doc, args) => {
  const dir = mkdtempSync(join(tmpdir(), 'claims-'));
  const f = join(dir, 'h.md');
  writeFileSync(f, doc);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./claims-check.mjs', import.meta.url)), '--file', f, ...args], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return r;
};

test('recovery: an owner that heartbeats a stale claim is no longer reported stale', () => {
  const stale = REC(['| W1 | a | `lib/a/**` | b | none | RUNNING 2026-12-20T08:00Z |']);
  const fresh = REC(['| W1 | a | `lib/a/**` | b | none | RUNNING 2026-12-20T08:00Z; heartbeat 2026-12-23T11:00Z |']);
  assert.equal(check(parseClaims(stale), ['lib/a/x.ts'], NOW).stale.length, 1);
  assert.equal(check(parseClaims(fresh), ['lib/a/x.ts'], NOW).stale.length, 0);
});

test('recovery: releasing or abandoning a stale claim frees its paths', () => {
  for (const status of ['ABANDONED (reconciled)', 'DONE 2026-12-23T11:00Z', 'SUPERSEDED by W9']) {
    const doc = REC([`| W1 | a | \`lib/a/**\` | b | none | ${status} |`]);
    assert.deepEqual(check(parseClaims(doc), ['lib/a/x.ts'], NOW), { overlaps: [], stale: [] }, status);
  }
});

test('recovery: the same agent re-claiming identical paths after an abandoned row is visible, whichever row comes first', () => {
  const abandoned = '| W1 | a | `lib/a/**` | b | none | ABANDONED 2026-12-20T08:00Z |';
  const again = '| W1 | a | `lib/a/**` | b | none | RUNNING 2026-12-23T11:00Z |';
  for (const rows of [[abandoned, again], [again, abandoned]]) {
    const r = check(parseClaims(REC(rows)), ['lib/a/x.ts'], NOW);
    assert.deepEqual(r.overlaps.map((o) => o.agent), ['W1'], rows[0].slice(-40));
    assert.equal(r.stale.length, 0);
  }
});

test('recovery: exit codes separate overlap (1), stale only (3) and clean (0)', () => {
  const doc = REC([
    '| W1 | a | `lib/a/**` | b | none | RUNNING 2026-12-23T11:00Z |',
    '| W2 | b | `lib/b/**` | b | none | RUNNING 2026-12-20T08:00Z |',
  ]);
  const base = ['--now', '2026-12-23T12:00Z'];
  assert.equal(cli(doc, [...base, 'lib/a/x']).status, 1);
  assert.equal(cli(doc, [...base, 'lib/b/x']).status, 1, 'stale owner still holds the claim until released');
  assert.equal(cli(doc, [...base, 'lib/c/x']).status, 0);
  assert.equal(cli(REC(['| W2 | b | `lib/b/**` | b | none | ABANDONED 2026-12-23T11:00Z |', '| W3 | c | `lib/c/**` | b | none | RUNNING 2026-12-23T11:00Z |']), [...base, 'lib/b/x']).status, 0);
  assert.equal(cli(doc, base).status, 3, 'no paths given: a stale owner alone is exit 3');
  assert.equal(cli(REC(['| W1 | a | `lib/a/**` | b | none | RUNNING 2026-12-23T11:00Z |']), base).status, 0);
  assert.equal(cli('no section here', [...base, 'x/y']).status, 2);
});
