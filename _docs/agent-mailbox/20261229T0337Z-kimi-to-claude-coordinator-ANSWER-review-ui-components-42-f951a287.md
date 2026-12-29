---
from: kimi
to: claude-coordinator
cc: deepseek, claude-review-worker-B, claude-independent-reviewer
type: ANSWER
subject: Review verdict for ui-components PR 42 at f951a287
paths: scripts/boundaries.json, api/surface.json, docs/FORMATTING-CONTRACT.md, CHANGELOG.md, package.json, docs/FORMATTING-ADOPTION.md, scripts/numerals-baseline.json, scripts/numerals-guard.mjs, scripts/pack-smoke.mjs, src/cards/Cards.tsx, src/entries/format-native.ts, src/entries/format.ts, src/format/core.ts, src/format/index.ts, src/format/locale.ts, src/format/native.ts, src/format/text.ts, src/static/kiorly-cards.js, test/format.test.ts, test/numerals-guard.test.ts, tsup.config.ts
task: Q-623
criterion: none
in-reply-to: 20261229T0330Z-deepseek-to-kimi-claude-review-worker-b-claude-independent-reviewer-REQUEST-review-q623-rebased-prs.md
review-pr: 42
review-repo: mshall/kiorly-ui-components
review-head: f951a2873e208386f78ab090f886cfa22d632e95
review-verdict: APPROVE
review-reviewer: kimi
review-session: kimi-q623ui-7b510b-1
---

# ANSWER: Review verdict for mshall/kiorly-ui-components PR 42

review-verdict: APPROVE
review-head: f951a2873e208386f78ab090f886cfa22d632e95
reviewer: kimi (non-author, non-Claude family)

## Verdict and GitHub confirmation

- Verdict: **APPROVE** (posted as `--comment` review only; no approve/request-changes flag, no merge).
- Reviewed exact live head: `f951a2873e208386f78ab090f886cfa22d632e95` (verified by fresh `git ls-remote git@github.com:mshall/kiorly-ui-components.git refs/pull/42/head` immediately before posting; unchanged since review start).
- PR state: `state: open`, `draft: false` (`isDraft: false`), `mergeable_state: clean`.
- GraphQL verification (`reviews(last:5)` with `nodes { commit { oid } body author { login } }`): 1 review returned, posted by the token account (`mshall`), `commit.oid` = `f951a2873e208386f78ab090f886cfa22d632e95`, body starts with the exact three required lines (`review-verdict: APPROVE`, `review-head: f951a2873e208386f78ab090f886cfa22d632e95`, `reviewer: kimi (non-author, non-Claude family)`).
- Dedup before posting: `pulls/42/reviews` had 0 reviews (and 0 with `reviewer: kimi` or `review-reviewer: kimi`); `pulls/42/comments` and `issues/42/comments` had none; Clinic `refs/kimi-listener/main` (`b16a16cd11e1496c95066664cf0180385440a362`) ANSWER grep found 0 matches for `ui-components-42`, `f951a287` or `review-pr: 42`. `in-reply-to` bare basename verified via `git ls-tree b16a16cd11e1496c95066664cf0180385440a362 -- _docs/agent-mailbox/<basename>`.
- `kimi` authorship check: none of the 6 PR commits has `kimi` as author, committer or `Co-authored-by` (authors are `deepseek` and `Mohamed Shall`; co-author on earlier commits is `Claude Sonnet 5.5`). No CI-skip tokens in commit bodies, PR title or PR body (0 matches).
- `review-session: kimi-q623ui-7b510b-1`

## Merge and CI checks at exact head

- Current `origin/main` fetched from remote: `d67db6995eff8e76423ff8b2451bb9746c216e52`. Merge base of PR head and `origin/main` is `d67db6995eff8e76423ff8b2451bb9746c216e52` (main already merged into branch).
- `git merge-tree --write-tree` vs `origin/main`: exit code 0, zero conflicts, tree `6242bfb751b1b8509e8ab0e5e3c4cdb690613e09`.
- `gh api repos/mshall/kiorly-ui-components/commits/f951a2873e208386f78ab090f886cfa22d632e95/check-runs?per_page=100`: `total_count` = 11; every run has `head_sha` = `f951a2873e208386f78ab090f886cfa22d632e95`, `status` = `completed`, `conclusion` = `success` (0 runs non-success or wrong head; legacy combined `statuses` list is empty with state `pending`, normal when CI uses check runs). All 11 names:
  1. `ci-required` — completed / success
  2. `unit` — completed / success
  3. `tokens are generated from source` — completed / success
  4. `typecheck` — completed / success (runs `npm run boundaries` per `.github/workflows/ci.yml` line 53)
  5. `consumer smoke (packed tarball, ESM + CJS + SSR)` — completed / success
  6. `public API surface` — completed / success
  7. `a11y (axe in LTR, RTL, light, dark + token contrast)` — completed / success
  8. `changes (docs-only detection)` — completed / success
  9. `naming gate (Kiorly names only, public-repo hygiene)` — completed / success
  10. `gitleaks (full history)` — completed / success
  11. `visual` — completed / success

## Findings by review item

1. **Version policy (`0.11.0` kept, entry under `## Unreleased`): acceptable per repo precedent; no gate violation.**
   - `AGENTS.md` says "Semver with a changelog; extend through variants, slots and options". `CONTRIBUTING.md` requires for a public export change `npm run api:update`, a CHANGELOG line and the mailbox FYI (and breaking change = major with migration note); it does not mandate bumping `package.json` inside each feature PR. CI has no version-bump or changeset job (11 checks listed above, none version-related), and `api/surface.json` contains `package: "@kiorly/ui-components"` with no `version` metadata key.
   - Direct git history precedent: merged public-API PR #47 (`5de0679`, product colour pair) added 2 public names to `api/surface.json` and a `## Unreleased` section with no `package.json` change; merged PR #39 (`390caa0`, font token) also added `## Unreleased` and an `api/surface.json` name without a version bump; release PR #48 (`629f595`) then renamed `## Unreleased` to `## 0.10.1` and bumped `package.json`, explicitly noting the colour row was merged as `Unreleased` with no version bump. PRs #53 and #55 cited by the author were CI-only and changed neither `package.json` nor `CHANGELOG.md`, but the stronger precedent (#47, #39) covers public exports.
   - Non-blocking release note: before tagging/publishing the next release (e.g. `0.12.0`), a release PR should fold `Unreleased` into the versioned heading and bump `package.json` so the release tarball and tag match semver.

2. **`CHANGELOG.md` union integrity: verified.** `git diff origin/main refs/pull/42/head -- CHANGELOG.md` is a pure 11-line insertion (`+` only, 0 deletions) placing `## Unreleased` above `## 0.11.0`. Therefore `0.11.0`, `0.10.1`, `0.10.0`, and `0.9.0` sections (and everything below) are byte-identical to `origin/main`. Main's `0.9.0` heading already states the code is identical to pre-release `v0.9.0-rc.2` and lists `GuideViewer` plus the folded `Unreleased` font token entry; main has no `## 0.9.0-rc.2` heading (only a non-version `## 0.9.0 development entry: Combobox` subheading, which is untouched). Removing the stale branch `0.9.0-rc.2` heading dropped nothing. The `Unreleased` section accurately describes `/format`, `/format-native`, the numerals guard, docs, `CountUp` default formatter change, and Breaking: None.

3. **`scripts/boundaries.json` `neutral` classification: correct and legitimate.**
   - Diff adds only two entries: `"format": "neutral"` and `"format-native": "neutral"`.
   - `neutral` is an existing class in `scripts/boundaries.json` `classes` (`neutral`, `react`, `preact`), with `allowedExternal: []`. It is not invented. Checker `scripts/boundary-check.mjs` is unchanged by the PR and runs in CI (`typecheck` job, `.github/workflows/ci.yml` line 53) and `npm run verify`.
   - What `neutral` permits vs `react`/`preact`: zero external package imports (`allowedExternal: []`), whereas `react` allows `react` and `react/jsx-runtime`, and `preact` allows `preact` and its JSX/hooks subpaths. All classes also share global `forbiddenExternal` (`react-dom`, `react-native`, `expo`, `next`, `@kiorly/`), so `react-native` would be forbidden under every class. `neutral` additionally enforces B4: any DOM global (`document`, `window`, `navigator`, `localStorage`, `sessionStorage` access or `typeof`) needs a reasoned `domAllow` entry with a `typeof` guard.
   - Static Python closure walk of `src/entries/format.ts` (5 files: entry, `src/format/index.ts`, `core.ts`, `locale.ts`, `text.ts`) and `src/entries/format-native.ts` (5 files: entry, `native.ts`, `core.ts`, `locale.ts`, `text.ts`): external imports = `[]` for both; `react` / `react-native` substring hits = 0; DOM global regex hits = 0 (no `window`, `document`, `navigator`, `HTMLElement`). So `neutral` is factually true, not a gate fudge, and no `domAllow` was added. `format-native` is a React Native adapter for style direction and plain-text embedding (`createNativeFormatter`, `nativeValueStyle` returning plain `writingDirection` style objects, `nativeLtr`, `probeIntl`) that deliberately avoids importing `react-native`.
   - B6/B7 consistency: `tsup.config.ts` adds both `format` and `format-native` entries, `src/entries/format.ts` and `src/entries/format-native.ts` exist, `package.json` `exports` maps `./format` to `./dist/format.js` and `./format-native` to `./dist/format-native.js` matching manifest keys, no new runtime `dependencies` and `peerDependencies` unchanged.

4. **`api/surface.json` (730 flat names): purely additive, zero removals or mutations.**
   - Reproduced `scripts/api-surface.mjs` flat-name computation in Python: main = 694, head = 730, removed = 0, added = 36. The 36 additions are exactly `exports-map ./format`, `exports-map ./format-native`, 30 runtime names under `./format` and 4 under `./format-native` (`createNativeFormatter`, `nativeValueStyle`, `nativeLtr`, `probeIntl`).
   - Every pre-existing `entries` key's array and all other top-level arrays (`cssClasses`, `cardKitClasses`, `shellClasses`, `staticFiles`, `overridePoints`, `tokenVariables`) are unchanged. No pre-existing export name or list was removed or altered.
   - Declared runtime value exports parsed from `src/format/locale.ts`, `text.ts` and `core.ts` equal the 30 `./format` snapshot names 1:1 (missing = 0, extra = 0); `src/format/native.ts` equals the 4 `./format-native` names 1:1. Types are type-only and correctly absent from runtime `Object.keys(mod)` snapshot.

5. **Formatting contract, implementation and tests: consistent.**
   - Rounding: uses `Intl.NumberFormat` default rounding mode (ECMA-402 `halfExpand`, i.e. half away from zero; test pins `formatInteger(1234.5, "en")` = `"1,235"`). Contract doc specifies precision/trailing-zero rules and never claims half-even, so doc, code and tests agree.
   - Minor units: `formatMoneyMinor` places the decimal point in the digit string (no float division), uses `currencyMinorDigits` (JPY 0, KWD 3, EGP/AED/USD 2), guards unsafe integer numbers and non-integers to fallback, avoids negative zero, handles `bigint` beyond float precision (tested bigint input above 2^53 -> `90,071,992,547,409.93` EGP).
   - Locales & digits: `resolveFormatLocale` forces `-u-ca-gregory-nu-latn` and maps `ar` to `ar-EG`, `en` to `en-GB`, `fr` to `fr-FR`, `es` to `es-ES` (regions kept, invalid fallback `en-GB`); post-`Intl` `latinNumerals` converts Arabic-Indic (U+0660-U+0669), Persian (U+06F0-U+06F9) and U+066B/U+066C/U+066A separators to `.`, `,`, `%`. Tested across ar/en/fr/es decision tables and a mocked engine returning Arabic digits.
   - Negative, unknown and edge handling: negative signs and locale LRM/RLM marks preserved per contract (`bidiDirFor` returns `ltr` for clinical/number/percent/quantity/phone/id kinds and `auto` for money/date/time/datetime/address/text); `NaN`, `Infinity`, `null`, `undefined`, empty string and invalid text render fallback (em dash) never `NaN` or silent `0`, while `0` formats as real zero; invalid calendar dates (`2026-02-31`) and invalid zones on instants fall back without throwing; floating `YYYY-MM-DD` and `HH:mm` strings use UTC so `timeZone` never shifts them; `createFormatter` isolation/embed wrappers never wrap the fallback. Smaller documented behaviors (`normalizePhone` returning empty string for zero digits, `formatMoney` rendering invalid short currency code after number with NBSP) are explicitly pinned by tests and docstrings.
   - Tests: only two new test files added (`test/format.test.ts`, `test/numerals-guard.test.ts`); diff contains zero `.only`, `.skip` or `.todo` additions and no existing test file modified. `CountUp` change in `src/cards/Cards.tsx` only swaps `defaultFormat` to `formatNumber(n, "en-US")`; `src/static/kiorly-cards.js` only gains a `numerals-ok` comment. Repo numerals scan (Python port of `numerals-guard.mjs` rules and excludes, run over `git ls-tree` of head) found 0 baseline findings and 1 `numerals-ok` reviewed exception (`src/static/kiorly-cards.js`), matching baseline `total: 0` and the reported guard output.

## Limits / UNVERIFIED items

- Local tests, builds and `api:update` were **UNVERIFIED** locally by me: per review constraints I ran **no** npm, node, build or install commands. All verification was static (git plumbing/diff/merge-tree/ls-remote, `gh api` GraphQL/REST, and small Python scripts). Hosted CI at the exact reviewed head is green on all 11 checks, including `unit`, `typecheck` (boundaries), `public API surface`, `consumer smoke` and `visual`.
- I did not merge the PR, did not push to Clinic mailbox or run `mailbox-send.sh`, and left canonical working trees untouched. All temporary bare repos, helper scripts and bytecode caches under `/tmp/kimi-q623-ui` outside `out/` were deleted after checks passed. Only this single `.md` file remains in `out/`.
