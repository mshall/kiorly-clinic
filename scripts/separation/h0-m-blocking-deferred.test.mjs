// Q-383 C04 follow-up: the deferred-PR report section of h0-m-blocking.mjs (additive; existing lines, exit codes and the
// blocking computation are covered unchanged by h0-m-blocking.test.mjs). Pure: run() with an injected PR list, a temp register file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from './h0-m-blocking.mjs';

const sha = (c) => c.repeat(40);
const dir = mkdtempSync(join(tmpdir(), 'h0def-'));
let seq = 0;
const reg = (deferrals, extra = {}) => { const p = join(dir, `r${seq++}.json`); writeFileSync(p, typeof deferrals === 'string' ? deferrals : JSON.stringify({ schema: 'c04-deferral-register/1', deferrals, ...extra })); return p; };
const entry = (repo, number, head, subclass = 'HOLD-AND-MERGE-LATER', extra = {}) => ({ repo, number, head_at_record_time: head, outcome: 'DEFER', subclass, reason: 'free text that must never be echoed', ...extra });
// non-Clinic PRs are always in M (strict head equality), so they make deterministic blocking candidates
const mp = (number, head = sha('a')) => ({ repo: 'marketplace', number, isDraft: false, headRefOid: head });
const go = (prs, argv) => { const out = []; const code = run(argv, () => prs, (l) => out.push(l)); return { code, out, text: out.join('\n') }; };
const rows = (text, tag) => text.split('\n').filter((l) => l.startsWith(tag));

test('valid deferral: listed VALID with class and in_blocking=no, totals agree with the blocking count, exit 0', () => {
  const r = go([mp(706)], ['--register', reg([entry('marketplace', 706, sha('a'), 'NEVER-MERGE-RED-VEHICLE')])]);
  assert.equal(r.code, 0);
  assert.deepEqual(rows(r.text, 'DEFERRED VALID'), ['DEFERRED VALID marketplace#706@aaaaaaaa class=NEVER-MERGE-RED-VEHICLE in_blocking=no']);
  assert.match(r.text, /^DEFERRED totals: in_M=1 valid=1 voided=0 not_open=0 blocking=0$/m);
  assert.match(r.out.at(-1), /^M_blocking count: 0 \(in M: 1\)$/);
});
test('voided deferral: the head moved, VOIDED with both 8-hex heads, the PR is back in blocking, exit 1', () => {
  const r = go([mp(706, sha('b'))], ['--register', reg([entry('marketplace', 706, sha('a'))])]);
  assert.equal(r.code, 1);
  assert.deepEqual(rows(r.text, 'DEFERRED VOIDED'), ['DEFERRED VOIDED marketplace#706 recorded=aaaaaaaa live=bbbbbbbb class=HOLD-AND-MERGE-LATER in_blocking=yes']);
  assert.match(r.text, /^BLOCKING marketplace#706@b{40}/m);
  assert.match(r.text, /^DEFERRED totals: in_M=1 valid=0 voided=1 not_open=0 blocking=1$/m);
});
test('empty register: section shows zero deferred, blocking unchanged', () => {
  const r = go([mp(1)], ['--register', reg([])]);
  assert.equal(r.code, 1);
  assert.equal(rows(r.text, 'DEFERRED VALID').length + rows(r.text, 'DEFERRED VOIDED').length, 0);
  assert.match(r.text, /^DEFERRED totals: in_M=1 valid=0 voided=0 not_open=0 blocking=1$/m);
});
test('malformed register fails closed: exit 2, a fixed code, no blocking list, no echo of the content', () => {
  const secret = 'SECRET-TEXT-123';
  const bad = [
    ['REGISTER_NOT_JSON', `{ not json ${secret}`],
    ['REGISTER_SCHEMA', JSON.stringify({ schema: 'other/1', deferrals: [] })],
    ['REGISTER_SCHEMA', JSON.stringify({ schema: 'c04-deferral-register/1', deferrals: 'x' })],
    ['REGISTER_SCHEMA', '[]'],
    ['REGISTER_ENTRY_INVALID', JSON.stringify({ schema: 'c04-deferral-register/1', deferrals: [entry('nope', 1, sha('a'))] })],
    ['REGISTER_ENTRY_INVALID', JSON.stringify({ schema: 'c04-deferral-register/1', deferrals: [entry('marketplace', 1, 'abc123')] })],
    ['REGISTER_ENTRY_INVALID', JSON.stringify({ schema: 'c04-deferral-register/1', deferrals: [entry('marketplace', 1.5, sha('a'))] })],
    ['REGISTER_ENTRY_INVALID', JSON.stringify({ schema: 'c04-deferral-register/1', deferrals: [entry('marketplace', 1, sha('a'), 'X', { outcome: 'CLOSE' })] })],
    ['REGISTER_ENTRY_INVALID', JSON.stringify({ schema: 'c04-deferral-register/1', deferrals: [entry('marketplace', 1, sha('a')), entry('marketplace', 1, sha('a'))] })],
  ];
  for (const [code, text] of bad) {
    const r = go([mp(1)], ['--register', reg(text)]);
    assert.equal(r.code, 2, code);
    assert.equal(r.text, `bad input: register ${code}`, code);
    assert.doesNotMatch(r.text, new RegExp(secret));
  }
  assert.equal(go([mp(1)], ['--register', join(dir, 'missing.json')]).text, 'bad input: register REGISTER_UNREADABLE');
  assert.equal(go([mp(1)], ['--register']).code, 2);
});
test('unknown PR in the register (not open): NOT_OPEN, counted apart, never valid, never blocking', () => {
  const r = go([mp(1)], ['--register', reg([entry('clinic', 995, sha('c'))])]);
  assert.deepEqual(rows(r.text, 'DEFERRED NOT_OPEN'), ['DEFERRED NOT_OPEN clinic#995 recorded=cccccccc class=HOLD-AND-MERGE-LATER']);
  assert.match(r.text, /^DEFERRED totals: in_M=1 valid=0 voided=0 not_open=1 blocking=1$/m);
});
test('with --register the register itself defers: a VALID entry is in_blocking=no and exits 0 (no second source to drift)', () => {
  const r = go([mp(706)], ['--register', reg([entry('marketplace', 706, sha('a'))])]);
  assert.equal(r.code, 0);
  assert.match(r.text, /DEFERRED VALID marketplace#706@aaaaaaaa class=HOLD-AND-MERGE-LATER in_blocking=no/);
  assert.match(r.out.at(-1), /^M_blocking count: 0 \(in M: 1\)$/);
});
test('F1: a VOIDED register entry (head moved) does NOT defer: BLOCKING line, in_blocking=yes, blocking=1, exit 1, JSON agrees', () => {
  const p = reg([entry('marketplace', 706, sha('a'))]);
  const r = go([mp(706, sha('b'))], ['--register', p]);
  assert.equal(r.code, 1);
  assert.match(r.text, /^BLOCKING marketplace#706@b{40}/m);
  assert.match(r.text, /^DEFERRED VOIDED marketplace#706 recorded=aaaaaaaa live=bbbbbbbb class=HOLD-AND-MERGE-LATER in_blocking=yes$/m);
  const j = JSON.parse(go([mp(706, sha('b'))], ['--json', '--register', p]).text);
  assert.equal(j.exit, 1); assert.equal(j.totals.blocking, 1); assert.equal(j.deferred[0].status, 'VOIDED'); assert.equal(j.deferred[0].in_blocking, true);
});
test('F1: status and in_blocking never disagree (VALID => no, VOIDED => yes, for every register head vs live head)', () => {
  for (const [rec, live] of [['a', 'a'], ['a', 'b'], ['c', 'c'], ['c', 'a']]) {
    const r = go([mp(706, sha(live))], ['--json', '--register', reg([entry('marketplace', 706, sha(rec))])]);
    const d = JSON.parse(r.text).deferred[0];
    assert.equal(d.status, rec === live ? 'VALID' : 'VOIDED'); assert.equal(d.in_blocking, d.status === 'VOIDED'); assert.equal(r.code, d.in_blocking ? 1 : 0);
  }
});
test('F1: --deferred together with --register is refused (exit 2, fixed text, nothing else printed), in either order', () => {
  const p = reg([entry('marketplace', 706, sha('a'))]);
  for (const argv of [['--register', p, '--deferred', 'marketplace#706'], ['--deferred', `marketplace#706@${sha('a')}`, '--register', p], ['--json', '--deferred', 'marketplace#706', '--register', p]]) {
    const r = go([mp(706)], argv);
    assert.equal(r.code, 2); assert.equal(r.text, 'bad input: --deferred and --register are mutually exclusive');
  }
});
test('mutant kill: a non-string subclass is an invalid entry (not silently OTHER)', () => {
  for (const sub of [undefined, null, 5, ['HOLD-AND-MERGE-LATER'], {}]) {
    const r = go([mp(1)], ['--register', reg([{ ...entry('marketplace', 1, sha('a')), subclass: sub }])]);
    assert.equal(r.code, 2); assert.equal(r.text, 'bad input: register REGISTER_ENTRY_INVALID');
  }
});
test('UNKNOWN_FILES in a register-deferred PR is still blocking (register cannot defer unknown content)', () => {
  const p = reg([entry('clinic', 5, sha('a'))]);
  const r = go([{ repo: 'clinic', number: 5, isDraft: false, headRefOid: sha('a'), changedFiles: 2, files: [{ filename: '_docs/x.md', status: 'added' }] }], ['--register', p]);
  assert.equal(r.code, 1); assert.match(r.text, /^BLOCKING clinic#5@a{40}/m); assert.match(r.text, /NOTE deferral ignored for clinic#5/);
});
test('free-text reason is never printed; an unknown subclass prints the fixed code OTHER', () => {
  const r = go([mp(706)], ['--register', reg([entry('marketplace', 706, sha('a'), 'some free subclass text')])]);
  assert.match(r.text, /class=OTHER/);
  assert.doesNotMatch(r.text, /free text|free subclass/);
});
test('--deferred only (no register): entries listed with class=UNRECORDED, head-bound entries checked, unbound entries VALID', () => {
  const r = go([mp(706, sha('b')), mp(707)], ['--deferred', `marketplace#706@${sha('a')},marketplace#707`]);
  assert.match(r.text, /^DEFERRED VOIDED marketplace#706 recorded=aaaaaaaa live=bbbbbbbb class=UNRECORDED in_blocking=yes$/m);
  assert.match(r.text, /^DEFERRED VALID marketplace#707 class=UNRECORDED in_blocking=no$/m);
});
test('neither flag: no DEFERRED line at all and the count line stays last (old output unchanged)', () => {
  const r = go([mp(1)], []);
  assert.equal(r.text, ['BLOCKING marketplace#1@' + sha('a') + ': non-Clinic key: strict head equality at F11', 'M_blocking count: 1 (in M: 1)'].join('\n'));
});
test('--json: one object with fixed fields, same exit code, no free text, no reasons', () => {
  const r = go([mp(706), mp(707, sha('b'))], ['--json', '--register', reg([entry('marketplace', 706, sha('a')), entry('marketplace', 707, sha('a'))])]);
  assert.equal(r.out.length, 1); const j = JSON.parse(r.text);
  assert.equal(r.code, 1); assert.equal(j.exit, 1);
  assert.deepEqual(j.totals, { in_m: 2, deferred_valid: 1, deferred_voided: 1, deferred_not_open: 0, blocking: 1 });
  assert.deepEqual(j.deferred.map((d) => [d.pr, d.status, d.class, d.recorded_head, d.live_head, d.in_blocking]),
    [['marketplace#706', 'VALID', 'HOLD-AND-MERGE-LATER', 'a'.repeat(8), 'a'.repeat(8), false], ['marketplace#707', 'VOIDED', 'HOLD-AND-MERGE-LATER', 'a'.repeat(8), 'b'.repeat(8), true]]);
  assert.deepEqual(j.blocking, [{ pr: 'marketplace#707', head: 'b'.repeat(40), draft: false, unknown: false }]);
  assert.doesNotMatch(r.text, /free text/);
});
test('--json on a malformed register still exits 2 with the fixed text (fail closed, no JSON success object)', () => {
  const r = go([mp(1)], ['--json', '--register', reg('nope')]);
  assert.equal(r.code, 2); assert.equal(r.text, 'bad input: register REGISTER_NOT_JSON');
});
test('exit codes and ERROR path unchanged: a failing list still exits 3 with no DEFERRED section', () => {
  const out = []; const code = run(['--register', reg([])], () => { throw new Error('boom'); }, (l) => out.push(l));
  assert.equal(code, 3); assert.doesNotMatch(out.join('\n'), /DEFERRED/);
});
test('the real register in the repo validates and every deferral is accounted for', () => {
  const real = new URL('../../_docs/separation/C04_DEFERRAL_REGISTER.json', import.meta.url);
  const d = JSON.parse(readFileSync(real, 'utf8')).deferrals;
  const prs = d.map((x) => ({ repo: x.repo, number: x.number, isDraft: false, headRefOid: x.head_at_record_time }));
  const r = go(prs, ['--register', real.pathname]);
  assert.equal(r.code, 0); assert.match(r.text, new RegExp(`^DEFERRED totals: in_M=${d.length} valid=${d.length} voided=0 not_open=0 blocking=0$`, 'm'));
});
test('the real register defers Marketplace 757 (Q-847 ops follow-up) head-bound, HOLD-AND-MERGE-LATER, with the reviewer-329 record', () => {
  const j = JSON.parse(readFileSync(new URL('../../_docs/separation/C04_DEFERRAL_REGISTER.json', import.meta.url), 'utf8'));
  const e = j.deferrals.filter((x) => x.repo === 'marketplace' && x.number === 757);
  assert.equal(e.length, 1);
  assert.equal(e[0].head_at_record_time, '10d5cfc78029b0fa2b885c8f2e64cd575f815e16');
  assert.equal(e[0].outcome, 'DEFER'); assert.equal(e[0].subclass, 'HOLD-AND-MERGE-LATER'); assert.equal(e[0].owner, 'deepseek');
  assert.deepEqual(e[0].review_record_refs, ['-329']);
  assert.ok(j.deferred_argument.split(',').includes('marketplace#757@10d5cfc78029b0fa2b885c8f2e64cd575f815e16'));
});
test('the doc describes the section, the flags and the fixed codes', () => {
  const doc = readFileSync(new URL('../../_docs/separation/Q383_C04_FREEZE_DECISION_AND_CANDIDATE_MANIFEST_2026-12-30.md', import.meta.url), 'utf8');
  for (const k of ['--register', '--json', 'DEFERRED totals', 'VOIDED', 'NOT_OPEN', 'REGISTER_ENTRY_INVALID', 'class=OTHER', 'mutually exclusive', 'plain text']) assert.ok(doc.includes(k), k);
});
test('the real register: deferred_argument (legacy --deferred path) equals the entries bound to their heads, and gives the same exit and blocking count', () => {
  const real = new URL('../../_docs/separation/C04_DEFERRAL_REGISTER.json', import.meta.url);
  const j = JSON.parse(readFileSync(real, 'utf8'));
  assert.deepEqual(j.deferred_argument.split(',').sort(), j.deferrals.map((x) => `${x.repo}#${x.number}@${x.head_at_record_time}`).sort());
  const prs = j.deferrals.map((x) => ({ repo: x.repo, number: x.number, isDraft: false, headRefOid: x.head_at_record_time }));
  const a = go(prs, ['--register', real.pathname]); const b = go(prs, ['--deferred', j.deferred_argument]);
  assert.equal(a.code, b.code); assert.equal(a.out.at(-1), b.out.at(-1));
});
test('the register note describes the mechanism (reads the file with --register, mutually exclusive)', () => {
  const note = JSON.parse(readFileSync(new URL('../../_docs/separation/C04_DEFERRAL_REGISTER.json', import.meta.url), 'utf8')).note;
  for (const k of ['--register', 'mutually exclusive', 'VOIDED']) assert.ok(note.includes(k), k);
  assert.doesNotMatch(note, /does not read this file/);
});
