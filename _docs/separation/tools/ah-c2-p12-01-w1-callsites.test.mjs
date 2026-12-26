import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ah-c2-p12-01-w1-callsites.mjs');

// Builds a tiny checkout pair that mirrors the pinned line numbers of two real call sites: the rules are keyed by file:line on purpose
// (a moved call site must be re-read, not silently re-classified).
function fixture(extraChannelsLine = null, rawSql = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'p12-01-callsites-'));
  const mp = path.join(root, 'marketplace');
  const pl = path.join(root, 'platform');
  const write = (repo, rel, lines) => {
    const p = path.join(repo, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, lines.join('\n') + '\n');
  };
  // Move the two calls to the real pinned lines: line 46 onInbound, 49 send, 86 add, 88 upsert.
  const lines = ["import { MessagingHub } from '@kiorly/platform/messaging/messaging-public';", ...Array(44).fill('//'), 'this.hub.onInbound("WHATSAPP", () => undefined);', '//', '//', 'await this.hub.send({ channel: "WHATSAPP", to: phone });'];
  while (lines.length < 85) lines.push('//');
  lines.push('await this.suppression.add({ address: phone });'); // 86
  lines.push('//');
  lines.push('await this.prisma.notificationPreference.upsert({ where: {}, create: {}, update: {} });'); // 88
  if (extraChannelsLine) { while (lines.length < extraChannelsLine - 1) lines.push('//'); lines.push('await this.prisma.message.updateMany({ where: {}, data: {} });'); }
  write(mp, 'apps/api/src/channels/whatsapp-booking.service.ts', lines);
  write(mp, 'apps/api/src/channels/other.ts', ['export const x = 1;']);
  write(pl, 'src/channels/placeholder.ts', ['export const y = 1;']);
  if (rawSql) write(pl, 'src/comms/raw.ts', ['async function q(prisma: any) {', '  await prisma.$executeRaw`DELETE FROM "MessageLog" WHERE id = 1`;', '}']);
  return { root, mp, pl };
}

const run = (mp, pl, extra = []) => {
  const out = path.join(path.dirname(mp), `out-${Math.random().toString(36).slice(2)}.json`);
  const r = spawnSync(process.execPath, [script, '--marketplace', mp, '--platform', pl, '--json', out, '--quiet', ...extra], { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json: fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null };
};

test('classifies the send, inbound, suppression and NotificationPreference sites at their pinned lines; drift is reported without --allow-drift', () => {
  const { mp, pl } = fixture();
  const strict = run(mp, pl);
  assert.equal(strict.status, 1, 'a fixture that does not reproduce the pinned totals must drift-fail');
  const r = run(mp, pl, ['--allow-drift']);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.equal(r.json.uncategorised.length, 0);
  assert.equal(r.json.totals.directSites, 1);
  assert.equal(r.json.totals.writes, 1);
  assert.equal(r.json.totals.sendSites, 1);
  assert.equal(r.json.totals.otherSites, 3);
  const direct = r.json.files.flatMap((f) => f.sites);
  assert.deepEqual([direct[0].model, direct[0].op, direct[0].kind, direct[0].coverage], ['NotificationPreference', 'upsert', 'write', 'g2']);
  const other = Object.fromEntries(r.json.otherSites.map((s) => [s.detail, s]));
  assert.equal(other['hub.onInbound'].coverage, 'gap');
  assert.equal(other['hub.send'].coverage, 'gap');
  assert.equal(other['suppression.add'].coverage, 'gap');
  assert.equal(other['hub.send'].kind, 'send');
});

test('a new W1 delegate site with no disposition rule is UNCATEGORISED and makes the run fail', () => {
  const { mp, pl } = fixture(200);
  const r = run(mp, pl, ['--allow-drift']);
  assert.equal(r.status, 1);
  assert.equal(r.json.uncategorised.length, 1);
  assert.deepEqual(r.json.uncategorised[0], { where: 'mp channels/whatsapp-booking.service.ts:200', detail: 'Message.updateMany' });
  const bad = r.json.files.flatMap((f) => f.sites).find((s) => s.line === 200);
  assert.equal(bad.coverage, 'UNCATEGORISED');
});

test('raw SQL naming a W1 table is reported as an uncategorised raw-sql site', () => {
  const { mp, pl } = fixture(null, true);
  const r = run(mp, pl, ['--allow-drift']);
  assert.equal(r.status, 1);
  assert.ok(r.json.uncategorised.some((u) => u.detail === 'raw-sql MessageLog' && u.where.startsWith('pl comms/raw.ts:')), JSON.stringify(r.json.uncategorised));
  assert.equal(r.json.totals.rawSqlSites, 1);
});

test('--help prints the usage and exits 2 without arguments', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage: node _docs\/separation\/tools\/ah-c2-p12-01-w1-callsites\.mjs/);
});
