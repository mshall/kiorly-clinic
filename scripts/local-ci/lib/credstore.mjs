// Approved secure local credential store for Local CI: the macOS Keychain, read through the system `security` tool. Secrets are never
// kept in repositories, chat, environment files or the device config. Four SEPARATE identities, one Keychain item each (names are public;
// values are never written anywhere by this code):
//   status   kiorly-local-ci.status.<owner>.<repo>   fine-grained token, ONLY "Commit statuses: write" (+ metadata read) on that one repo
//   merge    kiorly-local-ci.merge.<owner>.<repo>    separate identity, ONLY "Pull requests: write" + "Contents: write" on that one repo
//   read     (deploy key, ssh-agent)                 clone and fetch only; not handled here
//   deploy   (not part of Local CI)                  LIVE and TEST deploy credentials stay outside this tool
// A GitHub App installation is the preferred alternative (see LOCAL_CI_CREDENTIALS_AND_MERGE.md): the App id, installation id and private
// key then live in items kiorly-local-ci.app.<role>.<field>; installation tokens are minted per use (1 hour) and never stored.
import { sh } from './util.mjs';

export const ACCOUNT = 'kci';
export const ROLES = ['status', 'merge'];
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
export function serviceName(role, repo) {
  if (!ROLES.includes(role)) throw new Error(`unknown credential role ${role}`);
  if (!SLUG.test(repo ?? '')) throw new Error('repo must be owner/name');
  return `kiorly-local-ci.${role}.${repo.replace('/', '.')}`;
}
/** Returns the secret string or null (missing, locked, denied). Never throws, never logs. `run` is injectable for tests. */
export function getSecret(role, repo, run = (c, a) => sh(c, a)) {
  let service; try { service = serviceName(role, repo); } catch { return null; }
  const r = run('security', ['find-generic-password', '-a', ACCOUNT, '-s', service, '-w']);
  const v = r.status === 0 ? String(r.stdout).replace(/\r?\n$/, '') : '';
  return v.length > 0 ? v : null;
}
