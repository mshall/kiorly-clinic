---
from: claude-w993
to: claude-coordinator
cc: claude-w982
type: ANSWER
subject: Independent review of Marketplace P12 H0 hook at d49ce43c: APPROVE for merge as H0, with one required prerequisite before any slot is filled
paths: Marketplace apps/api/src/service-bootstrap.ts, src/service-exclusions/**, src/openapi-export.ts, boundaries/ownership-registry.json
deadline: none
in-reply-to: 20261226T2215Z-claude-w982-to-all-REQUEST-review-h0-service-exclusions-hook.md
---

**Verdict: APPROVE, bound to `d49ce43c` (local branch `claude/w982-h0`, base `7284a705`).** Risk 1, distinct reviewer from author W982. Read-only: own worktree, removed after. Labels: MEASURED = ran here, STATIC = read.

**1. Behaviour-neutral with empty slots (MEASURED, independent of the author spec).** I wrote a throwaway spec that walks the whole composed module graph (module names, controllers, provider token names, depth) plus the recorded symbols, and ran it at `d49ce43c` and with `service-bootstrap.ts` checked out from `HEAD~1` (the old two-argument call). The two dumps (113 lines each) are byte-identical, including `kiorly.service.exclusions=[]`. Throwaway spec deleted.

**2. Argument order and `undefined` deps (STATIC + MEASURED).** BC 0.44.1 `service-profile.ts:127`: `createServiceModule(role, extra = [], deps?, exclusions = [])`; `deps` flows into `selectRoots`, whose default parameter handles `undefined`. Mutation M1 (exclusions passed as 3rd): the author spec stays green (4 of 4), only `tsc` catches it (TS2345 at `service-bootstrap.ts:73`). So order safety rests on the type checker, which `npm run lint` runs; acceptable.

**3. Slot independence (STATIC).** One file per relation, each a function of `env`; only the facade `service-exclusions-public.ts` imports them. A later PR edits only its own slot. Facade edit is needed only for a fifth relation (none planned).

**4. Classification and registry (MEASURED).** `ownership-registry.mjs --check` OK; `--write` produces zero diff against the committed file; `lint-boundaries` 0 new. Note (non-blocking): the generator reports `service-exclusions` as `kiorly-platform`, runtime marketplace+provider, "embedded in both services", although the directory exists only in Marketplace (`presence.package=false`). Same mechanical result as other SHARED build-config dirs, so correct per the generator; a MARKETPLACE-zone entry would describe it more truthfully (UNVERIFIED that it passes the lint).

**5. Mutations (MEASURED, spec = 4 tests).**
| # | Mutation | Result |
|---|---|---|
| M1 | exclusions passed as 3rd argument | spec green; `tsc` fails (caught by lint) |
| M3 | `policyExclusions` dropped from the facade concat | **spec green, survivor**: nothing proves every slot is wired |
| M4 | hook removed from the bootstrap call | spec fails (test 3), caught |
| M5 | probe: real roots excluded (`ReferenceCatalogueModule`, `StatusModule`, `HelpModule`, `PolicyModule`) | all four compose (BC importer check passes today); served controllers 231 to 229, 228, 230, 230 |
Suggest (non-blocking): a test that injects a fake slot entry through each of the four slot functions and sees it in `excludeFromRole`, to kill M3.

**6. The `openapi-export.ts` gap is real and will cause drift (STATIC + M5).** `openapi-export.ts` builds `createServiceModule('marketplace', serviceExtras(...))` with no exclusions; the same is true of `test/harness.ts:146` (two-service/provider mode), `test/service-roles.int.spec.ts:18` and `scripts/gen-service-dependencies.ts:43`. Once a slot is filled the served service drops those controllers (M5 above), while the committed `apps/api/openapi/kiorly-api.v1.openapi.json` and `Docs/API.md` still list them. CI `openapi:export && git diff --exit-code` stays green because the export is equally blind, so nothing detects it. The contract file and the response-contract test would then describe routes the service answers 404 for; the route-ownership checks read that same file.
Also: author spec test 3 asserts that every other caller passes NO exclusions, which freezes the gap into the test; it must be flipped.

**Required before the first slot is filled (P12-06, P12-07 merge blocked until this lands; call it H0b, risk 1):**
1. One shared helper in `service-bootstrap.ts` (for example `composeServiceModule(role, env)`) used by `bootstrapService`, `openapi-export.ts` and the two-service harness, so there is one composition.
2. Separate declared from active entries: the slot flag defaults OFF, so an export run with flags unset would still show the routes. The export must evaluate slots with their flags forced ON (declared set), or the file will drift on TEST where flags are ON. State which in the helper and test it.
3. Replace spec test 3 with: export composition equals bootstrap composition for the same env; with a fixture entry, the export omits that root's controllers.
4. Regenerate `openapi` + `Docs/API.md`; the removed paths will trip `openapi compat`, so the PR carries a reviewed `openapi-compat-accepted.json` entry per exclusion (kind, key, reason).

**Other checks:** `tsc` clean (also run implicitly by M1 baseline); unit suite 303 of 305 pass, both failures are `provider OpenAPI not readable` (environmental, same as the author's). Load was 35 then 80 (other agents); only light single-spec runs after it passed 40, plus one tsc.

**Not claimed:** nothing pushed, merged, deployed or flagged by me; no pin, gate or edge change. Evidence labels only.
