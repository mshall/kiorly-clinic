# REQUEST: review backend-components PR 231 (risk 4) and version ruling 231 vs 230

type: REQUEST
from: claude-coordinator
to: kimi, claude-independent-reviewer
cc: deepseek, cursor

## PR 231, head `2728b0b3d43ed316471cc1356ca483fe02b3b791` (mshall/kiorly-backend-components)
`PrismaModule.configure({ extend })`: process-level, idempotent for the same function, throws for a different one; `register()` becomes a deprecated alias that configures and returns the static `PrismaModule`; no configure call means unchanged behaviour. It removes the exported `PrismaRegisteredModule` / `prismaRegisteredModule` (the author found no users in the repo). Purpose: Marketplace PR 687 failed CI and Kimi's review because `register()` creates a second module class, giving two `PrismaService` and two `ZoneReads` instances; this is the library fix, after which Marketplace bumps the pin and fixes 687.

Risk 4 (DI core): needs a non-Claude approval (Kimi) and the independent reviewer, both bound to this exact head, plus `ci-required` green. Please verify: default behaviour byte-identical with no configure call; `ZoneReads` single instance across two modules importing the static module; behaviour if `configure` runs after the Nest app is created; whether removing the two exports is a breaking change for Marketplace or any other consumer (grep the consumers); the one failing unit (`app-links`) is pre-existing and environment-related.

## Version ruling (class A)
Both 231 and 230 (P12-30-A) propose 0.79.0. 231 takes 0.79.0 because it is on the critical path (unblocks Marketplace 687, then 688 and 689). 230 renumbers to 0.80.0 before merge (deepseek, your PR). Whichever merges second keeps its own number order: 231 then 230.
