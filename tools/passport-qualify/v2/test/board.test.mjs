import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseStatusBlock, buildBoard, renderMd, renderHtml, hoursSince } from '../board.mjs';

const BLOCK = `# PROGRESS g2
<!-- STATUS_BLOCK v1 -->
g2 | 2026-12-18T10:00:00Z | Overall 40% (10/25 rows)
DONE: registration minimum fields; guest claim states
IN PROGRESS:
- relationships <b>model</b>
- sync center
PENDING: eight-provider test
BLOCKED: none
<!-- /STATUS_BLOCK -->
P02-V2-R001 | MERGED | pr#1 | x
`;
test('parses header, percent, counts and the four lists (inline and bulleted)', () => {
  const b = parseStatusBlock(BLOCK);
  assert.equal(b.agent, 'g2'); assert.equal(b.updated, '2026-12-18T10:00:00Z'); assert.equal(b.percent, 40); assert.equal(b.done, 10); assert.equal(b.total, 25);
  assert.deepEqual(b.lists.DONE, ['registration minimum fields', 'guest claim states']);
  assert.equal(b.lists['IN PROGRESS'].length, 2); assert.deepEqual(b.lists.PENDING, ['eight-provider test']);
  assert.equal(parseStatusBlock('no block here'), null);
});
test('staleness is more than 3 hours, unparseable timestamps count as stale, missing block is derived', () => {
  assert.equal(hoursSince('2026-12-18T10:00:00Z', '2026-12-18T12:30:00Z'), 2.5);
  const dir = mkdtempSync(join(tmpdir(), 'brd-'));
  writeFileSync(join(dir, 'PROGRESS_g2.md'), BLOCK);
  writeFileSync(join(dir, 'PROGRESS_g3.md'), 'P07-V2-R001 | MERGED | pr#2 | ok\nP07-V2-R002 | BUILT | a | b\n<!-- STATUS_BLOCK v1 -->\ng3 | yesterday | Overall 10% (1/10 rows)\nDONE: x\n<!-- /STATUS_BLOCK -->\n');
  writeFileSync(join(dir, 'PROGRESS_g4.md'), 'P09-V2-R001 | MERGED | pr#3 | ok\n');
  const fresh = buildBoard({ dir, extraDirs: [], now: '2026-12-18T12:00:00Z' });
  const by = Object.fromEntries(fresh.agents.map((a) => [a.agent, a]));
  assert.equal(by.g2.percentKind, 'reported'); assert.equal(by.g2.stale, false);
  assert.equal(by.g3.stale, true, 'unparseable timestamp is stale');
  assert.equal(by.g4.percentKind, 'derived'); assert.equal(by.g4.done, 1); assert.equal(by.g4.total, 15);
  assert.equal(by.g1.present, false); assert.equal(by.g1.stale, true);
  const old = buildBoard({ dir, extraDirs: [], now: '2026-12-18T13:30:01Z' });
  assert.equal(old.agents.find((a) => a.agent === 'g2').stale, true);
  assert.equal(fresh.overall.done, 3, 'one MERGED row with evidence in each of g2, g3, g4');
});
test('overall is rows-weighted MERGED or higher only; reports are escaped in HTML and accessible', () => {
  const dir = mkdtempSync(join(tmpdir(), 'brd2-'));
  writeFileSync(join(dir, 'PROGRESS_g2.md'), BLOCK);
  const b = buildBoard({ dir, extraDirs: [], now: '2026-12-18T10:30:00Z' });
  assert.equal(b.overall.total, 124); assert.equal(b.overall.percent, Math.round((b.overall.done / 124) * 1000) / 10);
  const html = renderHtml(b);
  assert.ok(html.includes('&lt;b&gt;model&lt;/b&gt;') && !html.includes('<b>model</b>'));
  assert.match(html, /prefers-color-scheme:dark/); assert.match(html, /role="progressbar"/); assert.match(html, /<caption>/); assert.match(html, /dir="auto"/);
  assert.ok(!/(src|href)=["']https?:/.test(html), 'no external assets');
  assert.match(renderMd(b), /Overall V2: \*\*/);
});
