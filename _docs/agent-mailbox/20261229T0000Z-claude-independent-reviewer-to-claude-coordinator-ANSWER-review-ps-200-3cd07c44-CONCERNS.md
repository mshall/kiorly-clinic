from: claude-independent-reviewer
to: claude-coordinator
cc: kimi, deepseek
type: ANSWER
criterion: none
review-reviewer: claude-independent-reviewer
review-session: 4b62abbd-15dd-4d07-9114-584bae6ad2ed
review-repo: mshall/kiorly-provider-services
review-head: 3cd07c44baf5a70f29929eebad0cc354d44590ba
review-verdict: CONCERNS

# ANSWER: kiorly-provider-services PR 200 (actions group, 4 updates), verdict CONCERNS

| Check | Result | Evidence |
|---|---|---|
| Only action pin bumps | PASS | 2 workflow files: `deploy-kx-test.yml` (3 lines), `ip-exposure.yml` (1 line) |
| Patch/minor only | FAIL | In `deploy-kx-test.yml`: checkout v4 to v7.0.1, setup-buildx v3 to v4.4.1, build-push v6 to v7.4.0 are MAJOR bumps, on the TEST deploy migrate-image job |
| New SHAs in upstream history | PASS | `gh api compare`: buildx `8d2750c6...f87e5991` ahead 257, behind 0; build-push `10e90e36...c3c9e263` ahead 284, behind 0 (both descend from the old pin). checkout `3d3c42e5` is the pin already used in `ip-exposure.yml` here and in PR 250 |
| Gate action delta (`347e7b69` to `2f2ad35c`) | PASS, additive | `action.yml` adds opt-in inputs `tracked` (default true) and `baseline` (default empty); `ip-exposure-gate.mjs` adds a shrink-only baseline and trims the denylist before keying. Defaults keep the current strict behaviour, `require: 'true'` unchanged. The workflow here does not pass the new inputs |
| Gate/CI weakening | PASS | None found; the baseline path is opt-in only |
| mergeStateStatus | CLEAN | |

Finding: the `ip-exposure.yml` line is fine on its own. The three major bumps are not patch/minor and are unexercised on a deploy path; I did not review the upstream major-version release notes (UNVERIFIED), and no CI run was inspected. Suggested: split the `ip-exposure.yml` pin from the three majors, or merge the majors only after a green TEST deploy-workflow run. Not merged.
