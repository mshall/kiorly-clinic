import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkFile, checkPaths, extractLinks, formatReport, isRelativeTarget, normalizeTarget, pathLikeReferenceTarget,
} from './check-relative-links.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, 'check-relative-links.mjs');

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'rel-links-'));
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

test('isRelativeTarget and normalizeTarget classify targets', () => {
  assert.equal(isRelativeTarget('a.md'), true);
  assert.equal(isRelativeTarget('../b/c.md'), true);
  assert.equal(isRelativeTarget('#anchor'), false);
  assert.equal(isRelativeTarget('https://example.com/x'), false);
  assert.equal(isRelativeTarget('mailto:a@b.c'), false);
  assert.equal(isRelativeTarget('/root/abs.md'), false);
  assert.equal(isRelativeTarget('//host/x'), false);
  assert.equal(normalizeTarget('a%20b.md#frag?x=1'), 'a b.md');
  assert.equal(normalizeTarget('<a b.md>'), 'a b.md');
});

test('valid relative links — same dir, subdir, parent and fragment — are not broken', () => {
  const root = fixture({
    'docs/a.md': '[b](b.md) [sub](sub/c.md) [parent](../top.md) [frag](b.md#heading)\n',
    'docs/b.md': '# b\n',
    'docs/sub/c.md': '# c\n',
    'top.md': '# top\n',
  });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.linksChecked, 4);
    assert.deepEqual(r.broken, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('negative fixture: a deliberately broken relative link is reported with file and line', () => {
  const root = fixture({ 'docs/a.md': 'ok [b](b.md)\n\nbroken [x](does-not-exist.md)\n', 'docs/b.md': '# b\n' });
  try {
    const r = checkPaths(['docs'], root);
    assert.equal(r.filesChecked, 2);
    assert.equal(r.linksChecked, 2);
    assert.equal(r.broken.length, 1);
    assert.equal(r.broken[0].file, 'docs/a.md');
    assert.equal(r.broken[0].line, 3);
    assert.equal(r.broken[0].target, 'does-not-exist.md');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('CLI exits 1 on a broken link and 0 on a clean tree; summary counts links and files', () => {
  const bad = fixture({ 'docs/a.md': '[x](missing.md)\n', 'docs/b.md': '[ok](a.md)\n' });
  const good = fixture({ 'docs/a.md': '[ok](b.md)\n', 'docs/b.md': '# b\n' });
  try {
    const rb = run(['docs'], bad);
    assert.equal(rb.status, 1);
    assert.match(rb.stdout, /checked 2 relative links in 2 markdown file\(s\); broken 1/);
    assert.match(rb.stdout, /BROKEN docs\/a\.md:1 -> missing\.md/);
    const rg = run(['docs'], good);
    assert.equal(rg.status, 0);
    assert.match(rg.stdout, /broken 0/);
  } finally { rmSync(bad, { recursive: true, force: true }); rmSync(good, { recursive: true, force: true }); }
});

test('external links, pure anchors and root-absolute paths are skipped, not counted as broken', () => {
  const root = fixture({ 'docs/a.md': '[w](https://example.com) [m](mailto:x@y.z) [t](tel:+123) [a](#local) [r](/root/path.md)\n' });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.linksChecked, 0);
    assert.deepEqual(r.broken, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('fragment and query are stripped; percent-encoded and angle-bracket targets with spaces resolve', () => {
  const root = fixture({
    'docs/a.md': '[frag](b.md#part) [q](b.md?raw=1) [pct](my%20file.md) [angle](<my file.md>)\n',
    'docs/b.md': '# b\n',
    'docs/my file.md': '# space\n',
  });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.linksChecked, 4);
    assert.deepEqual(r.broken, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a broken link with a fragment still reports the file (fragment is not the problem)', () => {
  const root = fixture({ 'docs/a.md': '[x](missing.md#heading)\n' });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.broken.length, 1);
    assert.equal(r.broken[0].target, 'missing.md#heading');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('links inside fenced code blocks and inline code spans are ignored', () => {
  const text = [
    'Example only: `[not a link](missing1.md)`',
    '',
    '```md',
    '[also not a link](missing2.md)',
    '```',
    '',
    '~~~',
    '[still not](missing3.md)',
    '~~~',
    '',
    'Real [broken](missing4.md)',
  ].join('\n');
  const root = fixture({ 'docs/a.md': text });
  try {
    const links = extractLinks(text);
    assert.deepEqual(links.map((l) => l.target), ['missing4.md']);
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.broken.length, 1);
    assert.equal(r.broken[0].target, 'missing4.md');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('directory links, image links and reference-style definitions are checked', () => {
  const root = fixture({
    'docs/a.md': '[dir](sub/) [dir2](sub) ![img](img/pic.png)\n\n[ref]: ref-target.md\n[badref]: nope.md\n',
    'docs/sub/c.md': '# c\n',
    'docs/ref-target.md': '# ref\n',
    'docs/img/pic.png': 'x',
  });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.linksChecked, 5);
    assert.equal(r.broken.length, 1);
    assert.equal(r.broken[0].target, 'nope.md');
    assert.equal(r.broken[0].line, 4);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('prose reference definitions are not links; path-like definitions still are', () => {
  assert.equal(pathLikeReferenceTarget('n/a'), false);
  assert.equal(pathLikeReferenceTarget('not applicable'), false);
  assert.equal(pathLikeReferenceTarget('ref-target.md'), true);
  assert.equal(pathLikeReferenceTarget('../x/y.md'), true);
  const root = fixture({
    'docs/a.md': '[creative-tools]: n/a (no design work)\n[other]: not applicable (prose)\n[ok]: b.md\n[bad]: missing.md\n',
    'docs/b.md': '# b\n',
  });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.linksChecked, 2);
    assert.equal(r.broken.length, 1);
    assert.equal(r.broken[0].target, 'missing.md');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('footnote definitions ([^id]: ...) are not treated as link targets', () => {
  const root = fixture({
    'docs/a.md': 'Body text with a footnote.[^n1]\n\n[^n1]: MP 694 merge gate: prose that starts with a word.\n[^n2]: P12-04 corrected note.\n',
  });
  try {
    const r = checkFile(join(root, 'docs/a.md'), 'docs/a.md');
    assert.equal(r.linksChecked, 0);
    assert.deepEqual(r.broken, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('directory walk is recursive, deterministic and checks only markdown files', () => {
  const root = fixture({
    'docs/a.md': '[deep](sub/c.md)\n',
    'docs/sub/c.md': '[back](../a.md) [bad](missing.md)\n',
    'docs/sub/note.txt': '[not markdown](missing.txt)\n',
  });
  try {
    const r = checkPaths(['docs'], root);
    assert.equal(r.filesChecked, 2);
    assert.equal(r.linksChecked, 3);
    assert.equal(r.broken.length, 1);
    assert.equal(r.broken[0].file, 'docs/sub/c.md');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('CLI usage errors exit 2: no arguments, unknown flag, missing path', () => {
  const root = fixture({ 'docs/a.md': '# a\n' });
  try {
    assert.equal(run([], root).status, 2);
    assert.equal(run(['docs', '--nope'], root).status, 2);
    assert.equal(run(['docs/missing-dir'], root).status, 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('--json emits a machine-readable report with reconciling counts', () => {
  const root = fixture({ 'docs/a.md': '[ok](b.md) [bad](gone.md)\n', 'docs/b.md': '# b\n' });
  try {
    const r = run(['docs', '--json'], root);
    assert.equal(r.status, 1);
    const report = JSON.parse(r.stdout);
    assert.equal(report.filesChecked, 2);
    assert.equal(report.linksChecked, 2);
    assert.equal(report.broken.length, 1);
    assert.equal(report.broken[0].target, 'gone.md');
    assert.match(formatReport(report), /broken 1/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a markdown file passed directly works and a non-markdown file is not collected', () => {
  const root = fixture({ 'docs/only.md': '[ok](only.md)\n', 'docs/plain.txt': '[x](missing.md)\n' });
  try {
    const r = run(['docs/only.md', 'docs/plain.txt'], root);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /checked 1 relative links in 1 markdown file\(s\); broken 0/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
