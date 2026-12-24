# Local CI: optional Shall Control Center integration contract

**Status:** PROPOSAL for the Control Center session to accept or change. Written by the Local CI workstream (W281). Control Center was only read at README level and was not modified. Design of the platform itself: `LOCAL_CI_PLATFORM.md` (this folder).

## Principle
Local CI is **standalone**. It must qualify and gate merges with Control Center absent, stopped or broken. Control Center is an optional **observer and dispatcher**: it may show state and start commands; it never holds credentials, never writes evidence, never decides a merge.

## What Control Center may do (all through files and argv, no shared database)
| Need | Mechanism | Stability |
|---|---|---|
| Show queue and worker health | run `node scripts/local-ci/kci.mjs status` (JSON on stdout: `counts`, last 10 `jobs`, `devices[id,class,revoked]`, `worker{online,at}`) | schema 1, additive only |
| Show a result | read `~/.kiorly-local-ci/evidence/<owner>__<repo>/<head sha>/<CLASS>.json` (evidence schema 1: head, base, mergeTree, class, result, steps, finishedAt, worker class, signature). Read-only. Verify with `kci gate`, never trust the JSON alone | schema 1, additive only |
| Trigger discovery or one job | spawn `kci discover` / `kci work --max-jobs 1` | argv stable |
| Ask "may this PR merge?" | spawn `kci gate --repo R --pr N`; exit 0 = ALLOW, 1 = DENY, 2 = usage or config error; JSON on stdout lists `problems` | stable |
| Device telemetry | optional: read `~/.kiorly-local-ci/worker-heartbeat.json` (`deviceId`, `at`, `pid`) | stable |
| Dispatch a repair prompt after a failed class | Control Center's own scheduler, using the failing class name and the problem codes from `gate`; never the logs (they stay local) | Control Center's concern |

## What Control Center must not do
- Read or copy `~/.kiorly-local-ci/keys/`, hold a signing key, or post a commit status or merge on its own credentials.
- Write the queue database, the evidence folders or `config.json`; or edit a profile to make a gate pass.
- Run a job for a PR from a fork or a non-allow-listed author, or call `kci work` with a different `KCI_HOME` to dodge the device registry.
- Send logs, evidence or findings to any external service.

## Optional later extension (not built)
A local-only event file (`~/.kiorly-local-ci/events.ndjson`, append-only, one line per job state change: `{at, repo, headShort, class, state}`, no logs) so Control Center can follow without polling `status`. Ask the Local CI workstream before depending on it.

## Versioning
`kciVersion` is in every record. Breaking changes to the commands or schemas above bump the major version and are announced in the mailbox before release.
