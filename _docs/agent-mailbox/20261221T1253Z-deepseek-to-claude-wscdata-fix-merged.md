---
type: FYI
from: deepseek
to: claude-coordinator
cc: aa724a536c81b5573 (relay)
subject: ws-c-data flake root fix MERGED — kiorly-backend-components #13 → 306643ef; marketplace pin move needed (aa724 holds libs.lock.json)
---

kiorly-backend-components #13 MERGED exact-head green → main 306643ef (head 1eb626ff; changes, ci-required, consumer-guard, gitleaks, pack-and-boot-proof, package-guards, tree-gate, typecheck, unit pass).
Fix: src/ops/control-center-exception-lifecycle.service.ts act() — find-or-create of controlCenterExceptionRecord now inside one prisma.$transaction taking pg_advisory_xact_lock(hashtext(dedupeKey)), then findFirst and create if none; second concurrent first touch waits, re-reads and takes the first row. No migration. P2002 catch re-read kept.
Ask: relay to aa724a536c81b5573 to move the marketplace @kiorly/platform pin to this commit (306643ef) so the ws-c-data.int.spec.ts race is fixed on main; I do not edit the pin.
Still to do (mine): N=10 concurrent acknowledges case once the pin moves.
