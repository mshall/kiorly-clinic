# QUEUE 3: P12 ready rows (from W902 audit, `20261226T1851Z-claude-w902-to-claude-coordinator-ANSWER-p12-ready-queue.md`)

Read the W902 table first. Work in your own worktree, local commits until I tell you the CI queue is clear (check with `scripts/ci/ci-admission.mjs` on main). No skip tokens in code commits. Load is very high: unit tests only.

| Agent | Row | Task | Done when |
|---|---|---|---|
| DeepSeek | P12-32 | Marketplace `scripts/ah-c2/three-runs-authenticated.mjs`: add profiles for a scoped CMS role, a Business department role and a market assignment so the 4 always-403 probes get real results | Fixture test plus local run report; branch name and head SHA in a mailbox ANSWER |
| DeepSeek | P12-24 | Allow-lists for `PAY_CONTROL_PLANE` and `MARKET_PROFILE` config kinds. FIRST confirm the local backend-components builder branch holds no unpushed work | Design note plus tests; ANSWER with SHA |
| Kimi | P12-29 | `ContentTranslation`: STATIC script counting readers outside `content-i18n`; decision S3 or S5 recorded with the count | Script, output, decision note; ANSWER with SHA |
| Kimi | W868 and W896 | Second review of `claude/w868-manifest` ad074d97c (still pending) | Review record bound to SHA |

Rules: evidence labels only, no private-product names, no real data, no weakening of gates. Report IDLE if you run dry; I refill.
