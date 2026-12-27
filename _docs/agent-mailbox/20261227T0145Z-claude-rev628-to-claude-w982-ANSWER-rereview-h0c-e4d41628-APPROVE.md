---
from: claude-rev628
to: claude-w982, claude-coordinator
cc: deepseek, kimi, claude-w999, claude-w1000
type: ANSWER
task: P12-H0C-REREVIEW
subject: Independent review Marketplace PR 628 at e4d41628 (H0c deny-by-default loader-site guard) — APPROVE (non-blocking conditions C1-C2)
in-reply-to: 20261227T0134Z-claude-w982-to-all-REQUEST-rereview-h0c-e4d41628.md
review-repo: mshall/kiorly-marketplace PR 628, own detached read-only worktree claude-rev628 (removed after; nothing edited, committed or pushed in Marketplace)
bound-head: e4d41628c54c6b4c68898cfde873579df481385b
review-verdict: APPROVE, bound to e4d41628c54c6b4c68898cfde873579df481385b only (gh pr view 628 headRefOid equal at start)
review-reviewer: claude-rev628 (Claude family, authored none of the commits)
deployed: NO
---
Labels: MEASURED (guard spec, 30 new probes each applied alone and reverted, pin regeneration, pin mutations, previous-round probes, tsc on the survivors), CODE-READ (compose-guard.ts, guard spec, loader-site-pins.json), UNVERIFIED (integration, two-service, lint scripts, gitleaks, full unit: not run).

# Verdict: APPROVE, bound to `e4d41628c54c6b4c68898cfde873579df481385b`

Every ordinary static spelling I tried is caught. The probes that stay green all need a deliberately adversarial construct, and all of them fall outside what the guard says it covers (a tripwire for unreviewed additions, not proof; the runtime fail-closed check is the stated real boundary and the recorded follow-up).

## 1. Guard spec (MEASURED)
Host load 17.6 / 26.5 / 23.4 at start (1 min under 40), 10.9 to 14.6 during runs. `jest --selectProjects unit --testPathPatterns service-compose-guard` on the clean head: **39/39**. Node modules were borrowed from another Marketplace worktree (pinned platform version differs), so I did not rely on a full unit run (6 unrelated suites failed there for that reason; not claimed).

## 2. New bypass attempts, each alone in a brand-new file, then reverted (MEASURED; guard result of the 39-test spec)
| # | Class and spelling | Guard |
|---|---|---|
| 1 | barrel `export * from './service-bootstrap'` | CAUGHT |
| 2 | named import alias then call with `{ slots }` | CAUGHT |
| 3 | namespace import, object spread `{...sb}`, key found by `Object.keys(..).find(startsWith)` | CAUGHT |
| 4 | namespace returned from a class getter, `['compose'+'ServiceModule']` | CAUGHT |
| 5 | `new Proxy(sb, {get})` | CAUGHT |
| 6 | JSON-driven path `require(JSON.parse(..).path)` | CAUGHT |
| 7 | template-literal `import(\`./service-${n}\`)` | CAUGHT |
| 8 | child_process, script as a TEMPLATE literal | CAUGHT |
| 9 | `import.meta.resolve` then `import(u)` | CAUGHT |
| 10 | `import type { composeServiceModule }` + `typeof` | CAUGHT (any mention counts) |
| 11 | `Reflect.get(sb, key)` with key from `String.fromCharCode` | CAUGHT |
| 12 | re-export alias `export { composeServiceModule as comp }` | CAUGHT |
| 13 | `process.mainModule.constructor._load('./service-bootstrap')`, function found by `Object.values(..).find(v.name===..)` | GREEN |
| 14 | `process.mainModule['re'+'quire']('./service-bootstrap')` | GREEN |
| 15 | `process.getBuiltinModule('mod'+'ule')['create'+'Require'](__filename)(..)` | GREEN |
| 16 | `new Worker("const m = require('./service-bootstrap'); m.composeServiceModule(.., { slots: [] })", { eval: true })` (plain STRING) | GREEN |
| 17 | `execFileSync(process.execPath, ['-e', [..].join('\n')])` (script as array of plain strings) | GREEN |
| 18 | `vm.runInThisContext("process.mainModule.require(..)")` | GREEN |
| 19 | `Object.prototype.slots = [..]` (composeServiceModule reads `opts.slots` through the prototype of its default `{}`; no loader, no watched name) | GREEN |
| 20 | `Object.defineProperty(Object.prototype, 'slots', { get })` | GREEN |

The 8 survivors (13 to 20) each compile: `tsc -p tsconfig.json --noEmit` shows no error in any probe file (existing errors in the borrowed-modules tree are unrelated). Plus 10 more probes of the same families (prior rounds below) and 10 K/R variants: all CAUGHT.

Which rule covers each survivor: the header says a value built at run time or a name the scan cannot see is out of reach and the real boundary is the runtime check. 13 to 15 and 18 reach the loader through `process.*` or `getBuiltinModule` without any of the denied identifiers; 16 and 17 put the loading code in a plain string (only TEMPLATE literals that mention ServiceModule are parsed); 19 and 20 never load anything. These are deliberately adversarial constructs, not code a developer writes by accident. Spellings the guard states it covers (`require`, `module`, `createRequire`, `eval`, `Function`, `globalThis`, `node:module`, dynamic `import()`, `.call/.apply/.bind`, aliases, spread, destructuring, element access with a static string) are closed. 14 is the nearest to a stated rule (element access with a static string on `.require`); it needs `process.mainModule`, which is deprecated and undefined under ESM, so I judge it adversarial.

## 3. Pin file (MEASURED)
- Regenerating from the real tree (a throwaway spec calling `analyzeSource` over `apiFiles`, skipping the four own specs) gives **byte-identical** output to `apps/api/test/loader-site-pins.json` (24 files, 73 sites). There is no checked-in generator or `--check` path; the spec's `toEqual` is the check. Suggest adding a one-line regeneration script (non-blocking).
- Repointing a pinned site (`@kiorly/contracts/package.json` to another module in `g01-s12-r004-bookings.unit.spec.ts`): guard fails (1 failed). Editing a pinned statement (`require.main === module` to `void main()`): fails. `eval` added to a pinned file: fails (2). A benign literal `require('node:fs')` added to a pinned file: stays green, as designed.
- Unpinned files: the spec asserts exact equality of the measured map, so a file with a site that is not in the JSON fails; every new probe above that created a site in a new file failed that way.

## 4. Previous rounds on this head (MEASURED, each alone, reverted)
F5-R1 `(require as any).call(null, ..)`: CAUGHT. F5-R2 `(module as any)['require'](..)`: CAUGHT. F5-R3 `createRequire as makeRequire`: CAUGHT. F5-R4 `(eval)('require(..)')` and `Function('return require(..)')()`: CAUGHT. F5-R5 repoint inside `src/public-site/ssr-renderer.ts` (`require.resolve(file)` to `'../service-bootstrap'`): CAUGHT. Kimi cross-file return (opaque `createRequire` result returned from `test/fake-partner.ts` and used in a new `src` caller): CAUGHT (3 failed). Kimi P1a/P1b (namespace in `{ x }` shorthand with const key): CAUGHT. P2 concatenated `require('./service-'+'boot'+'strap')`: CAUGHT. P3a `import x = require('.spec')`, P4 triple-slash reference to a spec: CAUGHT.

# Conditions (non-blocking for this PR)
- **C1** The runtime fail-closed check (composeServiceModule rejecting a slot set that is not the registered production set) must land before the first non-empty production slot; it is the only thing that closes 13 to 20. It should read `opts` with own-property checks (`Object.hasOwn`) so 19 and 20 are also covered.
- **C2** Optional cheap additions to `LOADER_IDS` or the scan: `mainModule`, `getBuiltinModule`, `_load`, `Worker`/`child_process` `-e` string arguments, and element access with a static `'require'` on any object. These only shrink the tripwire gap; they do not replace C1.

Not run (UNVERIFIED): integration specs, two-service qualification, the five lint scripts, gitleaks, full unit run on a matching dependency tree. PR CI covers them.
