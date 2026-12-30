// Q-383 G1: M_blocking classifier (pure, no network). Red first: the module does not exist yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPr, evaluate, run } from './h0-m-blocking.mjs';

const f = (filename, status = 'modified', previous_filename) => ({ filename, status, ...(previous_filename ? { previous_filename } : {}) });

test('any open PR to a non-Clinic key is in M (draft or not)', () => {
  for (const repo of ['marketplace', 'provider-services', 'backend-components']) {
    assert.equal(classifyPr({ repo, number: 1, isDraft: true, files: [] }).inM, true, repo);
  }
});
test('Clinic: a path outside _docs/ puts the PR in M', () => {
  const r = classifyPr({ repo: 'clinic', number: 2, files: [f('_docs/x.md', 'added'), f('scripts/a.mjs')] });
  assert.equal(r.inM, true); assert.match(r.reasons.join(' '), /outside _docs\/.*scripts\/a\.mjs/);
});
test('Clinic: ANY change under _docs/separation/ is in M, added files too (B3: only manifest-registered evidence is exempt)', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 3, files: [f('_docs/separation/new-note.md', 'added')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 3, files: [f('_docs/separation/old.md', 'modified')] }).inM, true);
});
test('Clinic: the pinned C4 claim file and a rename out of _docs/separation/ are in M', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 4, files: [f('_docs/architecture-hardening/AH-C2-WS1-NONOWNED-CLASSIFICATION-V3-1-2026-12-27.md')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 4, files: [f('_docs/other/x.md', 'renamed', '_docs/separation/y.md')] }).inM, true);
});
test('Clinic: a new evidence file named by the head manifest is exempt, a changed existing evidence file is not', () => {
  const extra = { evidenceFiles: ['_docs/separation/evidence/old.json'], namedInputs: [], addedEvidenceFiles: ['_docs/separation/evidence/new.json'] };
  assert.equal(classifyPr({ repo: 'clinic', number: 5, files: [f('_docs/separation/evidence/new.json', 'added')] }, extra).inM, false);
  assert.equal(classifyPr({ repo: 'clinic', number: 5, files: [f('_docs/separation/evidence/old.json')] }, extra).inM, true);
});
test('Clinic: mailbox additions are not in M, modifying or deleting an existing mailbox file is (R1_MAILBOX_RECORD_MUTATED)', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 6, files: [f('_docs/agent-mailbox/a.md', 'added')] }).inM, false);
  assert.equal(classifyPr({ repo: 'clinic', number: 6, files: [f('_docs/agent-mailbox/a.md', 'modified')] }).inM, true);
  assert.equal(classifyPr({ repo: 'clinic', number: 6, files: [f('_docs/agent-mailbox/a.md', 'removed')] }).inM, true);
});
test('Clinic: docs outside _docs/separation/ and the mailbox are not in M', () => {
  assert.equal(classifyPr({ repo: 'clinic', number: 7, files: [f('_docs/agent-queue/WORK_QUEUE.md'), f('_docs/LLM_HANDOFF.md')] }).inM, false);
});
test('a Clinic PR with no file list is fail-closed (in M)', () => {
  const r = classifyPr({ repo: 'clinic', number: 8, files: undefined });
  assert.equal(r.inM, true); assert.match(r.reasons.join(' '), /no file list/);
});
test('unknown repo key is fail-closed (in M)', () => {
  assert.equal(classifyPr({ repo: 'workspace', number: 9, files: [] }).inM, true);
});
test('evaluate: deferred PRs leave M_blocking, a deferral for another repo with the same number does not', () => {
  const prs = [{ repo: 'marketplace', number: 748 }, { repo: 'clinic', number: 748, files: [f('apps/x.ts')] }, { repo: 'clinic', number: 10, files: [f('_docs/a.md')] }];
  const e = evaluate(prs, { deferred: ['marketplace#748'] });
  assert.deepEqual(e.blocking.map((b) => `${b.repo}#${b.number}`), ['clinic#748']);
  assert.equal(e.inM.length, 2);
});
test('evaluate: a deferral bound to a head SHA only counts for that head', () => {
  const sha = 'a'.repeat(40); const other = 'b'.repeat(40);
  const prs = [{ repo: 'marketplace', number: 5, headRefOid: other }];
  assert.equal(evaluate(prs, { deferred: [`marketplace#5@${sha}`] }).blocking.length, 1);
  assert.equal(evaluate([{ repo: 'marketplace', number: 5, headRefOid: sha }], { deferred: [`marketplace#5@${sha}`] }).blocking.length, 0);
});
test('run: exit 1 and prints the count when M_blocking is non-empty, exit 0 when empty, exit 2 on bad input', () => {
  const out = []; const w = (l) => out.push(l);
  const list = () => [{ repo: 'marketplace', number: 1, headRefOid: 'c'.repeat(40) }];
  assert.equal(run([], list, w), 1); assert.match(out.at(-1), /M_blocking count: 1/);
  assert.equal(run(['--deferred', 'marketplace#1'], list, w), 0); assert.match(out.at(-1), /M_blocking count: 0/);
  assert.equal(run(['--deferred', 'nonsense'], list, w), 2);
});
