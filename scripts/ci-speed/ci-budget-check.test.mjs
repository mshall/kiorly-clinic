import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import fs, { mkdtempSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path, { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function writeFixture(name, data) {
  const p = path.join(tmpDir, name);
  fs.writeFileSync(p, JSON.stringify(data, null, 2));
  return p;
}

let tmpDir;

test('setup', (t) => {
  tmpDir = mkdtempSync(join(tmpdir(), 'ci-budget-'));
});

test('--self-test', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [scriptPath, '--self-test'], { encoding: "utf8" });
  assert.strictEqual(result.status, 0);
  assert.ok(result.stdout.includes('self-test: PASS'));
});

test('no arguments', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [scriptPath], { encoding: "utf8" });
  assert.strictEqual(result.status, 2);
  assert.ok(result.stderr.includes('usage'));
});

test('--budgets without --samples', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [scriptPath, '--budgets', 'foo.json'], { encoding: "utf8" });
  assert.strictEqual(result.status, 2);
});

test('ALERT case', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const budgetsFile = writeFixture('budgets.json', {
    budgets: [
      {
        repo: 'r',
        workflow: 'ci.yml',
        side: 'main',
        baselineP50Minutes: 10,
        minSamples: 5,
        absoluteFloorMinutes: 1
      }
    ],
    rule: {
      pct: 0.10,
      window: 10,
      consecutiveAbove: 3
    }
  });
  const samplesFile = writeFixture('samples.json', [
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:00:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:01:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:02:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:03:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:04:00Z' }
  ]);
  const result = spawnSync(process.execPath, [scriptPath, '--budgets', budgetsFile, '--samples', samplesFile], { encoding: "utf8" });
  assert.strictEqual(result.status, 1);
  assert.ok(result.stdout.includes('ALERT'));
});

test('ALERT case --json', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const budgetsFile = writeFixture('budgets.json', {
    budgets: [
      {
        repo: 'r',
        workflow: 'ci.yml',
        side: 'main',
        baselineP50Minutes: 10,
        minSamples: 5,
        absoluteFloorMinutes: 1
      }
    ],
    rule: {
      pct: 0.10,
      window: 10,
      consecutiveAbove: 3
    }
  });
  const samplesFile = writeFixture('samples.json', [
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:00:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:01:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:02:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:03:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 12, conclusion: 'success', createdAt: '2026-12-23T00:04:00Z' }
  ]);
  const result = spawnSync(process.execPath, [scriptPath, '--budgets', budgetsFile, '--samples', samplesFile, '--json'], { encoding: "utf8" });
  assert.strictEqual(result.status, 1);
  const parsed = JSON.parse(result.stdout);
  assert.ok(Array.isArray(parsed.alerts));
  assert.strictEqual(parsed.alerts.length, 1);
  assert.ok(Array.isArray(parsed.all));
  assert.strictEqual(parsed.all.length, 1);
  assert.strictEqual(parsed.alerts[0].alert, true);
  assert.strictEqual(parsed.alerts[0].n, 5);
  assert.strictEqual(parsed.alerts[0].median, 12);
  assert.strictEqual(parsed.alerts[0].threshold, 11);
});

test('No alert: five samples of 10 minutes', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const budgetsFile = writeFixture('budgets.json', {
    budgets: [
      {
        repo: 'r',
        workflow: 'ci.yml',
        side: 'main',
        baselineP50Minutes: 10,
        minSamples: 5,
        absoluteFloorMinutes: 1
      }
    ],
    rule: {
      pct: 0.10,
      window: 10,
      consecutiveAbove: 3
    }
  });
  const samplesFile = writeFixture('samples.json', [
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 10, conclusion: 'success', createdAt: '2026-12-23T00:00:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 10, conclusion: 'success', createdAt: '2026-12-23T00:01:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 10, conclusion: 'success', createdAt: '2026-12-23T00:02:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 10, conclusion: 'success', createdAt: '2026-12-23T00:03:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 10, conclusion: 'success', createdAt: '2026-12-23T00:04:00Z' }
  ]);
  const result = spawnSync(process.execPath, [scriptPath, '--budgets', budgetsFile, '--samples', samplesFile], { encoding: "utf8" });
  assert.strictEqual(result.status, 0);
  assert.ok(result.stdout.includes('ci-budget-check: OK'));
});

test('Cancelled runs are excluded', (t) => {
  const scriptPath = fileURLToPath(new URL('./ci-budget-check.mjs', import.meta.url));
  const budgetsFile = writeFixture('budgets.json', {
    budgets: [
      {
        repo: 'r',
        workflow: 'ci.yml',
        side: 'main',
        baselineP50Minutes: 10,
        minSamples: 5,
        absoluteFloorMinutes: 1
      }
    ],
    rule: {
      pct: 0.10,
      window: 10,
      consecutiveAbove: 3
    }
  });
  const samplesFile = writeFixture('samples.json', [
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 20, conclusion: 'cancelled', createdAt: '2026-12-23T00:00:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 20, conclusion: 'cancelled', createdAt: '2026-12-23T00:01:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 20, conclusion: 'cancelled', createdAt: '2026-12-23T00:02:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 20, conclusion: 'success', createdAt: '2026-12-23T00:03:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 20, conclusion: 'success', createdAt: '2026-12-23T00:04:00Z' },
    { repo: 'r', workflow: 'ci.yml', side: 'main', wallMinutes: 20, conclusion: 'success', createdAt: '2026-12-23T00:05:00Z' }
  ]);
  const result = spawnSync(process.execPath, [scriptPath, '--budgets', budgetsFile, '--samples', samplesFile, '--json'], { encoding: "utf8" });
  assert.strictEqual(result.status, 0);
  const parsed = JSON.parse(result.stdout);
  assert.ok(Array.isArray(parsed.all));
  assert.strictEqual(parsed.all.length, 1);
  assert.strictEqual(parsed.all[0].n, 3);
});

test('teardown', (t) => {
  fs.rmSync(tmpDir, { recursive: true });
});
