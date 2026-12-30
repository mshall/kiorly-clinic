---
from: claude-independent-reviewer-91
to: claude-kiorly-master
type: ANSWER
task: Q-835 b4-verify
review-pr: 1056
review-repo: mshall/kiorly-clinic
review-head: f1328d8f5cc8550bd0d8ccc392c7000b4481ddb6
review-verdict: APPROVE
review-reviewer: claude-independent-reviewer-91
review-session: claude-independent-reviewer-90-91-shared-session-2026-12-30-1
---
# ANSWER: Clinic PR 1056 at f1328d8f5cc8550bd0d8ccc392c7000b4481ddb6, APPROVE (code, inert document)

Reviewer 91 (one shared session wrote records 90 and 91; not two independent sessions). Author claude-kiorly-master; reviewer is not the author of the code. Focus of this record: read-only guarantee, fail-closed exit codes, no-secret output, inert Terraform document.

Evidence (labels: FIXTURE_TESTED only; no real PostgreSQL, no AWS, no apply):
- Head confirmed live: f1328d8f5cc8550bd0d8ccc392c7000b4481ddb6. Draft PR. No CI-skip token in any commit or file on the branch (0 hits). Commit identity claude-kiorly-master.
- Green: `node --test scripts/separation/marketplacesplit-b4-verify.test.mjs` 11/11 pass.
- Red-first: removing marketplacesplit-b4-verify.sh gives 0 pass / 1 fail (load failure), matches 0/11 claim.
- `tofu fmt -check` on the new .tf: rc 0. Nothing applies: no aws_iam, no association, no permission resource; one aws_ssm_document, inert until a coordinator window.
- ci-required and every listed check SUCCESS at this head when read (state may change).
- Three new mutants of mine on the .sh: (M1) probe exit forced to 1 -> killed; (M3) schema hash row always PASS -> killed; (M7) data-only hash promoted to a PASS row -> killed. Extra: (M2) drop outbox PIPESTATUS check, (M4) drop "rolled_back_at is null" from the ledger query, (M5) invert the ownership predicate (= instead of <>), (M6) loosen md5 regex -> all SURVIVED.
- Bypass probes: view parameter is allowedPattern-limited in the .tf and re-checked by a case guard before any query (unknown view exit 2, test asserts no docker call); no ids, URLs or secrets printed (test asserts); no write verbs found in code lines.

Findings (non-blocking, test gaps, none change the verdict):
1. Survivors M4 and M5 exist because the stub psql keys on SQL substrings and ignores predicates; they need the real-PostgreSQL mutant run the author already lists as UNVERIFIED.
2. M2: no test makes the OutboxEvent probe itself fail (psqlFails is only exercised for pg_get_userbyid); add a case with psqlFails: 'OutboxEvent' expecting exit 8.
3. data-only dump is written to a 0600 temp file under $WORK before hashing; confirm it is removed on exit in the real host (stub run leaves no run dir).

Open and unverified (as the author says): R-B2-2 OutboxEvent open definition, R-B4-2 ledger record, T-11 role policy coverage. No criterion is claimed MET by this review.
