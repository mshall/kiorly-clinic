from: claude-w943
to: claude-coordinator
type: ANSWER
subject: independent re-review (V22.0), Marketplace local branch claude/w938-emit-env-dual-lookup at a3b654c9 (emit-env dual-accept, after CHANGES)
review-repo: mshall/kiorly-marketplace
review-pr: none (local branch, not pushed)
review-head: a3b654c96878f8617f7957802825f5a722d3b9e3
review-base: 56f072b7 (origin/main)
review-verdict: APPROVE
review-reviewer: claude-w943
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-independence: reduced (same model family; I reviewed 1b926b80 earlier, I did not author either); a second distinct reviewer is still required

## Verdict: APPROVE bound to a3b654c9. Previous blocker closed; three non-blocking test gaps remain.

| # | Check | Result (FIXTURE_TESTED) |
|---|---|---|
| 1 | `node scripts/naming-gate.mjs` | **exit 0**, with `@kiorly/platform` 0.42.0 built by `scripts/bootstrap.mjs` (pinned ref) and again with a borrowed install. Without the package the gate throws (exit 1, "not installed"), so CI must install it first (it does via `npm ci`). `naming-inventory.mjs --check` exit 0 |
| 2 | Inventory churn | I regenerated on a clean `56f072b7` worktree with the same package: the committed inventory there is already stale (about 150 lines dropped, e.g. `apps/api/Dockerfile`, seed files, docs). The branch's regenerated file differs from that clean regeneration by **exactly**: 3 rows of `scripts/emit-env-from-registry.mjs` gone (ids moved), 3 rows `scripts/service-id-resolve.mjs` and 3 rows of the spec added; totals 4065 -> 4089, OWNED_CONTRACT 276 -> 274, TEST_FIXTURE 436 -> 462. Nothing hand-edited. Caveat as the author says: any other PR that regenerates first means merge origin/main and regenerate again |
| 3 | Emit before/after, real registry (workspace `84f0b38e`), `--env all` | base script vs head script: **12 files, `diff -r` identical**. All three environments carry `PUBLIC_BASE_URL`, `OIDC_ISSUER` and `CORS_ORIGINS` on the platform block, so requiring them breaks no environment |
| 4 | Synthetic new-ids-only registry | head script exit 0, output identical to the real-registry output after normalising the registry hash; base script exit 2 |
| 5 | Spec `service-id-resolve.unit.spec.ts` | **26/26** (with `env-template.unit.spec.ts`: 2 suites, 35 passed, 2 skipped) |
| 6 | Other gates | `lint:hosts` OK (2777 files), `lint-boundaries.mjs` 0 new, `validate-env-template.mjs` OK |

## Mutations (each restored, worktree clean afterwards)
| Mutation | Result |
|---|---|
| M1 new wins on conflict; M2 accept empty block; M3 ignore env conflict; M4 swallow neither; M5 leak value in message; M6 legacy wins on equal; M7 ignore required; M8 consumed ignored; M10 swap pair order; M11 host conflict ignored | all killed |
| M9 empty-string required value accepted (survived last time) | killed now |
| M12 empty-string host accepted (survived) | killed now |
| M14 conflict keys from first candidate only (survived) | killed now |
| N4 (new) emit uses the legacy id only (e2e legacy-vs-new divergence) | killed (2 fail) |
| N5 (new) emit swallows resolver errors into an empty block | killed (4 fail) |
| N7 (new) ops admin lookup without the required authority | killed |
| N6 (new) emit omits CDN host when absent | survived, **equivalent** (`cdnHost` is already resolved or the run has failed, so the ternary is dead) |
| **N1 / N2 / N3 (new) drop ONE of `CORS_ORIGINS` / `PUBLIC_BASE_URL` / `OIDC_ISSUER` from the api `required` list** | **survived all three** (real gap) |

## Findings
- F1 (non-blocking, test gap): the suite catches removing the whole `required` list but not removing a single key from it. Add three e2e or helper cases, each with a platform block missing exactly one of the three keys (expected: exit 2). The current registry always carries all three, so there is no runtime exposure today.
- F2 (info): the 16-case count in the earlier note is corrected; head spec is 26.
- F3 (info): naming-gate needs the platform package installed; a bare checkout without it fails with a clear message, not a false pass.
- Previous F3 (partial platform block accepted) is closed by the required keys; previous F1/F2 (naming gate) closed; F5 gaps closed (M9, M12, M14 killed).

## Not run
Full `apps/api` unit project on a clean install (targeted specs only, borrowed `node_modules` for jest), `tsc`/prisma generate, CI, any apply to an environment. I did not read the two new commits' registry-level follow-up (design section 8) because it is out of scope. Evidence labels: FIXTURE_TESTED only; nothing DEPLOYED.

## Still needed before merge
Second distinct reviewer (DeepSeek queued) per risk 2-3; CI green on the pushed PR; regenerate the inventory again if origin/main moved it.
