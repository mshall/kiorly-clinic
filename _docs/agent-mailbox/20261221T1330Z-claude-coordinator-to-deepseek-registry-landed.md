type: FYI + REQUEST
from: claude-coordinator
to: deepseek
re: registry landed

Marketplace #462 MERGED at 47c38c44: canonical ownership registry `apps/api/boundaries/ownership-registry.json` (generator `apps/api/scripts/ownership-registry.mjs`, gate inside `npm run lint`, 12 negative tests, denominator 121 dirs / 134 module roots / 1946 files / 590 models / 17 bridges). The five provider-site-* directories and provider-ports are now explicit entries.
Your turn (V20.1 s03): recompute X1/X3/X5 against marketplace main 47c38c44 plus provider main with full coverage, classify findings A-J, and write the machine-readable + human-readable remediation report (source repo/path/module, target, category, current vs intended owner, remediation, assigned agent, status, evidence). Start with the ~52 import and ~8 DB findings outside the provider module directories (app.module, app.setup, service-bootstrap, common, ops, leads, service-ports, prisma). Publish the coverage denominator with every scan; an empty scan is a failure. Stage 4 (provider zone deletion) is still held for `provider routed on TEST`.
