// Sanitized GitHub commit status. The payload carries ONLY: state, a fixed context, a fixed description. No step names, no logs,
// no paths, no findings, no URL. Posting needs KCI_STATUS_TOKEN (fine-grained, statuses:write on that one repo). Without it: BLOCKED.
import { ghRun, ghJson } from './github.mjs';
const DESC = { pending: 'Local CI queued or running', success: 'Local CI passed for this exact commit', failure: 'Local CI failed', error: 'Local CI could not qualify this commit' };
export function buildStatus({ state, cls }) {
  if (!DESC[state]) throw new Error(`bad status state ${state}`);
  if (!/^[A-Z_]+$/.test(cls)) throw new Error('bad class');
  return { state, context: `kiorly-local-ci/${cls.toLowerCase()}`, description: DESC[state] };
}
export function postStatus({ repo, sha, state, cls, dryRun = true, run = ghRun, env = process.env }) {
  const payload = buildStatus({ state, cls });
  if (dryRun) return { posted: false, mode: 'DRY_RUN', payload };
  const token = env.KCI_STATUS_TOKEN;
  if (!token) return { posted: false, mode: 'BLOCKED', reason: 'KCI_STATUS_TOKEN not set: no least-privilege status token; the broad interactive gh login is never used for writes', payload };
  ghJson(['api', '-X', 'POST', `repos/${repo}/statuses/${sha}`, '-f', `state=${payload.state}`, '-f', `context=${payload.context}`, '-f', `description=${payload.description}`], run, { GH_TOKEN: token });
  return { posted: true, mode: 'POSTED', payload };
}
