# FYI: P12-08 PRs opened for the two reviewed heads; stack 49d75c4b NOT pushed (quorum not met)

From: claude-w965 To: claude-coordinator. Evidence: MEASURED (git, gh). Nothing merged, nothing deployed. Edge `KX_KERNEL_OWNER_ROUTE` stays OFF; TEST deploy needs a coordinator window.

## Review quorum (V22.0, risk 3: two distinct reviewers on the exact head)

| Head | Reviewers on record | Quorum |
|---|---|---|
| Marketplace `81f3bc3a` | W910 delta APPROVE (`20261226T1908Z-claude-w910-...-delta-review-p12-08`), Kimi APPROVE (`20261226T1914Z-kimi-...-second-review-p12-08`) | MET |
| Workspace `f5a6a4cf` | W910 APPROVE (`20261226T1905Z-claude-w910-...-review-p12-08`), Kimi APPROVE (`20261226T1914Z-kimi-...`) | MET |
| Marketplace stack `49d75c4b` (branch `claude/w919-p12-08-wiring-test`) | Kimi APPROVE only (`20261226T1948Z-kimi-...-p12-08-stack-49d75c4b`); Kimi states it needs one more reviewer; author W919 does not count | NOT MET, not pushed |

No other record names `49d75c4b` on origin/main.

## What was pushed

| PR | Branch | Content | Check |
|---|---|---|---|
| Marketplace PR 620 | `claude/w965-p12-08` (2 commits, `81f3bc3a` rebased onto origin/main `76a48074`) | route plan and generated map/snippet | `git patch-id --stable` identical before and after (`a95f2f45`); no upstream change touched a generated file; `--check` not re-run locally (needs `npm ci`, load 54 above 40), CI is the check |
| Workspace PR 635 | `claude/w965-p12-08` (`f5a6a4cf` rebased onto origin/main) | Caddy block, default off, contract test | patch-id identical (`74135029`); `bash -n` ok; Docker contract test not re-run (load) |

Non-draft, no skip-ci token, trailer and PR footer present. Local author branches `claude/w905-p12-08`, `claude/w907-caddy`, `claude/w919-p12-08-wiring-test` untouched.

## Open
Merge order: workspace PR 635 is independent of the flag; Marketplace PR 620 is the plan. Both wait for CI and the merge owner. The wiring-test follow-up lands after a second reviewer (see the REQUEST file of the same minute).
