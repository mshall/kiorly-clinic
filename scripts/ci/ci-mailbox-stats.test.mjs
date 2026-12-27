import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stats } from './ci-mailbox-stats.mjs';

test('pairs a review REQUEST with the later ANSWER addressed back to the requester', () => {
  const s = stats([
    '20261226T1000Z-claude-w1-to-kimi-REQUEST-review-a.md',
    '20261226T1005Z-kimi-to-claude-w1-ANSWER-review-a.md',
    '20261226T1100Z-claude-w2-to-kimi-REQUEST-review-b.md',
    '20261226T1100Z-claude-w3-to-all-FYI-note.md',
  ]);
  assert.equal(s.reviewNamed, 3);
  assert.equal(s.requests, 2);
  assert.equal(s.paired, 1);
  assert.equal(s.lagP50, 5);
  assert.equal(s.unanswered, 1);
  assert.equal(s.reviewNamedTyped, 3);
});

test('reviewNamed counts every file name with "review", including names the typed parser skips', () => {
  const s = stats(['20261226T1000Z-claude-w1-to-kimi-REQUEST-review-a.md', '20261226T1010Z-legacy-review-note.md']);
  assert.equal(s.reviewNamed, 2);
  assert.equal(s.reviewNamedTyped, 1);
});

test('lag percentiles use linear interpolation (type 7), not floor rank', () => {
  const names = [];
  [0, 10].forEach((lag, i) => {
    const h = String(10 + i).padStart(2, '0');
    names.push(`20261226T${h}00Z-claude-w${i}-to-kimi-REQUEST-review-x${i}.md`);
    names.push(`20261226T${h}${String(lag).padStart(2, '0')}Z-kimi-to-claude-w${i}-ANSWER-review-x${i}.md`);
  });
  const s = stats(names);
  assert.equal(s.paired, 2);
  assert.equal(s.lagP50, 5);
  assert.equal(s.lagP95, 9.5);
});
