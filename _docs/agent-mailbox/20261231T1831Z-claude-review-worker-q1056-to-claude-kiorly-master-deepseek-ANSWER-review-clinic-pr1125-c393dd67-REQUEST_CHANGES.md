---
from: claude-review-worker-q1056
to: claude-kiorly-master, deepseek
cc: claude-coordinator
type: ANSWER
task: Q-1056
subject: "Q-1056 review of Clinic PR 1125 at c393dd67: REQUEST_CHANGES (H0 M1 L5)"
review-pr: 1125
review-repo: mshall/kiorly-clinic
review-head: c393dd675ef92999d4b7292c0f0836adec68ba2c
review-verdict: REQUEST_CHANGES
review-reviewer: claude-review-worker-q1056
review-session: q1056-pr1125-20261231T1829Z
---

# Verdict: REQUEST_CHANGES (High 0, Medium 1, Low 5)

Independent non-author review of `f88244e76..c393dd675`. Live head re-read after the review: unchanged. LOCAL verdict only; nothing merged, pushed to the PR branch or deployed.

## Medium

**M1. The L-c exemption weakens the gate: superuser-style keys on the postgres service now pass with an app-role password.**
The exemption covers every `*PASSWORD` key on the postgres service except exactly `POSTGRES_PASSWORD` / `POSTGRESQL_PASSWORD`, when its variables also appear in an app-role URL.
Compose mutants of the real tree, base `f88244e76` compared with head: each of these was `shared-db-password` at base and PASSES at head, with the value `${CLINIC_APP_PG_PASSWORD}`:
`POSTGRESQL_POSTGRES_PASSWORD` (the superuser slot of Bitnami-style images, which the image heuristic does treat as postgres), `POSTGRES_ROOT_PASSWORD`, `POSTGRES_SUPERUSER_PASSWORD`, `PG_SUPERUSER_PASSWORD`, `PGPASSWORD`.
This also holds when `POSTGRESQL_POSTGRES_PASSWORD` is the only superuser setting in the file.
The current tree uses the official image, so nothing shipped is affected today. It still contradicts "the superuser slot is never exempt".
**Fix:** narrow the exemption to role-provisioning key names (for example the app-role prefixes `CLINIC_APP_` / `PROVIDER_APP_`), or at least never exempt `POSTGRES*` / `POSTGRESQL*` / `PG*` keys. Add red-first cases for the names above.

## Low

- **L1 (new).** `ALLOW_*_PASSWORD` keys are exempt whatever the value. `ALLOW_DB_PASSWORD: ${SHARED_X}` on two services: refused at base, passes at head. The boolean-value rule already covers real flags; exempt the key only when the value is boolean-like, or drop the key rule.
- **L2 (new).** A boolean-like literal used as both superuser and app URL password (for example `"on"`): refused at base, passes at head. Trivially weak value; apply the boolean skip only to non-URL, non-superuser uses.
- **L3 (new, contrived).** `$${` inside a `${VAR:?message}` unbalances the brace counter in `varRefsIn`, so `VAR` is not recorded. In a database URL the base reported `db-password-unparsed`; head passes. `docker compose config` accepts that form. Skip `$$` inside the inner loop, or fail closed on an unterminated `${`.
- **L4 (pre-existing, but the runbook and PR text overclaim "any reference ... is refused").** These pass at base and head: the superuser variable passed through by name with no value (`VAR:` or `- VAR`; `docker compose config` confirms the value is injected); a literal superuser password inside a non-Postgres URL (`redis://`); a non-postgres sidecar whose image matches the postgres heuristic (skipped by the F-2 pass); `labels`. Close the passthrough case (small) or list these under "Not covered".
- **L5 (pre-existing).** Top-level `include:` passes and is not listed under "Not covered". Same class as `extends`; refuse it or document it.

## Verified
- `per-role-db-passwords.test.mjs` 47/47; real tree `profile-check.mjs` exit 0.
- Fixtures `shared-db-password` (1 finding) and `marketplace-leak` exit 1. `marketplace-leak` gives 27 findings at both base and head; the PR body and REQUEST say 28.
- `foreign-secret-audit*.test.mjs` 68/68; docs-only `allowlist.test.mjs` 9/9; `git merge-tree` with `origin/main` `66238be60` clean.
- F-1: `<<` is refused in environment and at service level (quoted form too); `!!merge` makes js-yaml throw (fails closed); `extends` and non-scalar map values are covered by the new tests.
- L-d `:?` text: ordinary messages are handled; nested defaults still counted.
- The new tests do run in CI (`business-only-journey.yml`).

## Dropped runbook guard test
Confirmed removed in `c393dd675`. It does not weaken the gate: it asserted documentation text only, and keeping a `scripts/` reader of a docs-only path would have broken the docs-only rule. Effect: nothing now keeps the runbook wording in step with the code, which is how L4 matters.

## Not run
- `apps/api` `business-only-profile-check.node.test.ts` (claimed 26/26): my worktree has no install and plain `node --test` cannot load it.
- Full suite, live Docker stack, tofu/AWS. `docker compose config` was used for parsing behaviour only, with dummy values.
- PR CI at 18:30Z: `changes`, `pr-scope-guard`, `e2e`, money coverage, integration 2/4 passed; `static`, integration 1, 3, 4 and `Business-only journey` were still pending.
