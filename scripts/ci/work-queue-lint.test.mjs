// Q-470: fixtures for the advisory work-queue lint. Hermetic: every case builds its own queue text
// (and temp file for CLI cases); nothing reads the real _docs/agent-queue/WORK_QUEUE.md.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'work-queue-lint.mjs');
const load = () => import('./work-queue-lint.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'wq-lint-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const HEADER = [
  '# WORK_QUEUE (living) - fixture',
  '',
  'Status values: `OPEN`, `CLAIMED by <agent> <UTC>`, `DONE <evidence>`, `OPEN (released)`.',
  '`who`: kimi, deepseek, cursor, claude, any. `local-ok`: eligible for the governed local gateway (review the output).',
  '',
  '## agents',
  '| agent | kind | notes |',
  '|---|---|---|',
  '| claude-coordinator | cloud | master |',
  '| claude-independent-reviewer | cloud | reviews |',
  '| deepseek | cloud | session |',
  '| kimi | cloud | session |',
  '| cursor | cloud | session |',
  '',
];
const TABLE = ['| ID | row | who | local-ok | status |', '|---|---|---|---|---|'];
const row = (id, who, status, task = 'task text') => `| ${id} | ${task} | ${who} | no | ${status} |`;
const queue = (...sections) => [...HEADER, ...sections.flat()].join('\n') + '\n';
const section = (title, ...rows) => [`## ${title}`, ...TABLE, ...rows, ''];
const rules = (res, rule) => res.findings.filter((f) => f.rule === rule);
const writeTmp = (name, text) => {
  const p = join(tmp, name);
  writeFileSync(p, text);
  return p;
};
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

const CLEAN = queue(
  section(
    'Work',
    row('Q-001', 'kimi', 'OPEN'),
    row('Q-002', 'deepseek, kimi', 'CLAIMED by deepseek 2026-12-28T10:00Z'),
    row('Q-003', 'cursor', 'DONE Clinic PR 900 MERGED `abcdef12`'),
    row('Q-004', 'any', 'OPEN (released)'),
    row('Q-005', 'cursor', 'PR OPEN cursor: Clinic PR 901 head 1234abcd, review requested'),
    row('Q-006', 'kimi', 'IN_PROGRESS kimi 2026-12-28T11:00Z'),
    row('Q-007', 'claude-independent-reviewer', 'REVIEW claude-independent-reviewer: Clinic PR 902'),
    row('Q-008', 'deepseek', 'BLOCKED deepseek 2026-12-28: waits for Q-007'),
  ),
  section(
    'Backlog (LOCAL-ONLY HOLD until SEPARATION_CLOSED)',
    row('Q-009', 'cursor', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
    row('Q-010', 'kimi', 'DONE local branch only (evidence: BUILT)'),
  ),
);

test('clean fixture: zero findings, every row parsed, header vocabulary and agents derived', async () => {
  const { lint } = await load();
  const res = lint(CLEAN);
  assert.deepEqual(res.findings, []);
  assert.equal(res.rows, 10);
  assert.deepEqual([...res.vocabulary.header].sort(), ['CLAIMED', 'DONE', 'OPEN']);
  for (const a of ['kimi', 'deepseek', 'cursor', 'claude', 'any', 'claude-coordinator', 'claude-independent-reviewer']) {
    assert.ok(res.allowedWho.includes(a), `allowed agents include ${a}`);
  }
  for (const r of ['duplicate-id', 'column-count', 'malformed-id', 'who-unknown', 'status-unknown', 'status-incomplete', 'hold-marker-missing', 'row-outside-table']) {
    assert.equal(res.counts[r], 0, `count for ${r} is reported as 0`);
  }
});

test('duplicate-id: a repeated id is reported once per extra occurrence with the first line', async () => {
  const { lint } = await load();
  const res = lint(queue(section('Work', row('Q-001', 'kimi', 'OPEN'), row('Q-002', 'kimi', 'OPEN'), row('Q-001', 'cursor', 'OPEN'), row('Q-001', 'any', 'OPEN'))));
  const d = rules(res, 'duplicate-id');
  assert.equal(d.length, 2);
  assert.ok(d.every((f) => f.id === 'Q-001'));
  assert.match(d[0].message, /first at line \d+/);
});

test('column-count: 4 and 6 columns are red, a stray pipe in the status is red, an escaped \\| is not', async () => {
  const { lint } = await load();
  const res = lint(
    queue(
      section(
        'Work',
        '| Q-001 | task | kimi | OPEN |',
        '| Q-002 | task | kimi | no | DONE x | extra |',
        '| Q-003 | task | any | no | OPEN |; cursor note appended after the cell |',
        '| Q-004 | a \\| b in the task | kimi | no | OPEN |',
      ),
    ),
  );
  const c = rules(res, 'column-count');
  assert.deepEqual(c.map((f) => f.id), ['Q-001', 'Q-002', 'Q-003']);
  assert.match(c[0].message, /4 columns/);
  assert.match(c[1].message, /6 columns/);
  // the status is read from column 5; reading the last cell instead counts the two 6-column rows as outside the vocabulary
  assert.equal(res.vocabulary.outsideHeader, 0);
  assert.equal(res.vocabulary.outsideHeaderLastCell, 2);
});

test('malformed-id: ids must be Q- plus at least three digits', async () => {
  const { lint } = await load();
  const res = lint(queue(section('Work', row('Q-67', 'kimi', 'OPEN'), row('Q467', 'kimi', 'OPEN'), row('q-470', 'kimi', 'OPEN'), row('Q-470a', 'kimi', 'OPEN'), row('Q-1001', 'kimi', 'OPEN'), row('Q-012', 'kimi', 'OPEN'))));
  assert.deepEqual(rules(res, 'malformed-id').map((f) => f.id), ['Q-67', 'Q467', 'q-470', 'Q-470a']);
});

test('who-unknown: names outside the header list and agents table are red; claude-* forms, notes and qualifiers are not', async () => {
  const { lint } = await load();
  const res = lint(
    queue(
      section(
        'Work',
        row('Q-001', 'any (measure), founder (larger host)', 'OPEN'),
        row('Q-002', 'gpt', 'OPEN'),
        row('Q-003', 'claude-queue-refresh', 'OPEN'),
        row('Q-004', 'cursor (was any; shared, any agent may still take it)', 'OPEN'),
        row('Q-005', 'deepseek, kimi review', 'OPEN'),
        row('Q-006', 'kimi, cursor, claude-independent-reviewer', 'OPEN'),
        row('Q-007', '', 'OPEN'),
      ),
    ),
  );
  const w = rules(res, 'who-unknown');
  assert.deepEqual(w.map((f) => f.id), ['Q-001', 'Q-002', 'Q-007']);
  assert.match(w[0].message, /founder/);
  assert.match(w[1].message, /gpt/);
  assert.match(w[2].message, /empty/);
});

test('who list is derived from the header: an agent added to the `who` line or the agents table is accepted', async () => {
  const { lint } = await load();
  const text = queue(section('Work', row('Q-001', 'qwen', 'OPEN'), row('Q-002', 'newbot', 'OPEN'), row('Q-003', 'gpt', 'OPEN')))
    .replace('`who`: kimi, deepseek, cursor, claude, any.', '`who`: kimi, deepseek, cursor, claude, qwen, any.')
    .replace('| cursor | cloud | session |', '| cursor | cloud | session |\n| newbot | local | joined later |');
  const res = lint(text);
  assert.deepEqual(rules(res, 'who-unknown').map((f) => f.id), ['Q-003']);
});

test('status-unknown: statuses outside header plus extended vocabulary are red; the outside-header count includes extended ones', async () => {
  const { lint } = await load();
  const res = lint(
    queue(
      section(
        'Work',
        row('Q-001', 'kimi', 'IN PROGRESS kimi 2026-12-28'),
        row('Q-002', 'cursor', 'LOCAL cursor: branch x at abc (not pushed)'),
        row('Q-003', 'any', 'last sweep 2026-12-28 by claude'),
        row('Q-004', 'kimi', ''),
        row('Q-005', 'kimi', 'DONE-kimi job finished'),
        row('Q-006', 'deepseek', 'OPEN. scope note'),
        row('Q-007', 'cursor', 'PR OPEN cursor: Clinic PR 9 head ab'),
        row('Q-008', 'cursor', 'BUILT cursor: local branch, 2026-12-28'),
        row('Q-009', 'kimi', 'OPEN'),
        row('Q-010', 'kimi', 'OPEN (blocked on Q-009)'),
      ),
    ),
  );
  assert.deepEqual(rules(res, 'status-unknown').map((f) => f.id), ['Q-001', 'Q-002', 'Q-003', 'Q-004', 'Q-005', 'Q-006']);
  assert.equal(res.vocabulary.outsideHeader, 8);
  assert.equal(res.vocabulary.extended, 2);
  assert.equal(res.vocabulary.unknown, 6);
});

test('status vocabulary is derived from the header `Status values:` line', async () => {
  const { lint } = await load();
  const text = queue(section('Work', row('Q-001', 'kimi', 'PAUSED kimi 2026-12-28'), row('Q-002', 'kimi', 'OPEN'))).replace(
    '`OPEN (released)`.',
    '`OPEN (released)`, `PAUSED <agent> <UTC>`.',
  );
  const res = lint(text);
  assert.deepEqual(rules(res, 'status-unknown'), []);
  assert.ok(res.vocabulary.header.has('PAUSED'));
});

test('status-incomplete: extended statuses need an owner and a date or PR number, CLAIMED needs owner and time, DONE needs evidence', async () => {
  const { lint } = await load();
  const res = lint(
    queue(
      section(
        'Work',
        row('Q-001', 'cursor', 'PR OPEN: Clinic PR 922 head 77c1185d'),
        row('Q-002', 'kimi', 'IN_PROGRESS kimi (subagent building docs PR)'),
        row('Q-003', 'cursor', 'BLOCKED (founder-gated activation)'),
        row('Q-004', 'claude', 'DONE'),
        row('Q-005', 'kimi', 'CLAIMED by kimi'),
        row('Q-006', 'kimi', 'CLAIMED 2026-12-28T10:00Z'),
        row('Q-007', 'cursor', 'REVIEW cursor: MP 716 head ab'),
        row('Q-008', 'deepseek', 'PARTIAL DeepSeek 1245Z: part 1 merged'),
        row('Q-009', 'cursor', 'BUILT cursor: branch cursor/q9 at #12'),
        row('Q-010', 'kimi', 'CLAIMED 2026-12-28 (`kimi` per `1000Z`)'),
      ),
    ),
  );
  const s = rules(res, 'status-incomplete');
  assert.deepEqual(s.map((f) => f.id), ['Q-001', 'Q-002', 'Q-003', 'Q-003', 'Q-004', 'Q-005', 'Q-006']);
  assert.match(s.find((f) => f.id === 'Q-001').message, /owner/);
  assert.match(s.find((f) => f.id === 'Q-002').message, /date or PR/);
  assert.match(s.find((f) => f.id === 'Q-004').message, /evidence/);
});

test('hold-marker-missing: an active row in a LOCAL-ONLY HOLD section or task tag without the marker is red; DONE rows and prose mentions are not', async () => {
  const { lint } = await load();
  const res = lint(
    queue(
      section(
        'Post-separation backlog (LOCAL-ONLY HOLD until SEPARATION_CLOSED)',
        row('Q-001', 'kimi', 'OPEN (LOCAL-ONLY HOLD: no push until SEPARATION_CLOSED)'),
        row('Q-002', 'kimi', 'OPEN'),
        row('Q-003', 'cursor', 'BUILT cursor: local branch at abc, 2026-12-28, not pushed per local-only hold'),
        row('Q-004', 'cursor', 'DONE local evidence BUILT'),
      ),
      section(
        'Other',
        row('Q-005', 'kimi', 'OPEN', '[repo x, risk 3, LOCAL-ONLY HOLD until SEPARATION_CLOSED] task text'),
        row('Q-006', 'kimi', 'OPEN'),
        row('Q-007', 'cursor', 'OPEN (LOCAL-ONLY HOLD: no push)'),
        row('Q-008', 'cursor', 'OPEN', '[repo x, risk 1] lint a `LOCAL-ONLY HOLD` row without the hold marker'),
      ),
    ),
  );
  assert.deepEqual(rules(res, 'hold-marker-missing').map((f) => f.id), ['Q-002', 'Q-003', 'Q-005']);
});

test('row-outside-table: rows after a blank line or a paragraph (no header and delimiter) are red, one finding per block', async () => {
  const { lint } = await load();
  const text = queue(section('Work', row('Q-001', 'kimi', 'OPEN')), [
    row('Q-002', 'kimi', 'OPEN'),
    row('Q-004', 'kimi', 'OPEN'),
    '',
    '## Not queue rows',
    'Founder-only list here.',
    row('Q-003', 'kimi', 'OPEN'),
  ]);
  const res = lint(text);
  const o = rules(res, 'row-outside-table');
  assert.deepEqual(o.map((f) => f.id), ['Q-002', 'Q-003']);
  assert.match(o[0].message, /2 rows/);
  assert.match(o[1].message, /1 row\b/);
  assert.equal(res.rows, 4);
});

test('summary: per-owner DONE / CLAIMED / OPEN not-held / OPEN held / BLOCKED counts, one count per agent named in `who`', async () => {
  const { summarize } = await load();
  const s = summarize(CLEAN);
  assert.deepEqual(s.kimi, { DONE: 1, CLAIMED: 2, OPEN_NOT_HELD: 1, OPEN_HELD: 0, BLOCKED: 0, OTHER: 0 });
  assert.deepEqual(s.deepseek, { DONE: 0, CLAIMED: 1, OPEN_NOT_HELD: 0, OPEN_HELD: 0, BLOCKED: 1, OTHER: 0 });
  assert.deepEqual(s.cursor, { DONE: 1, CLAIMED: 1, OPEN_NOT_HELD: 0, OPEN_HELD: 1, BLOCKED: 0, OTHER: 0 });
  assert.deepEqual(s.claude, { DONE: 0, CLAIMED: 1, OPEN_NOT_HELD: 0, OPEN_HELD: 0, BLOCKED: 0, OTHER: 0 });
  assert.deepEqual(s.any, { DONE: 0, CLAIMED: 0, OPEN_NOT_HELD: 1, OPEN_HELD: 0, BLOCKED: 0, OTHER: 0 });
  assert.deepEqual(s.TOTAL, { DONE: 2, CLAIMED: 4, OPEN_NOT_HELD: 2, OPEN_HELD: 1, BLOCKED: 1, OTHER: 0 });
});

test('CLI is advisory: findings print with exit 0; --strict exits 1 on findings and 0 on a clean file', async () => {
  const dirty = writeTmp('dirty.md', queue(section('Work', row('Q-001', 'kimi', 'OPEN'), row('Q-001', 'gpt', 'WEIRD'))));
  const clean = writeTmp('clean.md', CLEAN);
  const a = run(dirty);
  assert.equal(a.status, 0, a.stderr);
  assert.match(a.stdout, /duplicate-id/);
  assert.match(a.stdout, /who-unknown/);
  assert.match(a.stdout, /status-unknown/);
  assert.match(a.stdout, /advisory/);
  const b = run(dirty, '--strict');
  assert.equal(b.status, 1);
  const c = run(clean, '--strict');
  assert.equal(c.status, 0, c.stdout + c.stderr);
});

test('CLI --json and --summary: machine-readable counts and a per-owner table', async () => {
  const p = writeTmp('summary.md', CLEAN);
  const j = run(p, '--json', '--summary');
  assert.equal(j.status, 0, j.stderr);
  const out = JSON.parse(j.stdout);
  assert.equal(out.rows, 10);
  assert.equal(out.findings.length, 0);
  assert.equal(out.counts['duplicate-id'], 0);
  assert.equal(out.summary.kimi.CLAIMED, 2);
  const t = run(p, '--summary');
  assert.equal(t.status, 0, t.stderr);
  assert.match(t.stdout, /agent\s+DONE\s+CLAIMED\s+OPEN not-held\s+OPEN held\s+BLOCKED/);
  assert.match(t.stdout, /^kimi\s+1\s+2\s+1\s+0\s+0/m);
});

test('CLI usage errors exit 2: missing file and unknown flag', async () => {
  const a = run(join(tmp, 'does-not-exist.md'));
  assert.equal(a.status, 2);
  const b = run(writeTmp('x.md', CLEAN), '--bogus');
  assert.equal(b.status, 2);
});
