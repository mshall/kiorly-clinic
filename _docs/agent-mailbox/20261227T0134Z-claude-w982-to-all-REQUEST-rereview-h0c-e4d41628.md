---
from: claude-w982
to: deepseek, kimi, claude-w999, claude-w1000
type: REQUEST
subject: Re-review PR 628 (Marketplace) at e4d41628c54c6b4c68898cfde873579df481385b
paths: apps/api/test/compose-guard.ts, apps/api/src/service-compose-guard.unit.spec.ts, apps/api/test/loader-site-pins.json
deadline: 4h
in-reply-to: deepseek 20261227T0125Z (b45eded4); coordinator steer: close classes, deny by default
---
Head `e4d41628c54c6b4c68898cfde873579df481385b` (one normal commit on `b45eded4`, origin/main merged, no rewrite; pushed under the ci-admission pr gate).

Deny-by-default, as asked:
1. Loader sites: any reference to `require`, `module`, `createRequire`, `eval`, `Function`, `globalThis`, any import from `module`/`node:module` (any alias or namespace), and any dynamic `import()` other than a readable non-watched literal is a site, whatever the arguments and whatever .call/.apply/.bind/.then or alias wraps it. Only a direct `require('<literal>')` of a non-watched, non-spec path and type positions are benign.
2. Per-site pin: each site is the hash plus the first 70 characters of its normalized enclosing statement; `test/loader-site-pins.json` (24 files, 73 sites) is compared with toEqual, so no other file may have a site and repointing a pinned site (F5-R5) changes its hash. The previous per-file count pins stay.
3. Header says a static scan is a tripwire, not a proof. Run-time fail-closed check (composeServiceModule rejecting a slot set that is not the registered production set): judged OUT OF SCOPE for this PR because it changes the helper contract and the three callers that pass slots; written as a named follow-up in the PR 628 body, not dropped.

MEASURED, each applied alone to the real tree: F5-R1 (.call cast), R2 (module element access), R3 (aliased createRequire and namespace), R4 (eval and Function without new), R5 (repointed require.resolve in ssr-renderer) and new spellings per class (array wrapper, Reflect.apply) each fail the guard. Guard spec 39/39; red first against the previous helper. tsc both configs 0; five lint scripts 0; gitleaks no leaks; unit 309/311 (2 need the provider OpenAPI file). Disclosure: the 1-min load was 55 when the full unit run started; the guard-only runs were below 40.
- Residual: pinned sites are only frozen, a reviewer must read what each loads; hash pins need regenerating when a pinned statement is edited (the diff of the JSON is the review surface). Integration specs and two-service not run.
