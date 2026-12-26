import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanSource, scanFiles, stripComments } from './ah-c2-p12-02-sends-scan.mjs';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ah-c2-p12-02-sends-scan.mjs');
const F = (rel, text) => ({ rel: `apps/api/src/${rel}`, text });

test('counts hub.send, sendWithFailover and hub.adapter(x).send with exact lines', () => {
  const r = scanSource(['class A {', 'async f() {', '  await this.hub.send({ a: 1 });', "  await hub.sendWithFailover({ b: 2 });", "  await this.hub.adapter(pick('x')).send({ c: 3 });", '}', '}'].join('\n'), 'apps/api/src/leads/x.ts');
  assert.deepEqual(r.uncovered.map((s) => [s.line, s.kind]), [[3, 'hub.send'], [4, 'hub.sendWithFailover'], [5, 'hub.adapter(x).send']]);
});

test('read-only allow-list and bare adapter( are not counted', () => {
  const r = scanSource(["const m = this.hub.adapter('WHATSAPP').mode;", 'const c = this.hub.channelMode;', 'const g = this.growth.adapter(x).send2();', 'this.hub.setConfigSource(src);', 'const s = this.adapter(y).send(z);'].join('\n'), 'apps/api/src/growth/x.ts');
  assert.equal(r.uncovered.length, 0);
  assert.equal(r.configSource.length, 1);
});

test('patterns inside comments and strings-free comment blocks are ignored, lines stay exact', () => {
  const src = ['// this.hub.send(x)', '/* this.hub.send(y)', ' this.hub.receive(z) */', 'this.hub.send(real);'].join('\n');
  assert.equal(stripComments(src).split('\n').length, 4);
  const r = scanSource(src, 'apps/api/src/leads/x.ts');
  assert.deepEqual(r.uncovered.map((s) => s.line), [4]);
  assert.equal(r.inbound.length, 0);
});

test('notifier dispatch counts unless createPlatformNotifier first argument is the port-backed shim', () => {
  const plain = ['this.notifier = createPlatformNotifier(hub, { get });', 'const s = await this.notifier.service.dispatch({ a: 1 });'].join('\n');
  assert.equal(scanSource(plain, 'apps/api/src/partner-leads/a.ts').uncovered.length, 1);
  const shimmed = ['this.notifier = createPlatformNotifier(portNotifyShim, { get });', 'const s = await this.notifier.service.dispatch({ a: 1 });'].join('\n');
  const r = scanSource(shimmed, 'apps/api/src/partner-leads/a.ts');
  assert.equal(r.uncovered.length, 0);
  assert.equal(r.notifiers[0].shim, true);
  // a dispatch in a file that builds no notifier is not a send of this scan
  assert.equal(scanSource('this.bus.dispatch(x);', 'apps/api/src/medical-travel/c.ts').uncovered.length, 0);
});

test('inbound sites and the covered/outside split of engagement.notify', () => {
  const files = [
    F('channels/c.ts', 'await this.hub.receive({});\nthis.hub.onInbound("WHATSAPP", h);'),
    F('continuity/r.ts', 'await this.engagement.notify(s, {});'),
    F('records/r.ts', 'await this.engagement.notify(s, {});'),
    F('leads/x.spec.ts', 'this.hub.send(x);'),
    F('leads/test/y.ts', 'this.hub.send(x);'),
  ];
  const r = scanFiles(files);
  assert.deepEqual(r.totals, { uncovered: 0, covered: 1, inbound: 2, engagementNotifyOutside17: 1, notifierConstructions: 0, setConfigSource: 0 });
});

test('CLI on a fixture checkout: exit 0 when the expectation holds, 1 on mismatch, 2 without arguments', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'p12-02-scan-'));
  const w = (rel, text) => { const p = path.join(root, 'apps/api/src', rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
  w('leads/a.ts', 'this.hub.send(1);\nthis.hub.sendWithFailover(2);');
  w('continuity/b.ts', 'this.engagement.notify(s, {});');
  w('channels/c.ts', 'this.hub.receive({});');
  const run = (...a) => spawnSync(process.execPath, [script, ...a], { encoding: 'utf8' });
  const ok = run('--marketplace', root, '--expect', '2/1/1', '--quiet');
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(run('--marketplace', root, '--quiet').status, 1); // default 15/4/2 does not hold on the fixture
  assert.equal(run('--marketplace', root, '--expect', 'none', '--quiet').status, 0);
  assert.equal(run().status, 2);
  const out = path.join(root, 'o.json');
  assert.equal(run('--marketplace', root, '--expect', '2/1/1', '--quiet', '--json', out).status, 0);
  const j = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(j.label, 'STATIC');
  assert.equal(j.totals.uncovered, 2);
});

// Pin check against the real Marketplace commit; runs only when MARKETPLACE_CHECKOUT points at a checkout that has the pinned commit.
const mp = process.env.MARKETPLACE_CHECKOUT;
test('pinned Marketplace 56f072b7: 15 uncovered, 4 covered, 2 inbound', { skip: !mp }, () => {
  const r = spawnSync(process.execPath, [script, '--marketplace', mp, '--ref', '56f072b7c15bc6efecb89363fecaef17d1576b6b', '--quiet'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
