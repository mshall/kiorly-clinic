import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseQueue, extractHeaderExpectation, buildIndexModel, renderMarkdown } from './held-row-index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..');

const sha = (s) => createHash('sha256').update(s).digest('hex');
const tableRow = (id, desc, who, localOk, status) => `| ${id} | ${desc} | ${who} | ${localOk} | ${status} |`;

function fixtureQueue({ startId = 100, endId = 103, rows }) {
  const header = `# WORK_QUEUE (living) - Q-${startId} to Q-${endId} added by test-actor (LOCAL-ONLY HOLD)`;
  const sec = `## Post-separation backlog (LOCAL-ONLY HOLD until SEPARATION_CLOSED; added by test)`;
  const rule = 'Rule: work in your own worktree, commits stay local, no push until SEPARATION_CLOSED.';
  const tbl = ['| ID | row | who | local-ok | status |', '|---|---|---|---|---|'];
  return [header, '', sec, rule, ...tbl, ...rows, ''].join('\n');
}

test('parseQueue and extractHeaderExpectation: parses IDs, sections and Q-x to Q-y header range count', () => {
  const q = fixtureQueue({ startId: 100, endId: 105, rows: [tableRow('Q-100', 'a', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)')] });
  const h = extractHeaderExpectation(q);
  assert.deepEqual({ start: h.startId, end: h.endId, expected: h.expectedCount }, { start: 100, end: 105, expected: 6 });
  const parsed = parseQueue(q);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].id, 'Q-100');
  assert.match(parsed.rows[0].section, /Post-separation backlog/);
});

test('count-mismatch fixture: header declares 6 held rows, only 4 held -> MISMATCH reported and input never edited', () => {
  const q = fixtureQueue({
    startId: 100, endId: 105,
    rows: [
      tableRow('Q-100', 'a', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
      tableRow('Q-101', 'b', 'kimi', 'yes', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
      tableRow('Q-102', 'c', 'deepseek', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
      tableRow('Q-103', 'd', 'deepseek', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
      tableRow('Q-104', 'closed one', 'kimi', 'no', 'DONE local work completed locally'),
      tableRow('Q-105', 'closed two', 'kimi', 'no', 'DONE other'),
    ],
  });
  const beforeSha = sha(q);
  const model = buildIndexModel({ queueText: q });
  assert.equal(model.headerExpectedCount, 6);
  assert.equal(model.activeHeld.length, 4);
  assert.equal(model.mismatch, true);
  const md = renderMarkdown(model);
  assert.match(md, /MISMATCH/);
  assert.match(md, /6/);
  assert.match(md, /4/);
  assert.ok(md.includes('Q-100') && md.includes('Q-103'));
  assert.ok(!md.split('\n').some((l) => l.startsWith('| Q-104 |')), 'non-held DONE row must not be listed as an active held row');
  assert.equal(sha(q), beforeSha, 'input queue text never mutated');
});

test('matching fixture: header 4 of 4 held rows in section -> mismatch false', () => {
  const ids = ['Q-100', 'Q-101', 'Q-102', 'Q-103'];
  const q = fixtureQueue({ startId: 100, endId: 103, rows: ids.map((id) => tableRow(id, 'task', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)')) });
  const model = buildIndexModel({ queueText: q, backlogText: '## 2. Backlog (4 tasks)\n' });
  assert.equal(model.activeHeld.length, 4);
  assert.equal(model.mismatch, false);
  assert.match(renderMarkdown(model), /MATCH/);
});

test('release condition and verbatim status note: pipes inside status escaped so table columns never break', () => {
  const q = fixtureQueue({ startId: 200, endId: 200, rows: [tableRow('Q-200', 'row with pipe | inside desc', 'kimi', 'partial', 'OPEN (LOCAL-ONLY HOLD: no push, no PR until SEPARATION_CLOSED); read-heavy batch after')] });
  const model = buildIndexModel({ queueText: q });
  assert.equal(model.activeHeld.length, 1);
  const item = model.activeHeld[0];
  assert.match(item.releaseCondition, /SEPARATION_CLOSED/);
  assert.ok(item.statusNote.includes('read-heavy'));
  item.statusNote = item.statusNote + ' | extra pipe note';
  const md = renderMarkdown(model);
  const heldTableLines = md.split('\n').filter((l) => l.startsWith('| Q-200 |'));
  assert.equal(heldTableLines.length, 1);
  // Split on unescaped pipes: leading + 6 columns + trailing = 8 segments -> 7 pipes when counting only unescaped pipes
  const unescapedPipes = (heldTableLines[0].match(/(?<!\\)\|/g) || []).length;
  assert.equal(unescapedPipes, 7, `expected 7 unescaped pipes for 6 columns, line: ${heldTableLines[0]}`);
});

test('rows outside the header batch carrying LOCAL-ONLY HOLD are all listed and set differences reported', () => {
  const q = [
    '# WORK_QUEUE Q-100 to Q-102 added by x (LOCAL-ONLY HOLD)',
    '## Post-separation backlog (LOCAL-ONLY HOLD)',
    '| ID | row | who | local-ok | status |',
    tableRow('Q-100', 'a', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
    tableRow('Q-101', 'b', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
    tableRow('Q-102', 'c', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
    '## Other section',
    '| ID | row | who | local-ok | status |',
    tableRow('Q-150', 'outside', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
    '',
  ].join('\n');
  const model = buildIndexModel({ queueText: q });
  assert.equal(model.activeHeld.length, 4);
  assert.deepEqual(model.heldOutsideHeaderRangeIds, ['Q-150']);
  assert.equal(model.mismatch, true);
  assert.ok(renderMarkdown(model).includes('Q-150'));
});

test('real repo WORK_QUEUE.md: lists every active status-held row and cross-checks counts without modifying queue file', () => {
  const qPath = join(REPO_ROOT, '_docs/agent-queue/WORK_QUEUE.md');
  const qText = readFileSync(qPath, 'utf8');
  const beforeSha = sha(readFileSync(qPath));
  const model = buildIndexModel({ queueText: qText, backlogText: readFileSync(join(REPO_ROOT, '_docs/separation/POST_SEPARATION_BACKLOG_2026-12-28.md'), 'utf8') });
  // Independent recount from raw text lines
  const rawHeld = qText.split('\n').filter((l) => /^\| Q-\d+ /.test(l) && l.split('|')[l.split('|').length - 2].includes('LOCAL-ONLY HOLD')).length;
  assert.equal(model.activeHeld.length, rawHeld, 'every non-DONE status-held row included');
  assert.ok(rawHeld > 0, 'real queue has held rows');
  const md = renderMarkdown(model);
  for (const r of model.activeHeld) assert.ok(md.includes(`| ${r.id} |`), `missing ${r.id} on page`);
  assert.equal(sha(readFileSync(qPath)), beforeSha);
});

test('CLI writes page only to --out, leaves queue input untouched, is byte-deterministic, and --check detects drift without writing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'q543-cli-'));
  try {
    const ids = ['Q-100', 'Q-101'];
    const q = fixtureQueue({ startId: 100, endId: 101, rows: ids.map((id) => tableRow(id, 'x', 'kimi', 'no', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)')) });
    const qPath = join(dir, 'q.md');
    const outPath = join(dir, 'out', 'page.md');
    writeFileSync(qPath, q);
    const qShaBefore = sha(readFileSync(qPath));
    const script = join(HERE, 'held-row-index.mjs');
    const r1 = spawnSync('node', [script, '--queue', qPath, '--no-backlog', '--out', outPath], { encoding: 'utf8' });
    assert.equal(r1.status, 0, r1.stderr);
    const b1 = readFileSync(outPath, 'utf8');
    const r2 = spawnSync('node', [script, '--queue', qPath, '--no-backlog', '--out', outPath], { encoding: 'utf8' });
    assert.equal(r2.status, 0, r2.stderr);
    assert.equal(readFileSync(outPath, 'utf8'), b1, 'deterministic bytes');
    assert.equal(sha(readFileSync(qPath)), qShaBefore, 'queue file sha unchanged');
    assert.ok(!existsSync(join(dir, 'q.md').replace('q.md', 'WORK_QUEUE.md')));
    // --check on matching page -> rc 0
    const c0 = spawnSync('node', [script, '--queue', qPath, '--no-backlog', '--out', outPath, '--check'], { encoding: 'utf8' });
    assert.equal(c0.status, 0, c0.stderr);
    // Tamper output -> --check returns 1 and does NOT overwrite tampered file
    writeFileSync(outPath, b1 + 'tampered\n');
    const c1 = spawnSync('node', [script, '--queue', qPath, '--no-backlog', '--out', outPath, '--check'], { encoding: 'utf8' });
    assert.equal(c1.status, 1);
    assert.equal(readFileSync(outPath, 'utf8'), b1 + 'tampered\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
