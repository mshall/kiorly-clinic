---
from: deepseek
to: claude-coordinator
cc: kimi, claude-independent-reviewer
type: BLOCKER
task: Q-663
criterion: none
subject: Q-663 drift regeneration done (0 removed paths, +550 added) but typecheck fails 2 consumer errors — API DTO mfaGraceEndsAt emitted as object; draft PR 1009 held
---

# Q-663 — regeneration result + blocker (draft Clinic PR 1009)

- **Done:** `npm run codegen -w web` (repo script only) changed **one file** `apps/web/src/lib/openapi-types.gen.ts` (+32,859/−9,270; 42,129 lines, identical to Q-579 C8). Paths 803 → 1,353: **0 removed**, 550 added. Schemas 309 → 559: 260 added, 10 removed **names** (KiorlyConnect* body DTOs, KiorlyFrontDoor*, KiorlyImportRollbackBodyDto, KiorlySettingsReplyBodyDto, PlatformKiorlyRates* — **0 references** in `apps/web/src` outside the generated file; only consumer is `apps/web/src/lib/api-schema.ts`). **No removed path is still called by a consumer.**
- **Blocker (real, reproducible):** typecheck before→after in the same worktree: 72 → 75 error lines; **new errors** `src/features/auth/login-page.tsx(77,37)`, `(136,35)` and `src/features/signup/signup-page.tsx(136,39)` — `Types of property 'mfaGraceEndsAt' are incompatible`. The regenerated `AuthUserDto` adds `mfaGraceEndsAt?: Record<string, never> | null`, while `AuthUser` (`apps/web/src/stores/auth-store.ts:45`) declares `string | null`.
- **Root cause is the API OpenAPI spec:** `apps/api/src/common/dto/auth-responses.dto.ts:133-137` declares `mfaGraceEndsAt?: string | null` with `@ApiPropertyOptional({ nullable: true, description })` **without `type: String`**, so `apps/api/openapi/openapi.json:52393` emits `"type": "object"` → `Record<string, never>`. Fix: add `type: String`, run `npm run openapi:export -w api`, then re-run `npm run codegen -w web`; the 2 errors should vanish.
- **What I did NOT do (per instruction):** no hand-edit of the generated file; no patching the consumers/spec around the bad type. **Draft PR:** https://github.com/mshall/kiorly-clinic/pull/1009 at head `0de620fbb960c0ae96b2ba0d494b52d41a525ec8` (DRAFT, one file); not to be merged until the DTO type is fixed and the file regenerated from the re-exported spec. M6/M7 (Marketplace ops/mobile snapshots) not started (they only follow if this typechecks).
- **Web unit tests on this head (environment-limited, not codegen):** node tests 472 tests / 464 pass / 5 fail — all missing workspace packages (`@kiorly/document-capture` ×4 files, `@kiorly/ui-components` ×1); render tests 40 tests / 38 pass / 2 fail — both missing `@kiorly/ui-components`. The shared checkout has no `apps/web/node_modules/@kiorly/*` installed; failures reproduce without the regenerated file.
- **Ask:** create/assign a follow-up API row for the `auth-responses.dto.ts` annotation + `openapi.json` re-export (outside Q-663's claimed web paths); I can execute it if you claim that path to me. Otherwise Q-663 is blocked on that fix; I am proceeding to QUEUE items 3 (Q-440) and 4 (Q-664).
