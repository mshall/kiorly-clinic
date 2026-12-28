#!/usr/bin/env node
// AH-C2 criterion 14 negative control (gap G3, queue row Q-093): the step run by .github/workflows/c14-negative-control.yml.
// It proves, at the checked-out candidate head, that the two gates criterion 14 relies on CAN go red, by feeding each one a seeded
// violation and requiring a red verdict, after a clean baseline that must be green (an always-red gate proves nothing):
//   1. the `ci-required` aggregate (scripts/ci/ci-required-aggregate.mjs, the real CLI, spawned): baseline NEEDS with every job of
//      the ci-required job in ci-test.yml `success` must exit 0; the same NEEDS with one mandatory job `failure` must exit nonzero.
//   2. the bypass scanner (scanWorkflowExclusions of ci-gate-inventory.mjs): ci-test.yml as checked out must scan without throwing;
//      a copy with one seeded `continue-on-error: true` job appended must report that exact new exclusion.
// Exit polarity is inverted on purpose, because this is a NEGATIVE control:
//   exit 1  RED: every precondition held and both gates went red on the seeded violations (the expected, wanted outcome).
//   exit 0  NOT RED: a gate stayed green on its seeded violation, or a precondition failed (no GITHUB_SHA, tree not at the run head,
//           baseline not green, unreadable workflow), or anything threw. A green run is the alarm, and ci-gate-inventory counts any
//           control run that did not fail in the declared job under negative_controls_not_red, so every unexpected path is fail-closed.
// Reads the working tree only: no network, no write outside the OS temp dir, no secrets.
import { readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { scanWorkflowExclusions } from './ci-gate-inventory.mjs';

export const SEEDED_JOB = 'c14-seeded-bypass';
const CI_WORKFLOW = 'ci-test.yml';
const AGGREGATE_JOB = 'ci-required';

/** Mandatory job names of the ci-required job in ci-test.yml (`needs: [a, b]`). */
export function aggregateNeeds(text) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => new RegExp(`^\\s+${AGGREGATE_JOB}:\\s*$`).test(l));
  if (at < 0) throw new Error(`${CI_WORKFLOW}: no ${AGGREGATE_JOB} job`);
  const ind = lines[at].length - lines[at].trimStart().length;
  for (let n = at + 1; n < lines.length; n++) {
    const l = lines[n];
    if (l.trim() !== '' && l.length - l.trimStart().length <= ind) break;
    const m = /^\s+needs:\s*\[([^\]]*)\]\s*$/.exec(l);
    if (m) { const names = m[1].split(',').map((s) => s.trim()).filter(Boolean); if (names.length > 0 && names.every((s) => /^[A-Za-z0-9_-]+$/.test(s))) return names; }
  }
  throw new Error(`${CI_WORKFLOW}: ${AGGREGATE_JOB} has no single-line needs list`);
}

/** ci-test.yml with one seeded continue-on-error job appended under `jobs:` (which must be the last top-level key). */
export function seedBypass(text) {
  const lines = text.replace(/\n+$/, '').split('\n');
  const top = lines.map((l, i) => ({ l, i })).filter(({ l }) => /^[A-Za-z0-9_'"-]+:/.test(l));
  const last = top[top.length - 1];
  if (!last || !/^jobs:\s*$/.test(last.l)) throw new Error(`${CI_WORKFLOW}: jobs: is not the last top-level key`);
  const first = lines.slice(last.i + 1).find((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  const ind = first ? first.length - first.trimStart().length : 0;
  if (ind === 0) throw new Error(`${CI_WORKFLOW}: cannot read the job indentation`);
  const p = ' '.repeat(ind);
  return `${lines.join('\n')}\n${p}${SEEDED_JOB}:\n${p}  runs-on: ubuntu-latest\n${p}  continue-on-error: true\n${p}  steps:\n${p}    - run: echo seeded\n`;
}

export function runControl({ root = process.cwd(), env = process.env, scan = scanWorkflowExclusions, aggregatePath = path.join(root, 'scripts', 'ci', 'ci-required-aggregate.mjs') } = {}) {
  const lines = [];
  const notRed = (why) => { lines.push(`NEGATIVE CONTROL NOT RED: ${why}`); return { red: false, code: 0, lines }; };
  try {
    const expected = env.GITHUB_SHA;
    if (!/^[0-9a-f]{40}$/.test(expected ?? '')) return notRed('GITHUB_SHA is not a 40 hex sha, so the run head is unknown');
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    if (head !== expected) return notRed(`checked-out tree ${head.slice(0, 9)} is not the run head ${expected.slice(0, 9)}`);
    lines.push(`candidate head ${head}`);

    const wfText = readFileSync(path.join(root, '.github', 'workflows', CI_WORKFLOW), 'utf8');
    const needs = aggregateNeeds(wfText).filter((j) => j !== 'changes');
    if (needs.length === 0) return notRed(`${AGGREGATE_JOB} has no mandatory job besides changes`);
    const aggregate = (results) => spawnSync(process.execPath, [aggregatePath], {
      cwd: root, encoding: 'utf8', env: { PATH: env.PATH ?? process.env.PATH, NEEDS: JSON.stringify({ changes: { result: 'success', outputs: { code: 'true' } }, ...results }) },
    });
    const clean = aggregate(Object.fromEntries(needs.map((j) => [j, { result: 'success' }])));
    if (clean.status !== 0) return notRed(`ci-required aggregate is not green on the clean baseline (exit ${clean.status})`);
    const seeded = aggregate(Object.fromEntries(needs.map((j, i) => [j, { result: i === 0 ? 'failure' : 'success' }])));
    if (seeded.status === 0) return notRed(`ci-required aggregate stayed green with ${needs[0]}=failure seeded`);
    lines.push(`ci-required aggregate: RED on seeded ${needs[0]}=failure (exit ${seeded.status}, clean baseline exit 0)`);

    const base = scan(CI_WORKFLOW, wfText).map((e) => e.id);
    const seededId = `${CI_WORKFLOW}#${SEEDED_JOB}:continue-on-error`;
    if (base.includes(seededId)) return notRed(`baseline already reports ${seededId}`);
    const found = scan(CI_WORKFLOW, seedBypass(wfText)).map((e) => e.id).filter((id) => !base.includes(id));
    if (!found.includes(seededId)) return notRed(`bypass scanner missed the seeded ${seededId}`);
    lines.push(`bypass scanner: RED on seeded ${seededId}`);
    lines.push('NEGATIVE CONTROL RED: both gates went red on the seeded violations at the candidate head (expected failure)');
    return { red: true, code: 1, lines };
  } catch (e) {
    return notRed(`control could not run: ${String(e?.message ?? e).split('\n')[0]}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const r = runControl();
  for (const l of r.lines) console.log(l);
  if (!r.red) console.log('::error::c14 negative control did not go red; criterion 14 counts this run under negative_controls_not_red');
  process.exitCode = r.code;
}
