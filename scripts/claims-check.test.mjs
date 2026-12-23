import test from 'node:test';
import assert from 'node:assert/strict';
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
