#!/usr/bin/env node
// Static audit of every GitHub Actions workflow that can change a deployed environment or publish an artifact.
// Source: the default branch of each repo via `gh api` (read-only), or --dir <root> with <root>/<repo>/*.yml (tests).
// Reports triggers, whether the job reaches credentials/deploy primitives, and whether the launch guard runs.
// Exit 1 if any deploy-capable workflow has no guard step or has a push/tag/schedule trigger that is not allow-listed.
//   node audit-deploy-paths.mjs [--repos a,b,c] [--dir root] [--json]
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_REPOS = ['kiorly-clinic', 'kiorly-marketplace', 'kiorly-workspace', 'kiorly-pharmacy', 'kiorly-lab', 'kiorly-dental', 'kiorly-radiology', 'kiorly-account', 'kiorly-migration-hub', 'kiorly-contracts', 'kiorly-business-mobile', 'kiorly-provider-services', 'kiorly-provider-sites'];
// primitives that change a deployed environment or publish an artifact
const DEPLOY_PRIMITIVES = [/aws-actions\/configure-aws-credentials/, /npm publish/, /docker\/build-push-action/, /\btofu apply\b/, /\bterraform apply\b/, /\bcdk deploy\b/, /\baws ssm send-command\b/, /\baws s3 (sync|cp)\b/, /gha-kx-test-release\.sh/, /(bash|sh)\s+scripts\/(cicd-deploy|deploy-aws)\.sh/];
const READ_ONLY_HINT = /tofu plan|READ-ONLY|read-only/i;
const GUARD = /launch-guard\.mjs/;

export function triggersOf(yaml) {
  const m = /^on:\s*\n((?:[ \t]+.*\n|\s*#.*\n|\s*\n)*)/m.exec(yaml + '\n');
  const block = m ? m[1] : '';
  const keys = [...block.matchAll(/^ {2}([a-z_]+):/gm)].map((x) => x[1]);
  const inline = /^on:\s*\[(.*)\]/m.exec(yaml)?.[1]?.split(',').map((s) => s.trim()) ?? [];
  const live = [...new Set([...keys, ...inline])].filter((k) => !new RegExp(`^\\s*#.*\\b${k}\\b`).test(block));
  return live;
}
export function analyse(repo, file, rawYaml) {
  const yaml = rawYaml.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n'); // comments never count as steps
  const triggers = triggersOf(yaml);
  // an image build that never pushes and never reaches credentials (every `push:` is the literal false) is CI, not a deploy
  const pushes = [...yaml.matchAll(/^[ \t]*push:[ \t]+(\S.*)$/gm)].map((m) => m[1].trim());
  const buildOnly = pushes.length > 0 && pushes.every((v) => v === 'false') && !/configure-aws-credentials|aws-actions\/amazon-ecr-login|docker\/login-action/.test(yaml);
  const primitives = DEPLOY_PRIMITIVES.filter((re) => !(buildOnly && re.source.includes('build-push-action')) && re.test(yaml)).map((re) => re.source);
  const guarded = GUARD.test(yaml);
  const readOnly = primitives.length > 0 && !/npm publish|tofu apply|cdk deploy|ssm send-command|s3 (sync|cp)|build-push|gha-kx-test-release|cicd-deploy|deploy-aws/.test(primitives.join(' ')) && READ_ONLY_HINT.test(yaml);
  const deployCapable = primitives.length > 0 && !readOnly;
  const auto = triggers.filter((t) => ['push', 'schedule', 'workflow_run', 'release', 'create'].includes(t));
  const problems = [];
  if (deployCapable && !guarded) problems.push('deploy-capable workflow without launch guard step');
  // a routine-LIVE release (guard target "live:*" or the LIVE evidence builder) is never automatic, even if the file also mentions kx-test (TEST evidence inputs)
  const liveClass = /--target\s+["']?(\$\{\{[^}]*\}\}|live:)|live-evidence\.mjs/.test(yaml);
  if (deployCapable && auto.length && (!/kx-test/.test(yaml) || liveClass)) problems.push(`automatic trigger(s) ${auto.join(',')} on a non-TEST deploy workflow`);
  return { repo, file, triggers, deployCapable, readOnly, guarded, primitives, problems };
}
function ghJson(args) { const r = spawnSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return r.status === 0 ? r.stdout : null; }
function fromGh(repo) {
  const names = ghJson([`repos/mshall/${repo}/contents/.github/workflows`, '--jq', '.[].name']);
  if (names === null) return [];
  return names.split('\n').filter(Boolean).map((n) => [n, Buffer.from(ghJson([`repos/mshall/${repo}/contents/.github/workflows/${n}`, '--jq', '.content']) ?? '', 'base64').toString('utf8')]);
}
export function run({ repos = DEFAULT_REPOS, dir } = {}) {
  const results = [];
  for (const repo of repos) {
    const files = dir ? (existsSync(join(dir, repo)) ? readdirSync(join(dir, repo)).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, readFileSync(join(dir, repo, f), 'utf8')]) : []) : fromGh(repo);
    for (const [f, y] of files) results.push(analyse(repo, f, y));
  }
  return results;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), arg = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : undefined; };
  const results = run({ repos: arg('--repos')?.split(','), dir: arg('--dir') });
  const bad = results.filter((r) => r.problems.length);
  if (a.includes('--json')) console.log(JSON.stringify({ workflows: results.length, deployCapable: results.filter((r) => r.deployCapable).length, problems: bad.length, results }, null, 2));
  else {
    for (const r of results.filter((x) => x.deployCapable || x.problems.length)) console.log(`${r.problems.length ? 'RISK' : 'ok  '} ${r.repo}/${r.file} triggers=[${r.triggers}] guard=${r.guarded}${r.problems.length ? ` :: ${r.problems.join('; ')}` : ''}`);
    console.log(`workflows=${results.length} deployCapable=${results.filter((r) => r.deployCapable).length} unguarded_or_risky=${bad.length}`);
  }
  process.exit(results.length === 0 || bad.length ? 1 : 0);
}
