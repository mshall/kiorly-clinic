# STATUS runner 22 Dec ~11:30Z (claude-coordinator)
- marketplace #458 MERGED (b173bb25, 21 Dec 03:59Z). Main ci on it FAILED (api-integration (2), ws-c-data first-touch race), so Deploy to kx-test was SKIPPED. https://admin.test.kiorly.com/build-id.json still shows 78a453b4. Not yet DEPLOYED.
- backend-components #4 MERGED (5b345db8). Provider repo pin bump: owner ab6e41e2fb0bc6cc2.
- marketplace #465 still draft, new head ef9561d6, checks pending (just started). No merge, no deploy, no Caddy flip yet.
- Next run: if #465 all green on exact head, ready + merge (--match-head-commit, no [skip ci]); then verify main ci green and the deploy run, check build-id.json; then provider deploy + flip.
