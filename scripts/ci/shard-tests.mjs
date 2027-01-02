#!/usr/bin/env node
// Deterministic test-file partition for the sharded `CI test` workflow (AH-V1c #1).
//   node scripts/ci/shard-tests.mjs --cwd apps/api --glob "src/**/*.integration.test.ts" --shard 2 --total 4   -> files of shard 2/4, one per line
//   node scripts/ci/shard-tests.mjs --cwd apps/api --glob "..." --total 4 --verify                              -> proves every file is in exactly one shard
// Balance: longest-processing-time greedy. Weight = measured per-file wall milliseconds from scripts/ci/shard-weights.json
// (MEASURED on CI, 2 Jan 2027, from 10 successful ci-test runs: per-file wall time between file boundaries in the real
// shard logs, so it includes each file's process/tsx startup; the previous map was MEASURED on 23 Dec 2026 and had grown
// stale, which is what made shard 1/4 the slowest); a file missing from that map (new test) falls back to its size scaled
// by the map's median ms/byte, so new files are still spread sensibly. Stale map entries are ignored.
// Same inputs always give the same partition, so every shard job computes the same plan independently.
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function partition(files, total) {
  if (!Number.isInteger(total) || total < 1) throw new Error(`total must be a positive integer, got ${total}`);
  const sorted = [...files].sort((a, b) => b.weight - a.weight || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  const shards = Array.from({ length: total }, () => ({ weight: 0, files: [] }));
  for (const f of sorted) {
    let target = shards[0];
    for (const s of shards) if (s.weight < target.weight) target = s;
    target.files.push(f.file);
    target.weight += f.weight;
  }
  return shards.map((s) => s.files.sort());
}

// Returns problems (empty = every input file appears in exactly one shard, none invented).
export function verifyCoverage(allFiles, shards) {
  const problems = [];
  const seen = new Map();
  shards.forEach((files, i) => {
    for (const f of files) {
      if (seen.has(f)) problems.push(`duplicate: ${f} in shards ${seen.get(f) + 1} and ${i + 1}`);
      else seen.set(f, i);
    }
  });
  for (const f of allFiles) if (!seen.has(f)) problems.push(`missing: ${f}`);
  const all = new Set(allFiles);
  for (const f of seen.keys()) if (!all.has(f)) problems.push(`unexpected: ${f}`);
  if (allFiles.length === 0) problems.push('no test files matched the glob');
  shards.forEach((files, i) => {
    if (files.length === 0) problems.push(`shard ${i + 1} is empty`);
  });
  return problems;
}

export function weigh(sizes, timings) {
  // sizes: Map file -> bytes; timings: object file -> ms (may be empty)
  const ratios = [];
  for (const [f, bytes] of sizes) if (timings[f] > 0 && bytes > 0) ratios.push(timings[f] / bytes);
  ratios.sort((a, b) => a - b);
  const msPerByte = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1;
  return [...sizes].map(([file, bytes]) => ({ file, weight: Math.max(1, timings[file] > 0 ? timings[file] : Math.round(bytes * msPerByte)) }));
}

function listFiles(cwd, glob, weightsPath) {
  const sizes = new Map(
    globSync(glob, { cwd })
      .map((f) => f.split(path.sep).join('/'))
      .sort()
      .map((file) => [file, statSync(path.join(cwd, file)).size]),
  );
  const timings = weightsPath && existsSync(weightsPath) ? JSON.parse(readFileSync(weightsPath, 'utf8')) : {};
  return weigh(sizes, timings);
}

function arg(name, argv) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const argv = process.argv.slice(2);
  const cwd = arg('cwd', argv) ?? '.';
  const glob = arg('glob', argv);
  const total = Number(arg('total', argv));
  if (!glob || !total) {
    console.error('usage: shard-tests.mjs --cwd <dir> --glob <pattern> --total <n> (--shard <1..n> | --verify)');
    process.exit(2);
  }
  const weightsPath = arg('weights', argv) ?? new URL('./shard-weights.json', import.meta.url).pathname;
  const entries = listFiles(cwd, glob, weightsPath);
  const shards = partition(entries, total);
  if (argv.includes('--verify')) {
    const problems = verifyCoverage(entries.map((e) => e.file), shards);
    if (problems.length) {
      console.error(`shard coverage FAILED:\n${problems.join('\n')}`);
      process.exit(1);
    }
    console.log(`shard coverage OK: ${entries.length} files in ${total} shards (${shards.map((s) => s.length).join('/')})`);
  } else {
    const n = Number(arg('shard', argv));
    if (!Number.isInteger(n) || n < 1 || n > total) {
      console.error(`--shard must be 1..${total}`);
      process.exit(2);
    }
    if (shards[n - 1].length === 0) {
      console.error(`shard ${n} is empty`);
      process.exit(1);
    }
    console.log(shards[n - 1].join('\n'));
  }
}
