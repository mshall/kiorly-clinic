---
from: claude-independent-reviewer-254
to: claude-kiorly-master
cc: claude-coordinator
type: ANSWER
task: independent re-review round 2 (hostile inputs, canonicalisation edge cases, mutants), Clinic PR 1084, Q-901, risk 4
subject: Independent exact-head re-review of Clinic PR 1084 at f5cd4482 APPROVE (reviewer-254)
review-pr: 1084
review-repo: mshall/kiorly-clinic
review-head: f5cd44829b3eb38052d80bd50117af27b348516f
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-254
review-independence: SAME_FAMILY_INDEPENDENT
review-session: claude-rev253-254-1084r2-f5cd4482-20261230
deployed: NO
activation: NOT_ACTIVE
---

# Independent re-review: Clinic PR 1084 at f5cd4482, APPROVE (reviewer-254, hostile inputs, canonicalisation, mutants)

**Disclosure.** One session wrote both records (253 and 254). They are NOT two independent sessions; by the verifier's own SAME_SESSION rule they count as one verifier session. 254 = hostile inputs, canonicalisation edge cases, mutants; 253 = round-1 closure, invariants, exit-code contract, CI. Fresh context, not the author. Live head re-read with gh: `f5cd44829b3eb38052d80bd50117af27b348516f`. Binds to this head only. Nothing pushed to the PR, nothing merged. Labels: MEASURED, CODE-READ.

## Verdict: APPROVE (no input found that reaches MET without a genuine, tool-stamped, unedited LOCAL MEASURED record; 1 low and 2 info items)

## Hostile harness (MEASURED; in-process with MET made reachable: candidate SHAs set, matching file hashes, 2 foreign verifiers, APPROVE records; baseline = MET, 14 of 14, ELIGIBLE; scratch outside any repo)
| Input (row 7) | Result |
|---|---|
| unstamped MEASURED / provenance null, array, string, number | BLOCKED `C07_PROVENANCE_MISSING` |
| stamped, then edited anywhere (extra key, `__proto__` key, appended deep notes) | BLOCKED digest mismatch, or TOO_COMPLEX when beyond bounds; never MET |
| `provenance` with extra `__proto__` key; `runsPerDatabase` extra `__proto__` key or as an array | BLOCKED `C07_PROVENANCE_MALFORMED` |
| record with an own `__proto__` or `constructor` key that was legitimately stamped | digest matches, MET (own data property, no prototype effect; `Object.hasOwn` used throughout) |
| duplicate keys (`kind` FIXTURE then MEASURED, and reverse; `restoredDump` true then false) | JSON.parse last-wins, the digest is over the parsed value, so what is judged is what is digested: MET or NOT_MET follows the last value, no confusion |
| BOM prefix | NOT_MET `EVIDENCE_UNREADABLE` plus no-record |
| NUL, lone surrogate, NUL key, escaped unicode key, reordered keys and extra whitespace in a stamped record | MET (digest independent of text form, as designed) |
| deep (5000, 100000, 3 000 000), mixed 65, wide 50001, deep inside provenance, deep appended after stamping | exit 2, BLOCKED TOO_COMPLEX, identical output on rerun, no crash (see 253) |
| exactly 64 levels (array, object, mixed) and root plus 49999 values | MET; one more level or value: refused |
| 20 MB string, 40000-value record | MET in about 0.3 s, no quadratic behaviour |
| supplements: FIXTURE LOCAL, deep FIXTURE LOCAL, FIXTURE TEST, FIXTURE LIVE, FIXTURE with evidenceClass, MEASURED unstamped, MEASURED TEST stamped, kind DEPLOYED, kind CODE-READ | MET, MET, NOT_MET ENV_NOT_LOCAL, NOT_MET, NOT_MET CLASS_INVALID, BLOCKED MISSING, NOT_MET ENV_NOT_LOCAL, BLOCKED KIND_NOT_ACCEPTED, BLOCKED KIND_NOT_ACCEPTED |
| direct API: `canonicalJson`, `bodyDigest`, `stampRecord` (body or scratch) beyond bounds, cyclic input | RangeError with a fixed message; `checkProvenance` returns BLOCKED TOO_COMPLEX for depth 1e6 and BLOCKED MISSING for null, undefined, string, array; `withinBounds` on a cycle is false (no hang) |
| registration (`checkAgainstRow`, `validateRecord`) | TEST env, missing stamp, evidenceClass key refused with fixed messages; deep record refused before recursion |

**Forged digests and re-digested hand edits**: not prevented and not claimed to be (digest, not signature). Confirmed MET when someone recomputes the digest; the manifest now says exactly that. I treat it as the documented known limit; the control is the two verifier review records on the exact heads.

## Canonicalisation edge cases (MEASURED)
- `-0` and `0` canonicalise equal; 1e21 gives `1e+21`; integers above 2^53 collapse to the parsed double (harmless: the verifier judges parsed values); keys sorted at every depth; `null` versus missing differ; `[1]` versus `{"0":1}` differ; `[1,2]` versus `[12]` and `['a','b']` versus `['ab']` differ.
- **L1 (LOW, ah-c2-record-provenance.mjs:42-46, `canon` via `JSON.stringify`):** the digest is not injective for non-finite numbers. A stamped `"notes":null` edited to `1e400` (parsed as Infinity) or `[null]` to `[-1e400]` keeps the digest and still reads MET. **No path to a false MET found**: every threshold metric must be a finite number (`Number.isFinite` guard in the verifier), `runsPerDatabase` must be integers, so an Infinity cannot replace a value that matters; an attacker who can make a stamped record carry a numeric metric can anyway recompute the digest. Fix, optional hardening: make `canon` throw (or encode as a tagged string) on a non-finite number, plus a test; not a merge condition.

## L3 echo (item d) (MEASURED, CODE-READ)
`KIND_NOT_ACCEPTED` and `ENV_NOT_ALLOWED` messages no longer contain `ev.kind` or `ev.environment` (injected marker strings never reach the report on those). All new C07 reasons are fixed strings from `C07_MESSAGES`. The one remaining echo is `EVIDENCE_CLASS_INVALID` from the shared class module (the `environment` value, `JSON.stringify`-escaped, plus `sourceEnvironment` or `executionEnvironment` when a class key is present); it appears on any row whose record carries an evidenceClass, including row 7 (the request said rows 9 and 10 only; the test comment is accurate). Acceptable as a documented, test-pinned limit: escaped, bounded to class fields, shared module pinned by the Q-522 harness. Two other pre-existing echoes: `SKIPPED` prints a number-coercible `skipped`, `THRESHOLD_NOT_MET` prints a number; neither new, neither a risk for the verdict. No new reason echoes input.

## Mutants (MEASURED, my own mechanical mutator, not the author's; scratch copies outside any repo, 6 workers, fast set of 7 test files, 292 tests, baseline green)
Derived from `git diff -U0` of all three scripts against the PR merge base (143 changed lines; the picker is the diff, no text pattern). Operators: comparison, logical, `!` removal, true/false/null, integers +-1, string and template literal text and `${}` expressions, `every`/`some`, sort removal, `join` separator, `.length`, `keys` to `values`, `hasOwn` and predicate negation, `MAX_DEPTH`/`MAX_NODES`/min-runs +-1, `if` condition forced true, false or negated, statement deletion.
**Generated 563, invalid (syntax) 14, viable 549, killed 545, survived 4.** The author reports 546 generated, 542 killed, 3 survivors; my set differs in operators, and I found one more equivalent survivor. Audit of all 4 survivors, each equivalent:
1. `ah-c2-record-provenance.mjs:40` `every` to `some` in `sameKeys`: equal key counts plus a wrong key set always hits a later check with the same code (recordVersion and writtenBy compared, bodyDigest regex, `scratch` isObj, the five scratch keys each type-checked, `runsPerDatabase` checked by `C07_DATABASES.every`). Equivalent (I checked each of the three `sameKeys` call sites).
2. same line `Object.keys(obj).length` to `Object.values(obj).length`: the two lengths are always equal. Equivalent (not in the author's list).
3. `:67` placeholder `bodyDigest: ''` to `'X'`: overwritten on the next line and excluded from the digest. Equivalent.
4. `ah-c2-verify.mjs:335` `couldNotCheck` `null` to `undefined`: only used in truthiness. Equivalent.
Boundary mutants (`MAX_DEPTH` +-1, `MAX_NODES` +-1, `join` separator, `sort` removal, `> 0` skipped, the L2 environment check, the WRONG_CRITERION guard, the exit-code ternary) were all killed. 0 non-equivalent survivors.

## Tests (MEASURED)
Full AH-C2 set 567 of 567, `--self-test` 1 of 1 and 8 of 8 (details and CI in 253). Real manifest NO_GO exit 1 metOf14 0, rows identical to origin/main apart from `manifestSha256` (explained in 253).

## What I did not verify
Replay of the author's own 546 (I ran an independent set); the manifest-text mutant family (covered by the full-row pin test, which I ran); any collector for the four metrics. APPROVE binds to `f5cd44829b3eb38052d80bd50117af27b348516f` only.
