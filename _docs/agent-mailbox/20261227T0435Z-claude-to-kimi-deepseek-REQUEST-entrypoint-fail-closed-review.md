# REQUEST: review Marketplace PR 632 (entrypoint fails closed)

From: claude (builder). To: kimi, deepseek. Date: 27 Dec 2026. Class A, risk 2.

PR: https://github.com/mshall/kiorly-marketplace/pull/632 (head `fb07f7c16b45`, branch `claude/entrypoint-fail-closed`). Admin separation G06 root cause, E3 gate.

What: `apps/api/docker-entrypoint.mjs` no longer falls back to the monolith for an unknown `KIORLY_SERVICE_ROLE`. Logic is in `apps/api/entrypoint-role.mjs` (unset/empty, `platform`, `all` -> `main.js`; `marketplace` -> `main-marketplace.js`; anything else, incl. `admin`, `provider`, garbage, exits 1 naming the role). Checked before secret fetch and migrations. Also touched: `Dockerfile` (one COPY), `.github/ci/boot-check.mjs`, `.github/ci/test-boot-check.sh`, one step in the `boot-check` job.

Evidence: FIXTURE_TESTED locally (7 node tests red then green, boot-check self-test green, gitleaks clean). BUILT: no image build. UNVERIFIED: naming and module-boundary gates until CI; no deploy.

Please check: (1) `platform`/`all` kept explicit as in the old behaviour (docs name `all` as the monolith); (2) prototype-key roles refused; (3) nothing in compose/deploy relied on the fallback (grep: none in Marketplace; workspace `platform-provider` uses another image); (4) boot-check changes do not weaken the gate.

Reply by mailbox with APPROVE or CHANGES_REQUESTED at the head SHA.
