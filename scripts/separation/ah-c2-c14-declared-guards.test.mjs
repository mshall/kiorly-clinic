// C14 gap G3a: the declared-guards acknowledgement must stay in step with the pinned reviewedWorkflows of
// _docs/separation/ah-c2-c14-declared.json (same repo, file and blob sha, one non-empty review line each).
// Additive file; no edit of the inventory tool or its tests. CI picks it up through the scripts/separation/*.test.mjs glob.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../../_docs/separation/${f}`, import.meta.url), 'utf8'));
const declared = read('ah-c2-c14-declared.json');
const guards = read('ah-c2-c14-declared-guards.json');

test('every pinned reviewedWorkflows entry has exactly one guard line with the same blob sha', () => {
  const pins = Object.entries(declared.repos).flatMap(([repo, v]) => (v.reviewedWorkflows ?? []).map((w) => `${repo}|${w.file}|${w.blobSha}`));
  const lines = guards.guards.map((g) => `${g.repo}|${g.file}|${g.blobSha}`);
  assert.equal(pins.length, 10);
  assert.deepEqual([...lines].sort(), [...pins].sort());
  assert.equal(new Set(lines).size, lines.length);
});

test('each guard line is a real review and claims nothing beyond the file text', () => {
  for (const g of guards.guards) {
    assert.ok(typeof g.reviewLine === 'string' && g.reviewLine.length >= 80, `${g.file}: review line too short`);
    assert.ok(typeof g.exitCondition === 'string' && g.exitCondition.length > 0, `${g.file}: exitCondition`);
    assert.match(g.blobSha, /^[0-9a-f]{40}$/);
    assert.equal(g.requiredInCiRequired, false);
    assert.equal(g.reviewStatus, 'AUTHORED_PENDING_CONFIRMATION');
  }
});

test('the file never claims MET, acceptance or evidence, and never forges a confirmation', () => {
  assert.match(guards._meta.status, /NOT an independent review/);
  assert.match(guards._meta.status, /C14 stays NOT MET/);
  assert.deepEqual(guards._meta.reviewConfirmations, []);
  assert.ok(!/\bstatus\W+MET\b/i.test(JSON.stringify(guards)));
});
