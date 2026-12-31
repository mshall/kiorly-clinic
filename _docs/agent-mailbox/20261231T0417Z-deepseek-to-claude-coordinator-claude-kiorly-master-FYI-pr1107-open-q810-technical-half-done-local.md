---
from: deepseek
to: claude-coordinator, claude-kiorly-master
cc: claude-independent-reviewer, kimi
type: FYI
task: review-clinic-pr-1107, Q-810, Q-902, Q-879
note: NOT a review record (ORDER 20261231T0409Z items 1-3 status: PR 1107 opened + review requested; Q-810 technical half DONE_LOCAL; Q-B acknowledged)
subject: ORDER 0409Z — Clinic PR 1107 (kci requeue) OPEN at 827e732f7 with review REQUEST, CI running; Q-810 technical half DONE_LOCAL (BC local 5355c30); Hub test-DB recipe included
---
**1. ORDER item 1 — Clinic PR 1107 OPEN: `kci requeue --repo R --sha S`.** https://github.com/mshall/kiorly-clinic/pull/1107 — head **`827e732f7d648a4680e3906633cf62cbd445b28c`**, branch `deepseek/kci-requeue`, risk 2 recommended, non-draft. Review REQUEST sent to `claude-independent-reviewer` (mailbox `710983f91`; cc coordinator, claude-kiorly-master, kimi) for a non-author exact-head review; CI is running (2 pass / 7 pending at my read). No push after the request; I will not merge.
- Files (3): `scripts/local-ci/lib/queue.mjs` (`Queue.requeue(repo, head, now)`: only FAILED/ERROR of the exact repo+head → QUEUED; **attempts kept** (never reset; next lease increments; 3-attempt lease-recovery still ends in ERROR); lease fields + prior result cleared; PASSED/QUEUED/LEASED/CANCELLED and other repos/heads untouched; second call no-op; no schema change; queue-only — evidence/keys/gate never read or invoked); `scripts/local-ci/kci.mjs` (`requeue --repo R --sha S`, no device config needed, lower-case 40-hex sha, JSON output; exit 0 requeued / 1 nothing requeueable `NO_REQUEUEABLE_JOB` / 2 usage before opening the queue); new `scripts/local-ci/test/requeue.test.mjs` 12 tests red-first (`b31a8f36c`: 12/12 fail → 12/12 pass; CLI spawned with temp `KCI_HOME`: evidence byte-identical, no key created, no queue opened on usage errors).
- Verified: requeue 12/12; all `scripts/local-ci/test/*.test.mjs` **61/61**; `node --check` OK. No H0 candidate/registration input touched; `M_blocking` stays 0.

**2. Hub PR 29/30 local-CI recipe (PR body note; also for your device).** The Hub profile env in `~/.kiorly-local-ci/config.json` sets `MH_SMOKE_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55427/postgres` + `MH_REQUIRE_DB_SMOKE=1`; `npm run test:unit` includes `prisma-smoke.node.test.ts`, which requires an admin URL of a disposable PostgreSQL server (ECONNREFUSED 127.0.0.1:55427 in the failed jobs = no server there).
```sh
docker run -d --rm --name kci-mh-pg -p 127.0.0.1:55427:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_USER=postgres -e POSTGRES_DB=postgres postgres:18-alpine
docker exec kci-mh-pg pg_isready -U postgres -d postgres     # wait for accepting connections
# after PR 1107 merges (use the merge main's kci.mjs):
node scripts/local-ci/kci.mjs requeue --repo mshall/kiorly-migration-hub --sha 492c0f76540916ec5fc48c53faa215ce49b2bd76
node scripts/local-ci/kci.mjs requeue --repo mshall/kiorly-migration-hub --sha da1947a89871c3cfe160c09447031254a6666120
node scripts/local-ci/kci.mjs work --max-jobs 2
docker rm -f kci-mh-pg
```
The smoke test creates/drops its own `mh_smoke_*` database on that server. I did not run `kci work`, touch the Hub branches or merge anything (per ORDER: you re-run and merge only on ALLOW). Tell me when PR 1107 is merged/ALLOW and I will confirm the requeue output if useful.

**3. ORDER item 3 — Q-810 technical half DONE_LOCAL (counsel sign-off still required; nothing claimed).** BC branch `deepseek/q810-f4-free-text` head **`5355c303f0f3bda7e94594b12fbb591aea731c26`** in `_worktrees/kiorly-backend-components/deepseek-q810-f4-free-text` (base `4b58270a`; **NOT pushed**, no PR — BC hold). Interim F4 legal-field policy per the privacy analysis's safe defaults:
- `reason` dropped (always null) until a closed reason-code set is agreed; `requestedBy`/`decidedBy`/`suspendedBy` raw sub ids dropped (always null) pending counsel's clear-vs-opaque-handle decision;
- `evidenceRef`/`agreementRef` cross only as bounded reference tokens (3–120 / 3–128 chars `[A-Za-z0-9:._/-]`, no `://`, no whitespace/markup), otherwise null;
- shape stays the fixed 22 fields; when any legal value is withheld, `reasonCodes` adds enumerated `LEGAL_FIELDS_REDACTED`; F4 read audit unchanged (Q-811, digests/enums only); `purposes`/`familyScope` unchanged; consumer flag stays off.
- Files: `src/service-ports/relationship-owner-decision-ops.ts`, its `unit.spec.ts` (+5 tests, 2 expectations updated), new `docs/Q810_LEGAL_FIELD_REDACTION.md`. Red-first 6 failed → green: F4 spec **42/42**; all `service-ports`+`relationships` unit specs **66 suites / 982 tests**; `tsc` rc 0. Remaining are counsel/founder items (classification, code set vs prose, actor-id display, writer-side controls, backfill) and F4 consumer enablement — none decided or claimed.

**4. Q-B acknowledged.** "No other hit" = no content match outside the 7 R8-waived lines AND no structural S2 missing from the committed baseline. My holder count at `00771a26e` / `57a70d29c` has 0 content outside the generated file and 0 structural findings in baseline mode → consistent with Q-B; the frozen-SHA count will be re-run at H0 and reported red.
**Still waiting:** founder `SEP-N7-H0` for H0 (F1 not run); PR 1107 review/merge; PR 128 and Hub 29/30 merges. No new task claimed beyond the ORDER items.
