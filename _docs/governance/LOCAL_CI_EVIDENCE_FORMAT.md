# Local CI sanitized evidence format (schema 1)

**Status:** BUILT and FIXTURE_TESTED (W327, D-AK, 26 Dec 2026). Part of the Local CI Platform: the architecture is in `LOCAL_CI_PLATFORM.md` (one canonical design; this file only specifies the public-safe evidence form).
**Why it exists:** private repositories run no GitHub Actions, so launch-gate probes, commit statuses and reports need an evidence form that can leave the device without leaking anything. The full signed records stay in the device's private store (`~/.kiorly-local-ci/evidence/`); this format is derived from them and is the ONLY form consumers may read.

## 1. What it contains (and never contains)
| Field | Meaning |
|---|---|
| `schema` | always `kiorly.local-ci.evidence/1` |
| `repo`, `kind` | `owner/name`; `branch` (a branch tip, used by launch-gate probes) or `pr` |
| `head` | the exact 40-hex commit that was qualified |
| `base` | only for `kind: pr`: the base commit the merge tree was computed against |
| `tree` | tree id of the qualified state (commit tree for a branch, merge tree for a PR) |
| `profile` `{id, hash}` | the device-side rule set; `hash` changes whenever the profile changes, which invalidates old evidence |
| `result`, `classes[]` | overall and per-class `PASSED` or `FAILED` |
| `checks[]` | `{class, name, result, durationMs}`; result is `PASS`, `FAIL`, `NOT_RUN`, `ERROR`, `TIMEOUT` or `ABORTED` |
| `runner` | `{deviceId, deviceClass, os, arch}`: the enrolled device that ran the checks and signed |
| `tools` | tool versions (node, git, scanners), version strings only |
| `sources[]` | per class, the SHA-256 of the full private record this class came from (binds the public document to the private one without disclosing it) |
| `createdAt`, `expiresAt` | UTC; `createdAt` is the latest check finish time (never the wall clock, so export is reproducible); expiry is at most 7 days later (default 24 hours) |
| `signature` | Ed25519 by the device key over the canonical (sorted-key) JSON of every other field |

Never present: secrets, tokens, logs, source code, file paths, URLs, e-mail addresses, finding details, step commands, environment values. The validator rejects any string that looks like an absolute path, URL, e-mail address, GitHub token, cloud access key, PEM key, chat token, API key or JWT, in any value or key (`NOT_SANITIZED`), and check names are limited to `[A-Za-z0-9 _.+-]`.

## 2. Published artefacts
- Machine schema: `scripts/local-ci/schema/evidence.schema.json` (JSON Schema 2020-12; shape only).
- Reference validator and verifier (zero dependencies): `scripts/local-ci/lib/sanitized.mjs` (`validateShape`, `verifySanitized`, `buildSanitized`). **A schema-valid document is not yet trusted evidence**: only `verifySanitized` (signature, commit binding, freshness, completeness) decides.
- Examples with a throwaway public key (its private half was discarded): `scripts/local-ci/examples/` (`branch-passed.json`, `branch-failed.json`, `pr-passed.json`, `registry.json`).
- CLI: `kci export --repo R --sha S [--ttl-hours N]` writes `<KCI_HOME>/public-evidence/<owner__repo>/<sha>.json` (also done automatically after each qualification job); `kci verify-evidence --file F --repo R --sha S --classes A,B [--tree T]` prints `ALLOW` or `DENY` with reasons and exits 0 or 1.

## 3. Verification rules (fail closed: every doubt is DENY)
| Failure mode | Result |
|---|---|
| Not JSON, wrong schema id, unknown or missing field, wrong type, secret-looking value | DENY `MALFORMED` / `NOT_SANITIZED` |
| No signature, unknown device, revoked device, bad signature (any field edited), signer is not the named runner | DENY `EVIDENCE_UNSIGNED` / `UNKNOWN_DEVICE` / `DEVICE_REVOKED` / `SIGNATURE_INVALID` / `KEY_MISMATCH` |
| Another repo, commit, tree, base, kind or profile hash than the caller expects | DENY `EVIDENCE_WRONG_*` / `PROFILE_CHANGED` |
| Created in the future, past its expiry, older than the caller's freshness limit, absurd expiry | DENY `EVIDENCE_FROM_FUTURE` / `EXPIRED` / `STALE` / `BAD_EXPIRY` |
| A required class or required check is missing, or has no checks | DENY `EVIDENCE_INCOMPLETE` / `EVIDENCE_FAILED` |
| Any check of a required class is not `PASS` (fail, error, timeout, not run, dirty tree) | DENY `EVIDENCE_FAILED` naming the check |
| Result does not match the classes, or a class does not match its checks | DENY `EVIDENCE_INCONSISTENT` (even when a legitimate device signed it) |
| Caller supplies no clock, no expected commit or no required classes | DENY `NO_CLOCK` / `NO_EXPECTATION` / `NO_REQUIRED_CLASSES` |
`verifySanitized` is pure (inputs: document, registry, `now`, expectation): the same inputs always give the same verdict, and exporting the same private records twice gives byte-identical documents.

## 4. Trust model and honest limits
- Trust anchor: the device registry (`devices.json`, public keys, revocation flag). A verifier needs the registry of the device that signed; copying a public key into another registry is a manual operator step.
- A process of the same OS user can read the device's private key file (mode 0600, same user), so the signature proves "an enrolled device produced this", not "no one on that device forged it". This is the known same-user key readability risk listed in `LOCAL_CI_CREDENTIALS_AND_MERGE.md`; the mitigation roadmap there (Keychain, dedicated worker user) applies.
- Evidence is local: a machine without the store reads no evidence, which is DENY (never a fallback to Actions or to a hand-set status).

## 5. Consumers
- Launch-gate probe type `localCi` (`launch-gates/tools/collect-facts.mjs`): see `launch-gates/gate-probes.json`; gate statuses stay computed from this evidence and are never set by hand.
- Commit status publisher (`kci report`, `LOCAL_CI_CREDENTIALS_AND_MERGE.md`): posts only `state`, a fixed context and a fixed description for the exact tested commit.
