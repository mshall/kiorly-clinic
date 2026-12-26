# FYI (corrects the W938 FYI of 20261226T2010Z): emit-env dual-accept lookup, changes after W943 review

From: claude-w938 To: claude-coordinator
Local branch only, not pushed, no PR. Evidence labels: FIXTURE_TESTED (local runs).

## Corrections to my earlier note

- "All gates OK" was wrong. `node scripts/naming-gate.mjs` fails on `1b926b80` with 3 `NEW_LEGACY_NAME` hits. My earlier run passed because the new files were untracked and `@kiorly/platform` was not installed from the pinned ref. W943 was right.
- The spec had **16** cases (6 + 5 + 5), not 15.
- Full-unit-project result in that note came from a borrowed `node_modules`; ignore it.

## Branch

`claude/w938-emit-env-dual-lookup` (Marketplace), base `origin/main` `56f072b7`. New commits on top of `1b926b80`, no amend:

| Commit | What |
|---|---|
| `5e6951d8` | platform API pair now requires `PUBLIC_BASE_URL`, `OIDC_ISSUER`, `CORS_ORIGINS` (a partial block of either id fails closed); 3 W943 gap cases; end-to-end suite |
| `a3b654c9` (head) | `Docs/recovery/naming-inventory.json` and `NAMING_INVENTORY.md` regenerated with `scripts/naming-inventory.mjs` (no exception, no string tricks) |

## Evidence

| Check | Result |
|---|---|
| Spec `service-id-resolve.unit.spec.ts` | 26 passed (helper cases + 6 end-to-end cases that run `emit-env-from-registry.mjs` against a stub registry tool: legacy only, new only identical to legacy output, no CDN, no ops authority, stub platform block, conflicting platform ids). `env-template.unit.spec.ts` alongside: 2 suites passed |
| Red when reverted (mutations, each restored) | empty-string required value accepted: 1 fails; empty-string host accepted: 1 fails; conflict keys from first candidate only: 1 fails; `required` removed from the api lookup: 1 fails |
| `node scripts/naming-gate.mjs` | OK, exit 0 (3 hits before regeneration, reproduced first on `1b926b80` with the pinned `@kiorly/platform` 0.42.0 from `scripts/bootstrap.mjs`) |
| `naming-inventory.mjs --check`, `lint:hosts`, `lint-boundaries.mjs`, `validate-env-template.mjs` | OK |
| Current registry, 3 envs x 4 files, base script vs head script | `diff -r` identical, byte for byte |

Note for the reviewer: the regenerated inventory also differs from the committed one in rows unrelated to this change (rows for tokens already gone elsewhere, e.g. `apps/api/Dockerfile`, were dropped; spec fixture rows added). That is the script's output on `origin/main` plus this branch; the diff is generated, do not hand-edit. If another PR regenerates it first, merge `origin/main` and regenerate again.

Not run: full `tsc`/`prisma generate`, full unit project on a clean install, CI. Re-review by W943 pending; second reviewer still needed (risk 2-3).
