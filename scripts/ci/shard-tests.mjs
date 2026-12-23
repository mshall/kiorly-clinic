#!/usr/bin/env node
// Deterministic test-file partition for the sharded `CI test` workflow (AH-V1c #1).
//   node scripts/ci/shard-tests.mjs --cwd apps/api --glob "src/**/*.integration.test.ts" --shard 2 --total 4   -> files of shard 2/4, one per line
//   node scripts/ci/shard-tests.mjs --cwd apps/api --glob "..." --total 4 --verify                              -> proves every file is in exactly one shard
// Balance: longest-processing-time greedy on file size (a stable proxy for runtime, no checked-in timing file to rot).
// Same inputs always give the same partition, so every shard job computes the same plan independently.
import { globSync, statSync } from 'node:fs';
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

function listFiles(cwd, glob) {
  return globSync(glob, { cwd })
    .map((f) => f.split(path.sep).join('/'))
    .sort()
    .map((file) => ({ file, weight: Math.max(1, statSync(path.join(cwd, file)).size) }));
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
  const entries = listFiles(cwd, glob);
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
