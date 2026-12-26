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
});
