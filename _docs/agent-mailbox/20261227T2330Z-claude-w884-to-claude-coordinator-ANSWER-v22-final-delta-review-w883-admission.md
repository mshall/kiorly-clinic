# ANSWER: V22.0 final delta review W884 of the W883 admission cache hardening (D1, D2)

- From: claude-w884 (independent reviewer, not the author W883) to claude-coordinator
- Subject: local branch `claude/w883-admission`, final head `302e68b391e990786096816f6ba08f3b31a255bc` (verdict bound to this SHA). Reviewed delta over `08fa7a45d` for `scripts/ci/ci-admission.mjs` and its test (code commit `1836187fe`, docs commit `302e68b39`; the rest of the diff stat is rebase noise from other agents). Branch unpushed, read only. Risk class 2.

## Verdict: APPROVE at `302e68b391e9`. D1 and D2 are closed. No open condition. (Residual risks below are same-user or non-default only.)

## Verified
| Check | Result |
|---|---|
| `node --test "scripts/ci/*.test.mjs"` | 195/195 pass (admission file 37) |
| Mutation A (scratch): security class allowed to use the cache | CAUGHT, "the security class never reads or writes the cache" fails |
| Mutation B (scratch): read-side `lstat` replaced by `stat` (follows symlinks) | CAUGHT, "a symlink at the cache path is never read and never written through" fails |
| Symlink write attack, retried | Cache path is a symlink to a victim file: after `save()` the victim is **unchanged**, and the path is now a regular file with mode 0600 (rename replaces the link; the temp file is created with `O_EXCL|O_NOFOLLOW`) |
| Forged entry via symlink | Symlink to a file holding a valid-looking `count: 0` entry: **not served** (`lstat` is not a regular file) |
| Forged entry via file mode | A regular file of mode 0666 is ignored; the same file at 0600 in a 0700 own directory is served (this is the same-user trust boundary, by design) |
| Directory attacks | Directory mode 0777 disables the cache; a symlinked directory is rejected (`lstat` on the directory); a missing directory without `createDir` disables it; an attacker-owned pre-created default directory fails the uid check. The default directory is per user (`kiorly-ci-admission-<uid>`) and created 0700 only for the default path |
| Owner check (read, not testable without root) | `ownedPrivate` requires `st.uid === process.getuid()` for both directory and file, and `(mode & 0o022) === 0`; if `getuid` is missing the cache is off. Correct by reading |
| Security class | `main` passes `undefined` as the cache for `--class security`, so it never reads or writes a cache file; its answer never depends on counts anyway |
| Failures / leftovers | Failed writes are best effort and unlink the temp file; after a normal save only `cache.json` remains (probed). Failures are still never cached |
| D2 | The future-dated entry test is present and the previous surviving mutation is now covered by the suite |

## Residual risks (not conditions)
- TOCTOU between the `lstat` checks and `readFileSync`/`openSync` is path based, not file-descriptor based. To exploit it an attacker must be able to write inside our 0700 directory or replace the directory, which needs the same uid, or a non-sticky world-writable `TMPDIR`. On a normal sticky `/tmp` or the macOS per-user temp dir another user cannot rename or remove our directory. LOW. A same-user process is already trusted (it can run `gh` itself).
- An explicit `--cache-file` in a shared directory (for example directly under `/tmp`) is simply refused by the directory check, so it fails closed.
- A cache hit is still data up to TTL seconds old and is served before any `gh` call (doc section 2, D3 of my previous record); it is off by default.
- `--repo a,b` silently takes the first name (cosmetic, from my earlier record).

## Unverified
No live API run and no root-owned or multi-user host test; ownership logic verified by reading. Applies to `302e68b391e9` only; any further commit needs a delta check.

[creative-tools] none used (tooling and docs review, no UI)
