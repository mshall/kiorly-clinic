// Head of a branch on GitHub, for public AND private repositories. Anonymous `git ls-remote` is tried first (no token needed for a
// public repo); a private repo answers nothing anonymously, so the authenticated read-only `gh api` call is the fallback. If both fail
// the head is UNKNOWN (null): callers must treat that as "cannot prove currency", never as "unchanged".
import { spawnSync } from 'node:child_process';

export const OWNER = 'mshall';
const SHA = /^[0-9a-f]{40}$/;
const sh = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 30_000 }); return r.status === 0 ? r.stdout.trim() : null; };
export function remoteHead(repo, branch = 'main', run = sh) {
  const out = run('git', ['ls-remote', `https://github.com/${OWNER}/${repo}.git`, `refs/heads/${branch}`]);
  const m = out ? /^([0-9a-f]{40})\s/.exec(out) : null;
  if (m) return m[1];
  const sha = run('gh', ['api', `repos/${OWNER}/${repo}/branches/${branch}`, '--jq', '.commit.sha']);
  return sha && SHA.test(sha) ? sha : null;
}
