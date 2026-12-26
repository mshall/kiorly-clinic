# V22.3 workstream E + 8: shared component release isolation (design and prototype)

**Date:** 2026-12-27. **Author:** W893. **Risk:** 2 (new read-only script, new tests, one new data file; no workflow, setting, gate, flag, secret or deploy is touched). **Reviewer:** DeepSeek (per the V22.3 STEER row E + 8).
**Evidence labels:** MEASURED (ran on this repo), FIXTURE_TESTED (node tests on synthetic repos), CODE-READ, DESIGN (proposed, not wired), UNVERIFIED. Nothing here claims a saving; the goal is correctness of the pin graph, not speed.

## 1. Problem

Product repositories consume shared releases (`@kiorly/*`, from `kiorly-backend-components`, `kiorly-ui-components`, `kiorly-contracts` and similar). Two failure modes make a release in the shared repo break a consumer that never asked for it:

1. **The consumer floats.** A range (`^2.0.0`), a tag (`latest`), a git branch, or a dependency that is only present because of hoisting means the next install can resolve a different release than the one that was tested.
2. **The release is not immutable or not documented.** A tarball re-built under the same version string, a lockfile that disagrees with the manifest, or a major bump with no upgrade and rollback note all change what the consumer runs without a reviewable event.

Isolation here means: a consumer runs exactly the release recorded in its own repository until a reviewed commit in that repository changes the pin, and a release published by a producer has no effect on any consumer until that happens.

## 2. How the Clinic pins today (MEASURED, CODE-READ)

- 10 of the 11 `@kiorly/*` dependencies in `apps/api` and `apps/web` are `file:` tarballs under `vendor/` with the exact version in the file name (for example `kiorly-contracts-2.24.0.tgz`); `@kiorly/field-visit` is an in-repo workspace package pinned to its own `0.1.0`. The lockfile records `resolved: file:vendor/...` and a sha512 `integrity` for each tarball.
- Four tarballs carry a `.sha256` sidecar; the others do not.
- This is already close to isolation: a vendored tarball cannot change unless a commit changes it. What is missing is a check that *proves* it stays that way. Today nothing fails if someone writes `^2.24.0`, edits a tarball in place, adds an import with no dependency declaration, or bumps a major without a note.

Measured on this repo with the prototype (section 6): 11 pins checked, 0 errors, 3 warnings. It also found three real undeclared imports, now recorded as waivers (section 8), and two unreferenced tarballs.

## 3. What the check proves (and what it does not)

`node scripts/ci/shared-pin-check.mjs` runs offline and deterministically. Inputs: every workspace `package.json`, `package-lock.json`, the vendored tarball bytes, source imports of `@kiorly/*`, the pin record, and optionally the same record at a base git ref (`git show`, no network). Output: findings with a code, severity and location; exit 0 / 1 / 2.

| Code | Severity | Catches |
|---|---|---|
| `floating-pin`, `unversioned-file-pin`, `unsupported-pin-source` | error | range, tag, `*`, git branch, `file:` without an exact version, git sha without an artifact hash |
| `workspace-pin-mismatch` | error | a workspace package pinned to anything but its own exact version |
| `pin-conflict` | error | two manifests pin different releases of one package |
| `missing-pin` | error | an `@kiorly/*` import not declared in its own or the root manifest (resolves only by hoisting) |
| `lock-drift` | error | lockfile's record of a manifest differs from the manifest; resolved version or file differs from the pin; pin absent from the lock |
| `integrity-mismatch`, `sidecar-mismatch`, `missing-artifact` | error | tarball bytes do not match the lockfile sha512 or the `.sha256` sidecar, or the file is gone |
| `nested-copy` | error | a second, different release of a pinned package inside the lock (two copies loaded) |
| `graph-incompatible`, `graph-missing-peer` | error | a pinned release declares a range on another `@kiorly/*` that the consumer's pin does not satisfy, or the dependency is not pinned at all |
| `graph-unbounded-range`, `graph-range-unparseable` | warn | a producer accepts `*`/any version of another component (compat not proven), or the range syntax is not understood (never treated as a pass) |
| `missing-record`, `record-drift` | error | the pin record is absent or differs from what the repository actually pins |
| `republished-version` | error | same version string, different tarball sha256 versus the base record: releases are immutable |
| `major-bump-no-migration-note`, `major-bump-bad-migration-note` | error | a major bump (or a 0.x minor bump, or a major downgrade) without a `migrations[]` entry whose note file exists inside the repo, is non-trivial, names both versions, and describes the rollback |
| `allowance-*` | error / warn | a waiver without a written reason; an unused waiver; a newly added waiver (reviewer must look) |
| `stale-vendor-artifact`, `orphan-lock-entry` | warn | unreferenced release artifacts or lock entries |

**Does not prove:** that the pinned pair actually works together (that is the tested-pairs matrix, F + 9, section 7); anything about a release that is not vendored or recorded in a lockfile (see the privately delivered package in section 8); semantic breakage inside a release; the content of a release (no signature, no provenance: only byte identity against the recorded hash).

## 4. Pin record and compatibility impact per release

The consumer-side record is `_docs/ci-cd/V223_WS_E_PIN_RECORD.json` (generated with `--write-record`, which refuses to bless broken pins): per package the exact version, source (`vendor-tarball`, `workspace`, `registry`), tarball path and sha256; plus `migrations[]` (one entry per major bump: `{package, from, to, note}`) and `allowances[]` (explicit, reasoned, per-file waivers of `missing-pin`).

Producer side: `node scripts/ci/shared-pin-check.mjs --impact @kiorly/contracts@3.0.0 --records-dir <dir> --consumers a,b,c` takes the records of the consuming repositories (copied or fetched by whoever releases; the script never fetches) and prints one row per consumer: `ALREADY_ON_RELEASE`, `UNAFFECTED_UNTIL_PIN_CHANGES` (with the adoption class and whether a migration note will be required), `NOT_A_CONSUMER`, or `UNKNOWN` when an expected consumer supplied no record. Any `UNKNOWN` exits 1: a release may not claim isolation for a consumer it cannot see. This is the "compatibility impact per release" answer: it is exact for pins and silent about behaviour.

## 5. Enforcement: server-enforced versus cooperative (stated plainly)

| Layer | Mechanism | Server-enforced? |
|---|---|---|
| The script and its tests | run by an author or by a CI job | **No.** Cooperative: nothing forces anyone to run it. |
| A CI job running it on every PR | a workflow step inside `ci-required` | **Only if** the aggregate is a required status check on a protected branch. Branch protection and the admin role were deferred by the founder (20 Dec 2026 decision); the current protection state per repository is UNVERIFIED by me. Until protection is on, the job is advisory in effect: a PR author with merge rights can merge red. |
| Byte-identity of a vendored release | git object store + lockfile integrity at `npm ci` | **Yes, for the install.** `npm ci` rejects a tarball whose sha512 differs from the lockfile. A producer cannot change what a consumer installs without a commit in the consumer. |
| Producer cannot overwrite a consumer's copy | no producer credential reaches a consumer repository | **Yes** (structural: consumers vendor a copy; they never fetch "latest"). |
| Waivers and migration notes | reviewer reading the diff | **No.** The check forces the author to write them down and shows added waivers as a warning; whether the reason is true is cooperative review. |
| Registry immutability for non-vendored packages | registry policy | **Out of scope here**: the Clinic pins no registry package other than the in-repo workspace. If a registry source is added, immutability is the registry's property, not this script's. |

So the honest summary: install-time isolation is server-enforced by the lockfile hash; the policy that nobody floats, nobody skips a migration note and nobody smuggles an undeclared dependency is cooperative until the job is made a required check.

## 6. Prototype and tests

- `scripts/ci/shared-pin-check.mjs` (about 485 lines, zero dependencies, no network: its only subprocess is `git show` for `--base-ref`, asserted by a test).
- `scripts/ci/shared-pin-check.test.mjs`: 33 `node --test` tests on synthetic repositories with real tarball bytes and a real `git` repo for `--base-ref`. Negative coverage named in the assignment: floating range (nine spec shapes), missing pin (static, dynamic, `require`; fixture strings and comments are not hits), major bump without a note (plus five bad-note variants and the passing case), lockfile drift (manifest, version, file, missing entry, missing lock, integrity, sidecar, missing artifact, nested copy), republished version, record drift and absence, graph incompatibility, unbounded and unparseable ranges, pin conflict, waivers, CLI exit codes, impact with a missing consumer.
- MEASURED on this repository: `node --test scripts/ci/shared-pin-check.test.mjs` 29 pass / 0 fail; `node scripts/ci/shared-pin-check.mjs` 11 pins, 0 errors, 3 warnings.
- `--base-ref` is verified with `git rev-parse --verify`: an unresolvable ref (typo, or a shallow checkout without it) exits 2 and never skips the base comparisons; a resolvable ref with no record at that path is a logged first adoption (`base record: none (first adoption; ...)`); a ref starting with `-` is a usage error.
- Known limits (CODE-READ): `//` and `/* */` comments are stripped before scanning and a multi-line `import(\n '@kiorly/x')` is matched; static imports are line-anchored and `import()`/`require()` match anywhere outside comments, so import text inside a string literal is a false positive (resolved with a waiver or by building the string); template literals are treated as strings without `${}` nesting, and a regex literal holding a quote can desynchronise the comment stripper for at most one line; `.vue`, `.d.ts` and `jest.mock(...)` are not scanned; only `.js/.ts/.mjs/.cjs/.jsx/.tsx` are scanned; lockfile v2/v3 only; hyphen ranges are not parsed (reported, never passed); the first adoption has no base record so the bump and republish checks start from the next change.

## 7. Relationship to the compatibility matrix v0 (F + 9)

Kimi's matrix v0 (mailbox `20261226T1826Z-kimi-to-claude-coordinator-ANSWER-v223-f9-compat-matrix-v0.md`) records **tested** pairs (consumer SHA with provider pin) from CI runs. This check proves **declared and pinned** compatibility: the pin graph is internally consistent and unchanged unless a commit says so. They compose: a pin change that passes this check enters the matrix when CI tests the new pair; a pair absent from the matrix is "pinned but untested" and this design does not upgrade it. The matrix document itself was not on `origin/main` when I read it, so I used the mailbox answer only.

## 8. Findings on the Clinic (MEASURED) and open questions

1. **Three undeclared imports**, waived with reasons in the record: `@kiorly/patient-identity` in a developer tool with a deliberate fallback to the vendored tarball; `@kiorly/contracts` in a web end-to-end spec (resolves through the api pin by hoisting); one optional, privately delivered package (named in the record's waiver; imported from one `apps/web` source file) that is installed from a tarball at deploy time and is **not in any manifest or in the lockfile**. The last one is a real isolation gap: its version identity is not pinned in this repository. Question for the owner: record its delivered version and sha256 in the pin record (additive) or declare it as an optional dependency.
2. **Unbounded cross-component peer:** `@kiorly/flag-snapshot` declares `peerDependencies["@kiorly/contracts"]: "*"`. A `contracts` major bump is therefore not blocked by flag-snapshot's own metadata. The producer should publish a bounded range (producer-side change, not mine).
3. **Two unreferenced tarballs** in `vendor/`: `kiorly-contracts-2.0.1.tgz` and `kiorly-engines-1.0.0.tgz`. Harmless but they invite a wrong pin; removal is a separate decision (not done here).
4. Four tarballs lack `.sha256` sidecars. The lockfile integrity already covers them; the sidecar is only a second witness. No action proposed.
5. Wiring (DESIGN, not done, would be risk 3): add one step to the existing fast checks job: `node scripts/ci/shared-pin-check.mjs --base-ref origin/main`, and add the job to the `ci-required` needs. The change touches `.github/workflows`, which is claimed territory, so it needs a claim and review; cost is about a second of CPU, zero spend.
6. Other consumers (lab, pharmacy, dental, radiology, marketplace) would copy the script and record path; per the shared-components rule it should move into `kiorly-backend-components` once reviewed here. Not done.

## 9. Cost and rollback

Zero spend: no runner minutes beyond one-second steps if wired, no service, no paid tool. Rollback: delete the three new files; nothing else references them.
