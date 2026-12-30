import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  detectDrift, extractPrRefs, formatReport, hasMergedWording, inferRepo, isOpenStatus, normalizeRepo,
  owningQids, parseQueue,
} from './claims-drift-report.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'claims-drift-report.mjs');

const HANDOFF_HEAD = '## 0b. Concurrent agents\n| Agent | Area | Repos and paths | Branches | Migration prefix | Status |\n|---|---|---|---|---|---|\n';

function handoff(rows) {
  return `# Handoff\n${HANDOFF_HEAD}${rows.join('\n')}\n\n## 1. next\nnot a claims table row\n`;
}

function queue(rows) {
  return `# WORK_QUEUE\n\n| ID | row | who | local-ok | status |\n|---|---|---|---|---|\n${rows.join('\n')}\n`;
}

function claim({ agent, area = 'test area', status }) {
  return `| ${agent} | ${area} | \`x/**\` | \`b/x\` | none | ${status} |`;
}

function qrow({ id, desc = 'test row', who = 'deepseek', local = 'no', status = 'OPEN' }) {
  return `| ${id} | ${desc} | ${who} | ${local} | ${status} |`;
}

function tmpRoot(files) {
  const root = mkdtempSync(join(tmpdir(), 'drift-'));
  for (const [name, text] of Object.entries(files)) {
    const p = join(root, name);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, text);
  }
  return root;
}

function run(args, cwd) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
}

test('normalizeRepo, isOpenStatus and owningQids basics', () => {
  assert.equal(normalizeRepo('kiorly-clinic'), 'clinic');
  assert.equal(normalizeRepo('mshall/kiorly-marketplace'), 'marketplace');
  assert.equal(normalizeRepo('BC'), 'backend-components');
  assert.equal(isOpenStatus('OPEN'), true);
  assert.equal(isOpenStatus('OPEN (released)'), true);
  assert.equal(isOpenStatus('OPEN; REASSIGNED 2026-12-28 to kimi'), true);
  assert.equal(isOpenStatus('OPEN CLAIMED by deepseek'), true);
  assert.equal(isOpenStatus('CLAIMED by deepseek 2026-12-29'), false);
  assert.equal(isOpenStatus('DONE Clinic PR 1002 MERGED'), false);
  assert.deepEqual(owningQids({ agent: 'DeepSeek Q-100 thing (queue row Q-100; risk 1)', area: '', pathsCell: '', branches: '', status: '' }), ['Q-100']);
  // An incidental mention of another queued row does not make it this claim's row.
  assert.deepEqual(owningQids({ agent: 'DeepSeek Q-200 thing', area: '', pathsCell: '', branches: '', status: 'Clinic audit-config half remains Q-999 (kimi, OPEN)' }), ['Q-200']);
});

test('extractPrRefs handles repo-qualified, URL, kiorly#N, BC/MP/PS and bare PR forms; does not read dates', () => {
  const text = 'Clinic PR 1002; workspace PR 654; https://github.com/mshall/kiorly-provider-services/pull/201; kiorly-backend-components#239; BC 252 MERGED; MP 685; PS 187; part (1) PR 649 at head; updated Clinic 2026-12-29';
  const refs = extractPrRefs(text).map((r) => `${r.repo ?? '-'}#${r.number}`);
  assert.ok(refs.includes('clinic#1002'));
  assert.ok(refs.includes('workspace#654'));
  assert.ok(refs.includes('provider-services#201'));
  assert.ok(refs.includes('backend-components#239'));
  assert.ok(refs.includes('backend-components#252'));
  assert.ok(refs.includes('marketplace#685'));
  assert.ok(refs.includes('provider-services#187'));
  assert.ok(refs.includes('-#649'));
  assert.ok(!refs.some((r) => r.includes('#2026')), 'a date after a repo word is not a PR');
});

test('hasMergedWording accepts MERGED and rejects negated or future forms (IR finding 1)', () => {
  assert.equal(hasMergedWording('DONE Clinic PR 500 MERGED `abc`'), true);
  assert.equal(hasMergedWording('PR 500 MERGED at 2026-12-29'), true);
  assert.equal(hasMergedWording('PR 500 has been MERGED'), true);
  assert.equal(hasMergedWording('HELD (not merged); PR 500 at head `abc`'), false);
  assert.equal(hasMergedWording('PR 500 stays unmerged at `abc`'), false);
  assert.equal(hasMergedWording('PR 500 NOT_MERGED'), false);
  assert.equal(hasMergedWording('PR 500 open'), false);
  // The exact sentences from the IR review at eeb169a8.
  assert.equal(hasMergedWording('PR 1001 not yet merged'), false);
  assert.equal(hasMergedWording('PR 1001 has not been merged'), false);
  assert.equal(hasMergedWording('PR 1001 will be MERGED after review'), false);
  assert.equal(hasMergedWording('PR 1001 to be merged'), false);
  assert.equal(hasMergedWording('PR 1001: nothing merged'), false);
});

test('inferRepo picks the nearest repo mention around a bare PR reference', () => {
  assert.equal(inferRepo('workspace DRAFT PR https://github.com/mshall/kiorly-workspace/pull/650 at head; base (PR 649 at abc)', 100), 'workspace');
  assert.equal(inferRepo('Clinic row, PR 77 open', 14), 'clinic');
  assert.equal(inferRepo('no repo word at all, PR 77 open', 25), null);
});

test('positive: claims row says its PR MERGED while its queue row is still OPEN', () => {
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100; risk 1)', status: 'DONE Clinic PR 500 MERGED `abc123`; claim released' }),
  ]);
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic, risk 1] test row', status: 'OPEN' })]);
  const report = detectDrift({ claimsText, queueText });
  assert.equal(report.stats.driftRows, 1);
  assert.equal(report.drift[0].qid, 'Q-100');
  assert.equal(report.drift[0].prs[0].repo, 'clinic');
  assert.equal(report.drift[0].prs[0].number, 500);
  assert.deepEqual(report.drift[0].prs[0].evidence, ['claim-status']);
  assert.match(formatReport(report), /DRIFT Q-100 \(queue OPEN\): .*clinic#500 \[claim-status\]/);
});

test('negative fixture: a DONE queue row, an open PR, or "not merged" wording is not drift', () => {
  const row = claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100; risk 1)', status: 'DONE Clinic PR 500 MERGED `abc`' });
  const doneQueue = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'DONE Clinic PR 500 MERGED `abc`' })]);
  assert.equal(detectDrift({ claimsText: handoff([row]), queueText: doneQueue }).stats.driftRows, 0);

  const openPrClaim = claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'IN REVIEW: Clinic PR 500 open at head `abc`' });
  const openQueue = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  assert.equal(detectDrift({ claimsText: handoff([openPrClaim]), queueText: openQueue }).stats.driftRows, 0);

  const notMerged = claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'HELD until SEPARATION_CLOSED, not merged; Clinic PR 500 at `abc`' });
  assert.equal(detectDrift({ claimsText: handoff([notMerged]), queueText: openQueue }).stats.driftRows, 0);
});

test('IR finding 1: negated or future merged wording in a claim is never drift', () => {
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  for (const status of [
    'IN REVIEW: Clinic PR 1001 not yet merged',
    'IN REVIEW: Clinic PR 1001 has not been merged',
    'IN REVIEW: Clinic PR 1001 will be MERGED after review',
    'IN REVIEW: Clinic PR 1001 to be merged',
    'IN REVIEW: Clinic PR 1001: nothing merged yet',
    'HELD: Clinic PR 1001 not merged at `abc`',
  ]) {
    const claimsText = handoff([claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status })]);
    assert.equal(detectDrift({ claimsText, queueText }).stats.driftRows, 0, status);
  }
});

test('IR finding 2: another PR merged in a dependency clause is not borrowed and is not drift', () => {
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'IN REVIEW: Clinic PR 1001 OPEN; depends on Clinic PR 999 MERGED' }),
  ]);
  assert.equal(detectDrift({ claimsText, queueText }).stats.driftRows, 0);
});

test('IR finding (reverse order): a previous PR\'s MERGED is not borrowed by a comma/and-joined open PR; an open own PR keeps the row legitimately open', () => {
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  for (const status of [
    'IN REVIEW: PR 999 MERGED, PR 1001 open',
    'IN REVIEW: PR 999 MERGED and PR 1001 OPEN',
    'IN REVIEW: PR 999 MERGED, PR 1001 in review',
    'IN REVIEW: Clinic PR 999 MERGED, follow-up PR 1001 CI running',
  ]) {
    const claimsText = handoff([claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status })]);
    const r = detectDrift({ claimsText, queueText });
    assert.equal(r.stats.driftRows, 0, status);
    assert.deepEqual(r.drift.flatMap((d) => d.prs.map((p) => p.number)), [], status);
  }
});

test('all owned PRs merged is drift; merged before or after the reference; dependency and negation still excluded', () => {
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  const run = (status) => detectDrift({ claimsText: handoff([claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status })]), queueText });
  const both = run('DONE: Clinic PR 1001 MERGED `abc`; Clinic PR 1002 MERGED `def`');
  assert.equal(both.stats.driftRows, 1);
  assert.deepEqual(both.drift[0].prs.map((p) => p.number).sort(), [1001, 1002]);
  const ownMergedDepMerged = run('DONE: Clinic PR 1001 MERGED `abc`; depends on Clinic PR 999 MERGED');
  assert.equal(ownMergedDepMerged.stats.driftRows, 1);
  assert.deepEqual(ownMergedDepMerged.drift[0].prs.map((p) => p.number), [1001]);
  const adjacentBefore = run('DONE: merged Clinic PR 500');
  assert.equal(adjacentBefore.stats.driftRows, 1);
  assert.deepEqual(adjacentBefore.drift[0].prs.map((p) => p.number), [500]);
  const negatedBefore = run('HELD: not merged Clinic PR 500');
  assert.equal(negatedBefore.stats.driftRows, 0);
  const openThenMerged = run('IN REVIEW: Clinic PR 1001 open; Clinic PR 999 MERGED');
  assert.equal(openThenMerged.stats.driftRows, 0, 'an open owned PR keeps the queue row legitimately open');
});

test('an incidental Q-id mention does not turn another OPEN row into a drift match', () => {
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-200 thing (queue row Q-200)', status: 'DONE Clinic PR 500 MERGED `abc`; Clinic audit-config half remains Q-999 (kimi, OPEN)' }),
  ]);
  const queueText = queue([
    qrow({ id: 'Q-200', desc: '[repo kiorly-clinic] own row', status: 'DONE' }),
    qrow({ id: 'Q-999', desc: '[repo kiorly-clinic] other row', status: 'OPEN' }),
  ]);
  assert.equal(detectDrift({ claimsText, queueText }).stats.driftRows, 0);
});

test('repo scoping: a merged PR of another repo never matches a Clinic queue row', () => {
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'DONE Marketplace PR 500 MERGED `abc`' }),
  ]);
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  assert.equal(detectDrift({ claimsText, queueText }).stats.driftRows, 0);
  // Same via the merged snapshot.
  assert.equal(detectDrift({
    claimsText, queueText, merged: [{ repo: 'kiorly-marketplace', number: 500, title: 'other repo' }],
  }).stats.driftRows, 0);
});

test('merged snapshot: a bare PR resolves to its repo and is counted as merged evidence', () => {
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'IN REVIEW: Clinic row, PR 77 open at head `abc`' }),
  ]);
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  const report = detectDrift({
    claimsText, queueText,
    merged: [{ repo: 'kiorly-clinic', number: 77, title: 'merge title', mergedAt: '2026-12-29T08:00:00Z' }],
  });
  assert.equal(report.stats.driftRows, 1);
  assert.equal(report.drift[0].prs[0].repo, 'clinic');
  assert.equal(report.drift[0].prs[0].number, 77);
  assert.deepEqual(report.drift[0].prs[0].evidence, ['merged-snapshot']);
  assert.equal(report.stats.mergedSnapshotRepos, 1);
});

test('merged snapshot: object-keyed shape is accepted; a second evidence source merges without duplicates', () => {
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'DONE Clinic PR 500 MERGED `abc`; https://github.com/mshall/kiorly-clinic/pull/500' }),
  ]);
  const queueText = queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]);
  const report = detectDrift({ claimsText, queueText, merged: { 'kiorly-clinic': [500] } });
  assert.equal(report.stats.driftRows, 1);
  assert.equal(report.drift[0].prs.length, 1);
  assert.deepEqual(report.drift[0].prs[0].evidence.sort(), ['claim-status', 'merged-snapshot']);
});

test('multi-repo queue row: repo inferred from the claim status; unrelated repo rows stay clean', () => {
  const claimsText = handoff([
    claim({ agent: 'DeepSeek Q-300 workspace half (queue row Q-300)', status: 'DONE workspace PR 650 MERGED `abc`' }),
  ]);
  const queueText = queue([qrow({ id: 'Q-300', desc: '[repos kiorly-workspace and kiorly-clinic]', status: 'OPEN (released)' })]);
  const report = detectDrift({ claimsText, queueText });
  assert.equal(report.stats.driftRows, 1);
  assert.equal(report.drift[0].prs[0].repo, 'workspace');
  assert.match(formatReport(report), /queue OPEN \(released\)/);
});

test('queue parser tolerates extra pipes and odd rows; only real Q rows are returned', () => {
  const text = [
    'header junk',
    '| Q-100 | desc | deepseek | no | OPEN (released) | note with | pipe |',
    '| Q-101 | desc | deepseek | no | CLAIMED by kimi 2026-12-29 |',
    '| not-a-row | x | y | z | OPEN |',
    '| Q-102 | short row | only | three |',
  ].join('\n');
  const rows = parseQueue(text);
  assert.deepEqual(rows.map((r) => r.id), ['Q-100', 'Q-101']);
  assert.equal(rows[0].open, true);
  assert.match(rows[0].status, /note with \| pipe/);
  assert.equal(rows[1].open, false);
});

test('CLI: JSON report reconciles counts; --fail-on-drift exits 1; a clean run exits 0', () => {
  const driftRoot = tmpRoot({
    '_docs/LLM_HANDOFF.md': handoff([claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'DONE Clinic PR 500 MERGED `abc`' })]),
    '_docs/agent-queue/WORK_QUEUE.md': queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'OPEN' })]),
  });
  const cleanRoot = tmpRoot({
    '_docs/LLM_HANDOFF.md': handoff([claim({ agent: 'DeepSeek Q-100 thing (queue row Q-100)', status: 'DONE Clinic PR 500 MERGED `abc`' })]),
    '_docs/agent-queue/WORK_QUEUE.md': queue([qrow({ id: 'Q-100', desc: '[repo kiorly-clinic]', status: 'DONE' })]),
  });
  try {
    const r = run(['--json'], driftRoot);
    assert.equal(r.status, 0);
    const report = JSON.parse(r.stdout);
    assert.equal(report.stats.driftRows, 1);
    assert.equal(report.stats.openQueueRows, 1);
    assert.equal(report.drift.length, 1);
    assert.match(formatReport(report), /DRIFT \(claims row whose PR is merged/);
    assert.equal(run(['--fail-on-drift'], driftRoot).status, 1);
    assert.equal(run(['--fail-on-drift'], cleanRoot).status, 0);
  } finally { rmSync(driftRoot, { recursive: true, force: true }); rmSync(cleanRoot, { recursive: true, force: true }); }
});

test('CLI usage/read errors exit 2', () => {
  const root = tmpRoot({ '_docs/LLM_HANDOFF.md': handoff([]), '_docs/agent-queue/WORK_QUEUE.md': queue([]) });
  try {
    assert.equal(run(['--nope'], root).status, 2);
    assert.equal(run(['--claims'], root).status, 2);
    assert.equal(run(['--claims', 'missing.md'], root).status, 2);
    assert.equal(run(['--help'], root).status, 0);
    assert.equal(run([], root).status, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
